import {
  AudioPlayer,
  AudioStatus,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AudioSource, StreamInfo, Track, yt } from '@/api';
import { actions, getState, WAVE_BUCKETS } from '@/store/store';
import { useLatest } from '@/lib/useLatest';
import { levels } from './levels';

export type Sleep = { mode: 'off' } | { mode: 'timer'; endsAt: number; minutes: number } | { mode: 'track' };

type Engine = {
  player: AudioPlayer;
  queue: Track[];
  index: number;
  current: Track | null;
  info: StreamInfo | null;
  source: AudioSource | null;
  loading: boolean;
  error: string | null;
  sleep: Sleep;
  /** Play a track now. It's inserted after the current one, so "previous" still works. */
  play: (t: Track) => void;
  /** Replace the queue (e.g. restore a session) */
  playQueue: (tracks: Track[], index: number, position?: number, autoplay?: boolean) => void;
  jumpTo: (i: number) => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  seekTo: (s: number) => void;
  skip: (s: number) => void;
  playNext: (t: Track) => void;
  addToQueue: (t: Track) => void;
  move: (from: number, to: number) => void;
  removeAt: (i: number) => void;
  clearUpcoming: () => void;
  setSleep: (s: Sleep) => void;
  retry: () => void;
};

const Ctx = createContext<Engine | null>(null);

/** Loudness buckets for the current track, updated live as samples arrive. */
export const liveWave: { id: string; buckets: number[]; dirty: boolean } = { id: '', buckets: [], dirty: false };

const STREAM_TTL = 3 * 60 * 60 * 1000; // stream links expire after ~6h; refresh well before
const FADE_SEC = 10;

