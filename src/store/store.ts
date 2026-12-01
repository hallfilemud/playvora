import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { SourceSetting, Track, yt } from '@/api';
import { MoodKey } from '@/theme/tokens';

// A tiny persisted store. Components subscribe to slices with useStore(selector),
// so a stats tick doesn't re-render the search screen.

export type Settings = {
  source: SourceSetting;
  lastGoodServer: string | null;
  mood: MoodKey;
  autoplay: boolean;
};

export type Session = {
  id: string;
  name: string;
  createdAt: number;
  tracks: Track[];
  index: number;
  position: number;
  swatch: number;
};

export type BookmarkEntry = {
  id: string;
  track: Track;
  at: number; // seconds
  note?: string;
  createdAt: number;
};

export type Stats = {
  totalSec: number;
  days: Record<string, number>; // YYYY-MM-DD → seconds
  tracks: Record<string, { track: Track; sec: number; plays: number }>;
  channels: Record<string, number>;
};

export type State = {
  settings: Settings;
  history: Track[];
  liked: Track[];
  sessions: Session[];
  bookmarks: BookmarkEntry[];
  searches: string[];
  stats: Stats;
  /** Loudness per track, 72 buckets, -1 = not heard yet. Filled in as you listen. */
  waveforms: Record<string, number[]>;
};

const DEFAULT: State = {
  settings: { source: { mode: 'auto' }, lastGoodServer: null, mood: 'midnight', autoplay: true },
  history: [],
  liked: [],
  sessions: [],
  bookmarks: [],
  searches: [],
  stats: { totalSec: 0, days: {}, tracks: {}, channels: {} },
  waveforms: {},
};

export const WAVE_BUCKETS = 72;
const KEY = 'playvora.v1';

let state: State = DEFAULT;
let ready = false;
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  listeners.forEach((l) => l());
}

export function getState() {
  return state;
}

export function setState(fn: (s: State) => State) {
  const next = fn(state);
  if (next === state) return;
  state = next;
  emit();
  if (ready) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
    }, 700);
  }
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

export const isReady = () => ready;

export async function hydrate() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<State>;
      state = {
        ...DEFAULT,
        ...saved,
        settings: { ...DEFAULT.settings, ...saved.settings },
        stats: { ...DEFAULT.stats, ...saved.stats },
      };
    }
  } catch {
    // start fresh
  }
  ready = true;
  yt.configure(state.settings.source, state.settings.lastGoodServer);
  yt.onWorkingServer = (base) =>
    setState((s) =>
      s.settings.source.mode === 'auto' && s.settings.lastGoodServer !== base
        ? { ...s, settings: { ...s.settings, lastGoodServer: base } }
        : s,
    );
  emit();
}

// ---------- actions ----------

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const actions = {
  updateSettings(patch: Partial<Settings>) {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
    if (patch.source) yt.configure(state.settings.source, state.settings.lastGoodServer);
  },

  addToHistory(t: Track) {
    setState((s) => ({ ...s, history: [t, ...s.history.filter((h) => h.id !== t.id)].slice(0, 100) }));
  },
  removeFromHistory(id: string) {
    setState((s) => ({ ...s, history: s.history.filter((h) => h.id !== id) }));
  },
  clearHistory() {
    setState((s) => ({ ...s, history: [] }));
  },

  toggleLike(t: Track) {
    setState((s) => ({
      ...s,
      liked: s.liked.some((l) => l.id === t.id) ? s.liked.filter((l) => l.id !== t.id) : [t, ...s.liked],
    }));
  },

  addSearch(q: string) {
    setState((s) => ({
      ...s,
      searches: [q, ...s.searches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8),
    }));
  },
  clearSearches() {
    setState((s) => ({ ...s, searches: [] }));
  },

  saveSession(name: string, tracks: Track[], index: number, position: number) {
    const session: Session = {
      id: uid(),
      name,
      createdAt: Date.now(),
      tracks,
      index,
      position,
      swatch: state.sessions.length % 5,
    };
    setState((s) => ({ ...s, sessions: [session, ...s.sessions] }));
    return session;
  },
  renameSession(id: string, name: string) {
    setState((s) => ({ ...s, sessions: s.sessions.map((x) => (x.id === id ? { ...x, name } : x)) }));
  },
  deleteSession(id: string) {
    setState((s) => ({ ...s, sessions: s.sessions.filter((x) => x.id !== id) }));
  },

  addBookmark(track: Track, at: number, note?: string) {
    const b: BookmarkEntry = { id: uid(), track, at, note: note?.trim() || undefined, createdAt: Date.now() };
    setState((s) => ({ ...s, bookmarks: [b, ...s.bookmarks].sort((a, z) => z.createdAt - a.createdAt) }));
    return b;
  },
  deleteBookmark(id: string) {
    setState((s) => ({ ...s, bookmarks: s.bookmarks.filter((b) => b.id !== id) }));
  },

  /** Adds listened seconds. Called in small batches by the player. */
  addListening(track: Track, sec: number, countPlay: boolean) {
    if (sec <= 0 && !countPlay) return;
    setState((s) => {
      const day = today();
      const prev = s.stats.tracks[track.id];
      return {
        ...s,
        stats: {
          totalSec: s.stats.totalSec + sec,
          days: { ...s.stats.days, [day]: (s.stats.days[day] ?? 0) + sec },
          tracks: {
            ...s.stats.tracks,
            [track.id]: {
              track,
              sec: (prev?.sec ?? 0) + sec,
              plays: (prev?.plays ?? 0) + (countPlay ? 1 : 0),
            },
          },
          channels: track.channel
            ? { ...s.stats.channels, [track.channel]: (s.stats.channels[track.channel] ?? 0) + sec }
            : s.stats.channels,
        },
      };
    });
  },
  resetStats() {
    setState((s) => ({ ...s, stats: DEFAULT.stats }));
  },

  saveWaveform(id: string, buckets: number[]) {
    setState((s) => {
      const entries = Object.entries({ ...s.waveforms, [id]: buckets });
      // Keep the 150 most recent
      const trimmed = entries.length > 150 ? entries.slice(entries.length - 150) : entries;
      return { ...s, waveforms: Object.fromEntries(trimmed) };
    });
  },
};

// ---------- transient UI flags (not persisted) ----------

let focusMode = false;
const focusListeners = new Set<() => void>();
export function setFocusMode(on: boolean) {
  focusMode = on;
  focusListeners.forEach((l) => l());
}
export function useFocusMode() {
  return useSyncExternalStore(
    (l) => {
      focusListeners.add(l);
      return () => focusListeners.delete(l);
    },
    () => focusMode,
    () => focusMode,
  );
}