export function AudioEngineProvider({ children }: { children: ReactNode }) {
  const player = useAudioPlayer(null, { updateInterval: 250, keepAudioSessionActive: true });

  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(-1);
  const [info, setInfo] = useState<StreamInfo | null>(null);
  const [source, setSource] = useState<AudioSource | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sleep, setSleepState] = useState<Sleep>({ mode: 'off' });

  // Queue + index are mirrored synchronously (via commitQueue/commitIndex) because
  // several actions can run back-to-back before React re-renders.
  const queueRef = useRef<Track[]>([]);
  const indexRef = useRef(-1);
  const commitIndex = useCallback((i: number) => {
    indexRef.current = i;
    setIndex(i);
  }, []);
  // Other values only need to be current inside event handlers
  const infoRef = useLatest(info);
  const sleepRef = useLatest(sleep);
  const loadingRef = useLatest(loading);

  const token = useRef(0);
  const cache = useRef(new Map<string, { info: StreamInfo; at: number }>());
  const refetched = useRef(false);

  // ---------- audio session ----------
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true, // keep playing in other apps and on the lock screen
      interruptionMode: 'doNotMix', // required for lock screen controls
    }).catch(() => {});
    try {
      if (player.isAudioSamplingSupported) player.setAudioSamplingEnabled(true);
    } catch {
      // sampling unavailable: visuals fall back to idle motion
    }
    const sub = player.addListener('audioSampleUpdate', (s) => levels.push(s.channels));
    return () => sub.remove();
  }, [player]);

  // ---------- stream fetching ----------
  const getStreams = useCallback(async (id: string, fresh = false) => {
    const hit = cache.current.get(id);
    if (!fresh && hit && Date.now() - hit.at < STREAM_TTL) return hit.info;
    const got = await yt.streams(id);
    cache.current.set(id, { info: got, at: Date.now() });
    return got;
  }, []);

  const prefetch = useCallback(
    (i: number) => {
      const t = queueRef.current[i];
      if (t) getStreams(t.id).catch(() => {});
    },
    [getStreams],
  );

  const waitLoaded = useCallback(
    (tk: number) =>
      new Promise<void>((resolve, reject) => {
        if (player.isLoaded) return resolve();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const sub = player.addListener('playbackStatusUpdate', (st: AudioStatus) => {
          if (tk !== token.current) {
            clearTimeout(timer);
            sub.remove();
            resolve();
          } else if (st.isLoaded) {
            clearTimeout(timer);
            sub.remove();
            resolve();
          } else if (st.error) {
            clearTimeout(timer);
            sub.remove();
            reject(new Error(st.error));
          }
        });
        timer = setTimeout(() => {
          sub.remove();
          reject(new Error('The track took too long to start'));
        }, 20000);
      }),
    [player],
  );

  /** Load a source, falling back down the quality chain if a link won't open. */
  const loadSource = useCallback(
    async (got: StreamInfo, first: AudioSource, startAt: number, autoplay: boolean, tk: number): Promise<void> => {
      let src: AudioSource = first;
      for (;;) {
        player.replace({ uri: src.uri });
        try {
          await waitLoaded(tk);
          break;
        } catch (e) {
          if (tk !== token.current) return;
          if (!src.fallback) throw e;
          src = src.fallback; // try the next-best stream
        }
      }
      if (tk !== token.current) return;
      setSource(src);
      if (startAt > 1) await player.seekTo(startAt).catch(() => {});
      if (autoplay) player.play();
      player.setActiveForLockScreen(
        true,
        { title: got.item.title, artist: got.item.channel, albumTitle: 'Playvora', artworkUrl: got.item.thumbnail },
        {
          showSeekForward: !got.isLive,
          showSeekBackward: !got.isLive,
          seekForwardIntervalSeconds: 15,
          seekBackwardIntervalSeconds: 15,
          isLiveStream: got.isLive,
        },
      );
    },
    [player, waitLoaded],
  );

  // ---------- listening stats + waveform capture ----------
  const statRef = useRef({ id: '', pending: 0, heard: 0, counted: false, lastTime: 0 });
  const waveRef = useRef(liveWave);

  const flushStats = useCallback(() => {
    const st = statRef.current;
    const track = infoRef.current?.item;
    if (!track || track.id !== st.id) return;
    const countPlay = !st.counted && st.heard >= 30;
    if (st.pending > 0 || countPlay) actions.addListening(track, Math.round(st.pending), countPlay);
    if (countPlay) st.counted = true;
    st.pending = 0;
    const w = waveRef.current;
    if (w.dirty && w.id) {
      actions.saveWaveform(w.id, w.buckets.slice());
      w.dirty = false;
    }
  }, [infoRef]);

  const beginTrackStats = useCallback(
    (id: string) => {
      flushStats();
      statRef.current = { id, pending: 0, heard: 0, counted: false, lastTime: 0 };
      const saved = getState().waveforms[id];
      liveWave.id = id;
      liveWave.buckets = saved ? saved.slice() : new Array(WAVE_BUCKETS).fill(-1);
      liveWave.dirty = false;
      levels.reset();
    },
    [flushStats],
  );

  useEffect(() => {
    const t = setInterval(flushStats, 15000);
    return () => clearInterval(t);
  }, [flushStats]);

  useEffect(() => {
    // Record loudness into the current waveform bucket as real samples arrive
    return levels.subscribe(() => {
      const w = waveRef.current;
      const d = player.duration;
      if (!w.id || !(d > 0) || !player.playing) return;
      const b = Math.min(WAVE_BUCKETS - 1, Math.floor((player.currentTime / d) * WAVE_BUCKETS));
      const v = Math.round(levels.level * 100) / 100;
      if (v > w.buckets[b]) {
        w.buckets[b] = v;
        w.dirty = true;
      }
    });
  }, [player]);

  // ---------- core loading ----------
  const loadIndex = useCallback(
    async (i: number, startAt = 0, autoplay = true, list = queueRef.current) => {
      const track = list[i];
      if (!track) return;
      const tk = ++token.current;
      refetched.current = false;
      commitIndex(i);
      setError(null);
      setLoading(true);
      setSource(null);
      player.pause();
      beginTrackStats(track.id);
      try {
        const got = await getStreams(track.id);
        if (tk !== token.current) return;
        const merged: StreamInfo = { ...got, item: { ...got.item, thumbnail: got.item.thumbnail || track.thumbnail } };
        setInfo(merged);
        actions.addToHistory(merged.item);
        await loadSource(merged, merged.audio, startAt, autoplay, tk);
        if (tk === token.current) prefetch(i + 1);
      } catch (e) {
        if (tk === token.current) setError((e as Error).message);
      } finally {
        if (tk === token.current) setLoading(false);
      }
    },
    [player, getStreams, loadSource, prefetch, beginTrackStats, commitIndex],
  );

  const commitQueue = useCallback((q: Track[]) => {
    queueRef.current = q;
    setQueue(q);
  }, []);

  const play = useCallback(
    (t: Track) => {
      const q = queueRef.current;
      const i = indexRef.current;
      if (q[i]?.id === t.id) {
        if (!player.playing) player.play();
        return;
      }
      const upcoming = q.slice(i + 1).filter((x) => x.id !== t.id);
      const next = [...q.slice(0, i + 1), t, ...upcoming];
      commitQueue(next);
      loadIndex(i + 1, 0, true, next);
    },
    [player, commitQueue, loadIndex],
  );

  const playQueue = useCallback(
    (tracks: Track[], i: number, position = 0, autoplay = true) => {
      commitQueue(tracks);
      loadIndex(Math.max(0, Math.min(i, tracks.length - 1)), position, autoplay, tracks);
    },
    [commitQueue, loadIndex],
  );

  const jumpTo = useCallback((i: number) => loadIndex(i), [loadIndex]);

  const next = useCallback(() => {
    const q = queueRef.current;
    const i = indexRef.current;
    if (i + 1 < q.length) return loadIndex(i + 1);
    // End of queue: continue with a related track if autoplay is on
    if (!getState().settings.autoplay || !infoRef.current) return;
    const seen = new Set(q.map((x) => x.id));
    const pick = infoRef.current.related.find((r) => !seen.has(r.id) && r.durationSec >= 0);
    if (!pick) return;
    const nq = [...q, pick];
    commitQueue(nq);
    loadIndex(i + 1, 0, true, nq);
  }, [loadIndex, commitQueue, infoRef]);

  const previous = useCallback(() => {
    if (player.currentTime > 5 || indexRef.current <= 0) {
      player.seekTo(0).catch(() => {});
      return;
    }
    loadIndex(indexRef.current - 1);
  }, [player, loadIndex]);

  // ---------- status: end of track, stats, errors ----------
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (st: AudioStatus) => {
      const s = statRef.current;
      if (st.playing && st.isLoaded) {
        const delta = st.currentTime - s.lastTime;
        if (delta > 0 && delta < 2) {
          s.pending += delta;
          s.heard += delta;
        }
      }
      s.lastTime = st.currentTime;

      if (st.didJustFinish) {
        flushStats();
        if (sleepRef.current.mode === 'track') {
          setSleepState({ mode: 'off' });
          return;
        }
        next();
      }

      if (st.error && infoRef.current && !loadingRef.current) {
        // Links expire after a few hours. Fetch fresh ones once and resume.
        if (refetched.current) return setError(st.error);
        refetched.current = true;
        const at = player.currentTime;
        const id = infoRef.current.item.id;
        const tk = ++token.current;
        setLoading(true);
        getStreams(id, true)
          .then((fresh) => {
            if (tk !== token.current) return;
            const merged = { ...infoRef.current!, audio: fresh.audio };
            setInfo(merged);
            return loadSource(merged, merged.audio, at, true, tk);
          })
          .catch((e) => setError((e as Error).message))
          .finally(() => tk === token.current && setLoading(false));
      }
    });
    return () => sub.remove();
  }, [player, next, flushStats, getStreams, loadSource, infoRef, loadingRef, sleepRef]);

  // ---------- sleep timer with a gentle fade ----------
  useEffect(() => {
    if (sleep.mode !== 'timer') {
      player.volume = 1;
      return;
    }
    const t = setInterval(() => {
      const left = (sleep.endsAt - Date.now()) / 1000;
      if (left <= 0) {
        player.pause();
        player.volume = 1;
        setSleepState({ mode: 'off' });
      } else if (left < FADE_SEC) {
        player.volume = Math.max(0, left / FADE_SEC);
      }
    }, 250);
    return () => clearInterval(t);
  }, [sleep, player]);

  // ---------- simple controls ----------
  const toggle = useCallback(() => {
    if (player.playing) player.pause();
    else if (indexRef.current >= 0) {
      if (player.duration > 0 && player.currentTime >= player.duration - 0.5) player.seekTo(0).catch(() => {});
      player.play();
    }
  }, [player]);

  const seekTo = useCallback((s: number) => void player.seekTo(Math.max(0, s)).catch(() => {}), [player]);
  const skip = useCallback(
    (s: number) => void player.seekTo(Math.max(0, player.currentTime + s)).catch(() => {}),
    [player],
  );

  const playNext = useCallback(
    (t: Track) => {
      const q = queueRef.current;
      const i = indexRef.current;
      if (i < 0) return playQueue([t], 0);
      const rest = q.filter((x, j) => j <= i || x.id !== t.id);
      rest.splice(i + 1, 0, t);
      commitQueue(rest);
      prefetch(i + 1);
    },
    [commitQueue, playQueue, prefetch],
  );

  const addToQueue = useCallback(
    (t: Track) => {
      const q = queueRef.current;
      const i = indexRef.current;
      if (i < 0) return playQueue([t], 0);
      commitQueue([...q.filter((x, j) => j <= i || x.id !== t.id), t]);
    },
    [commitQueue, playQueue],
  );

  const move = useCallback(
    (from: number, to: number) => {
      const i = indexRef.current;
      if (from <= i || to <= i || from === to) return; // only upcoming tracks move
      const q = queueRef.current.slice();
      const [m] = q.splice(from, 1);
      q.splice(to, 0, m);
      commitQueue(q);
      if (to === i + 1 || from === i + 1) prefetch(i + 1);
    },
    [commitQueue, prefetch],
  );

  const removeAt = useCallback(
    (j: number) => {
      if (j === indexRef.current) return;
      const q = queueRef.current.filter((_, k) => k !== j);
      if (j < indexRef.current) commitIndex(indexRef.current - 1);
      commitQueue(q);
    },
    [commitQueue, commitIndex],
  );

  const clearUpcoming = useCallback(
    () => commitQueue(queueRef.current.slice(0, indexRef.current + 1)),
    [commitQueue],
  );

  const setSleep = useCallback((s: Sleep) => setSleepState(s), []);
  const retry = useCallback(() => {
    if (indexRef.current >= 0) {
      const id = queueRef.current[indexRef.current]?.id;
      if (id) cache.current.delete(id);
      loadIndex(indexRef.current, player.currentTime);
    }
  }, [loadIndex, player]);

  const current = index >= 0 ? (info?.item.id === queue[index]?.id ? info!.item : queue[index] ?? null) : null;

  const value = useMemo<Engine>(
    () => ({
      player, queue, index, current, info, source, loading, error, sleep,
      play, playQueue, jumpTo, toggle, next, previous, seekTo, skip,
      playNext, addToQueue, move, removeAt, clearUpcoming, setSleep, retry,
    }),
    [
      player, queue, index, current, info, source, loading, error, sleep,
      play, playQueue, jumpTo, toggle, next, previous, seekTo, skip,
      playNext, addToQueue, move, removeAt, clearUpcoming, setSleep, retry,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useEngine() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useEngine must be used inside AudioEngineProvider');
  return ctx;
}

/** Position, duration and play state. Re-renders 4× a second; use only where needed. */
export function usePlayback() {
  const { player, current } = useEngine();
  const st = useAudioPlayerStatus(player);
  const duration = st.duration > 0 ? st.duration : Math.max(current?.durationSec ?? 0, 0);
  return {
    currentTime: st.currentTime,
    duration,
    playing: st.playing,
    buffering: st.isBuffering,
  };
}
