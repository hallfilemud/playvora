import { router } from 'expo-router';
import {
  AudioLines,
  Bookmark,
  Focus,
  Heart,
  Moon,
  Palette,
  Pause,
  Play,
  Save,
  SkipBack,
  SkipForward,
  X,
} from '@/ui/icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AudioSource } from '@/api';
import { liveWave, Sleep, useEngine, usePlayback } from '@/player/engine';
import { actions, setFocusMode, useFocusMode, useStore } from '@/store/store';
import { base, font, formatTime, gutter, MoodKey, moods, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Button, IconButton, Label } from '@/ui/bits';
import { Orbit } from '@/ui/Orbit';
import { QueueList } from '@/ui/QueueList';
import { Sheet, SheetOption } from '@/ui/Sheet';
import { Spectrum } from '@/ui/Spectrum';
import { showActions } from '@/ui/TrackRow';
import { Waveform } from '@/ui/Waveform';

export default function Studio() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const mood = useMood();
  const engine = useEngine();
  const { current, info, source, queue, index, loading, error, sleep } = engine;
  const { currentTime, duration, playing } = usePlayback();
  const liked = useStore((s) => (current ? s.liked.some((l) => l.id === current.id) : false));
  const allBookmarks = useStore((s) => s.bookmarks);
  const savedWave = useStore((s) => (current ? s.waveforms[current.id] : undefined));

  const [preview, setPreview] = useState<number | null>(null);
  const focus = useFocusMode();
  const setFocus = setFocusMode;
  const [sheet, setSheet] = useState<'sleep' | 'mood' | null>(null);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const wide = width >= 820;
  const live = !!info?.isLive;
  const seekable = !live && duration > 0;
  const progress = live ? 1 : duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const shownTime = preview != null ? preview * duration : currentTime;
  const centreWidth = wide ? Math.min(width * 0.58, 640) : width;
  const orbitSize = Math.min(centreWidth - 48, focus ? 380 : wide ? 400 : 330);

  const wave = current && liveWave.id === current.id ? liveWave.buckets : savedWave;
  const bookmarks = current ? allBookmarks.filter((b) => b.track.id === current.id).sort((a, b) => a.at - b.at) : [];

  const seekFraction = (f: number) => engine.seekTo(f * duration);

  const addBookmark = () => {
    if (!current) return;
    const at = Math.floor(currentTime);
    const save = (note?: string) => actions.addBookmark(current, at, note);
    if (Platform.OS === 'ios') {
      Alert.prompt(`Bookmark ${formatTime(at)}`, 'Add a note if you like.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save', onPress: (note?: string) => save(note) },
      ]);
    } else save();
  };

  const saveSession = () => {
    if (!queue.length) return;
    const name = defaultSessionName();
    const save = (n?: string) => {
      actions.saveSession(n?.trim() || name, queue, Math.max(0, index), Math.floor(currentTime));
    };
    if (Platform.OS === 'ios') {
      Alert.prompt('Save session', 'Saves the whole queue and where you are in it.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save', onPress: (n?: string) => save(n) },
      ], 'plain-text', name);
    } else save();
  };

  if (!current) {
    return (
      <View style={[styles.screen, styles.emptyWrap, { paddingTop: insets.top }]}>
        <Orbit
          size={Math.min(width - 80, 300)}
          progress={0}
          playing={false}
          seekable={false}
          onSeekPreview={() => {}}
          onSeek={() => {}}
          onTapCenter={() => {}}
        />
        <Text style={styles.emptyTitle}>Nothing in orbit yet</Text>
        <Text style={styles.emptyBody}>Find something in Discover, or resume a saved session from your library.</Text>
        <Button label="Go to Discover" onPress={() => router.navigate('/')} />
      </View>
    );
  }

  // ---------- pieces ----------

  const header = !focus && (
    <View style={styles.headerRow}>
      <Label>{`Now playing / ${String(index + 1).padStart(2, '0')}`}</Label>
      {source && <QualityBadge source={source} />}
    </View>
  );

  const orbit = (
    <View style={{ alignItems: 'center', marginTop: focus ? 24 : 18 }}>
      <Orbit
        size={orbitSize}
        artwork={current.thumbnail}
        progress={progress}
        playing={playing}
        seekable={seekable}
        onSeekPreview={setPreview}
        onSeek={seekFraction}
        onTapCenter={engine.toggle}
      />
    </View>
  );

  const titles = (
    <View style={styles.titles}>
      <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
        {current.title}
      </Text>
      <Text style={styles.channel} numberOfLines={1}>
        {current.channel}
      </Text>
    </View>
  );

  const timeline = (
    <View style={styles.timeline}>
      {live ? (
        <Text style={[styles.time, { color: mood.accent, textAlign: 'center' }]}>Live</Text>
      ) : (
        <>
          <Waveform
            buckets={wave}
            progress={progress}
            seekable={seekable}
            onSeekPreview={setPreview}
            onSeek={seekFraction}
          />
          <View style={styles.times}>
            <Text style={[styles.time, preview != null && { color: mood.accent }]}>{formatTime(shownTime)}</Text>
            <Text style={styles.time}>{formatTime(duration)}</Text>
          </View>
        </>
      )}
    </View>
  );

  const transport = (
    <View style={styles.transport}>
      <Pressable onPress={engine.previous} hitSlop={10} accessibilityLabel="Previous track, or restart" style={styles.sideBtn}>
        <SkipBack size={28} color={base.moonlight} fill={base.moonlight} />
      </Pressable>
      <Pressable
        onPress={engine.toggle}
        disabled={loading}
        accessibilityLabel={playing ? 'Pause' : 'Play'}
        style={({ pressed }) => [styles.playBtn, { backgroundColor: mood.accent }, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        {loading ? (
          <ActivityIndicator color={base.obsidian} size="large" />
        ) : playing ? (
          <Pause size={32} color={base.obsidian} fill={base.obsidian} />
        ) : (
          <Play size={32} color={base.obsidian} fill={base.obsidian} style={{ marginLeft: 4 }} />
        )}
      </Pressable>
      <Pressable onPress={engine.next} hitSlop={10} accessibilityLabel="Next track" style={styles.sideBtn}>
        <SkipForward size={28} color={base.moonlight} fill={base.moonlight} />
      </Pressable>
    </View>
  );

  const errorCard = !!error && (
    <View style={styles.errorCard}>
      <Text style={styles.errorTitle}>This track won’t play right now</Text>
      <Text style={styles.errorBody}>{error}</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
        <Button label="Try again" onPress={engine.retry} />
        <Button label="Skip it" kind="ghost" onPress={engine.next} />
      </View>
    </View>
  );

  const tools = (
    <View style={styles.tools}>
      <IconButton
        label={liked ? 'Remove from liked' : 'Like'}
        caption="Like"
        active={liked}
        onPress={() => actions.toggleLike(current)}
        icon={<Heart size={21} color={liked ? mood.accent : base.mist} fill={liked ? mood.accent : 'transparent'} />}
      />
      <IconButton
        label="Bookmark this moment"
        caption="Mark"
        onPress={addBookmark}
        disabled={live}
        icon={<Bookmark size={21} color={base.mist} />}
      />
      <IconButton
        label="Sleep timer"
        caption={sleepCaption(sleep)}
        active={sleep.mode !== 'off'}
        onPress={() => setSheet('sleep')}
        icon={<Moon size={21} color={sleep.mode !== 'off' ? mood.accent : base.mist} />}
      />
      <IconButton
        label="Mood"
        caption="Mood"
        onPress={() => setSheet('mood')}
        icon={<Palette size={21} color={base.mist} />}
      />
      <IconButton
        label="Focus mode"
        caption="Focus"
        onPress={() => setFocus(true)}
        icon={<Focus size={21} color={base.mist} />}
      />
      <IconButton
        label="Ambient visualizer"
        caption="Visual"
        onPress={() => router.push('/visualizer')}
        icon={<AudioLines size={21} color={base.mist} />}
      />
    </View>
  );

  const bookmarkStrip = bookmarks.length > 0 && (
    <View style={styles.panel}>
      <Label style={{ marginBottom: 10 }}>Bookmarks</Label>
      <View style={styles.chips}>
        {bookmarks.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => engine.seekTo(b.at)}
            onLongPress={() =>
              showActions(`Bookmark ${formatTime(b.at)}`, [
                { label: 'Jump here', run: () => engine.seekTo(b.at) },
                { label: 'Delete bookmark', destructive: true, run: () => actions.deleteBookmark(b.id) },
              ])
            }
            style={[styles.chip, { borderColor: mood.soft }]}
            accessibilityLabel={`Jump to ${formatTime(b.at)}${b.note ? `, ${b.note}` : ''}`}
          >
            <Text style={[styles.chipTime, { color: mood.accent }]}>{formatTime(b.at)}</Text>
            {!!b.note && (
              <Text style={styles.chipNote} numberOfLines={1}>
                {b.note}
              </Text>
            )}
          </Pressable>
        ))}
      </View>
    </View>
  );

  const profile = (
    <View style={styles.panel}>
      <Label style={{ marginBottom: 14 }}>Sound profile</Label>
      <Spectrum playing={playing} />
    </View>
  );

  const queuePanel = (
    <View style={[styles.panel, { paddingHorizontal: 8 }]}>
      <View style={styles.queueHead}>
        <Text style={styles.queueTitle} accessibilityRole="header">
          Listening queue
        </Text>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          {queue.length > index + 1 && (
            <Pressable onPress={engine.clearUpcoming} hitSlop={8}>
              <Text style={styles.queueAction}>Clear</Text>
            </Pressable>
          )}
          <Pressable onPress={saveSession} hitSlop={8} style={styles.saveBtn} accessibilityLabel="Save queue as a session">
            <Save size={16} color={mood.accent} />
            <Text style={[styles.queueAction, { color: mood.accent }]}>Save</Text>
          </Pressable>
        </View>
      </View>
      <QueueList
        queue={queue}
        index={index}
        onJump={engine.jumpTo}
        onMove={engine.move}
        onRemove={engine.removeAt}
        onPlayNext={(j) => engine.move(j, index + 1)}
        onDragChange={(d) => setScrollEnabled(!d)}
      />
    </View>
  );

  // ---------- layout ----------

  if (focus) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
        <View style={styles.focusTop}>
          <Pressable onPress={() => setFocus(false)} hitSlop={12} style={styles.focusExit} accessibilityLabel="Leave focus mode">
            <X size={20} color={base.mist} />
          </Pressable>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 40, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          {orbit}
          {titles}
          {timeline}
          {transport}
        </View>
      </View>
    );
  }

  const centre = (
    <View style={{ width: wide ? centreWidth : undefined }}>
      {header}
      {orbit}
      {titles}
      {timeline}
      {errorCard || transport}
      {tools}
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        scrollEnabled={scrollEnabled}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        {wide ? (
          <View style={{ flexDirection: 'row', gap: gutter, paddingHorizontal: gutter }}>
            {centre}
            <View style={{ flex: 1, gap: 14 }}>
              {queuePanel}
              {bookmarkStrip}
              {profile}
            </View>
          </View>
        ) : (
          <>
            {centre}
            <View style={{ gap: 14, marginTop: 8 }}>
              {bookmarkStrip}
              {queuePanel}
              {profile}
            </View>
          </>
        )}
      </ScrollView>

      <Sheet visible={sheet === 'sleep'} onClose={() => setSheet(null)} title="Sleep timer">
        {[15, 30, 45, 60, 90].map((m) => (
          <SheetOption
            key={m}
            label={`${m} minutes`}
            accent={mood.accent}
            selected={sleep.mode === 'timer' && sleep.minutes === m}
            onPress={() => {
              engine.setSleep({ mode: 'timer', minutes: m, endsAt: Date.now() + m * 60000 });
              setSheet(null);
            }}
          />
        ))}
        <SheetOption
          label="End of this track"
          accent={mood.accent}
          selected={sleep.mode === 'track'}
          onPress={() => {
            engine.setSleep({ mode: 'track' });
            setSheet(null);
          }}
        />
        {sleep.mode !== 'off' && (
          <SheetOption
            label="Turn off sleep timer"
            accent={mood.accent}
            onPress={() => {
              engine.setSleep({ mode: 'off' });
              setSheet(null);
            }}
          />
        )}
      </Sheet>

      <Sheet visible={sheet === 'mood'} onClose={() => setSheet(null)} title="Mood">
        {(Object.keys(moods) as MoodKey[]).map((k) => (
          <SheetOption
            key={k}
            label={moods[k].name}
            detail={moods[k].description}
            accent={moods[k].accent}
            selected={mood.key === k}
            leading={
              <View style={styles.swatchPair}>
                <View style={[styles.swatch, { backgroundColor: moods[k].accent }]} />
                <View style={[styles.swatch, styles.swatchBack, { backgroundColor: moods[k].deep }]} />
              </View>
            }
            onPress={() => actions.updateSettings({ mood: k })}
          />
        ))}
      </Sheet>
    </View>
  );
}

function QualityBadge({ source }: { source: AudioSource }) {
  const mood = useMood();
  const good = source.tier === 'best' || source.tier === 'live';
  const explain = () =>
    Alert.alert(
      source.tier === 'best'
        ? 'Best available audio'
        : source.tier === 'live'
          ? 'Live stream'
          : source.tier === 'standard'
            ? 'Lower-bitrate audio track'
            : 'Reduced audio quality',
      source.tier === 'best'
        ? `A dedicated ${source.label} stereo track: the highest-quality audio YouTube offers that an iPhone can play.`
        : source.tier === 'live'
          ? 'Live audio, streamed as it happens.'
          : source.tier === 'standard'
            ? `This server only offered a ${source.label} audio track for this one.`
            : 'This server didn’t offer an audio-only track, so Playvora is playing the sound from the combined video stream (about 96 kbps). A self-hosted server usually fixes this. See Settings.',
    );
  return (
    <Pressable onPress={explain} hitSlop={8} style={[styles.badge, { borderColor: good ? mood.soft : 'rgba(240,141,187,0.35)' }]}>
      <View style={[styles.badgeDot, { backgroundColor: good ? mood.accent : '#F08DBB' }]} />
      <Text style={styles.badgeText}>{source.tier === 'live' ? 'Live' : `Stereo ${source.label}`}</Text>
    </Pressable>
  );
}

function sleepCaption(s: Sleep) {
  if (s.mode === 'track') return 'Track end';
  if (s.mode === 'timer') return `${Math.max(1, Math.ceil((s.endsAt - Date.now()) / 60000))} min`;
  return 'Sleep';
}

function defaultSessionName() {
  const h = new Date().getHours();
  const part = h < 5 ? 'Late night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 22 ? 'Evening' : 'Late night';
  const day = new Date().toLocaleDateString(undefined, { weekday: 'short' });
  return `${part} session, ${day}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: base.obsidian },
  emptyWrap: { alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 32 },
  emptyTitle: { fontFamily: font.heading, fontSize: 24, color: base.moonlight, marginTop: 18 },
  emptyBody: { fontFamily: font.ui, fontSize: 15, lineHeight: 22, color: base.mist, textAlign: 'center', marginBottom: 8 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: gutter,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontFamily: font.monoMedium, fontSize: 11, color: base.mist },
  titles: { alignItems: 'center', paddingHorizontal: gutter + 8, marginTop: 22, gap: 6 },
  title: {
    fontFamily: font.heading,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.4,
    color: base.moonlight,
    textAlign: 'center',
  },
  channel: { fontFamily: font.ui, fontSize: 15, color: base.mist },
  timeline: { paddingHorizontal: gutter + 4, marginTop: 20 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  time: { fontFamily: font.mono, fontSize: 13, color: base.mist },
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 44,
    marginTop: 18,
  },
  sideBtn: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  tools: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: gutter - 4,
    marginTop: 26,
    marginBottom: 18,
  },
  panel: {
    backgroundColor: base.carbon,
    borderRadius: radius.lg,
    marginHorizontal: gutter - 6,
    padding: 20,
  },
  queueHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  queueTitle: { fontFamily: font.heading, fontSize: 20, color: base.moonlight },
  queueAction: { fontFamily: font.uiMedium, fontSize: 14, color: base.mist },
  saveBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: base.raised,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 260,
  },
  chipTime: { fontFamily: font.monoMedium, fontSize: 13 },
  chipNote: { fontFamily: font.ui, fontSize: 13, color: base.mist, flexShrink: 1 },
  errorCard: {
    backgroundColor: base.carbon,
    borderRadius: radius.lg,
    marginHorizontal: gutter - 6,
    marginTop: 18,
    padding: 18,
    gap: 6,
  },
  errorTitle: { fontFamily: font.heading, fontSize: 18, color: base.moonlight },
  errorBody: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, color: base.danger },
  focusTop: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: gutter },
  focusExit: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: base.carbon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchPair: { width: 34, height: 26 },
  swatch: { position: 'absolute', width: 22, height: 22, borderRadius: 11, top: 2, left: 0, zIndex: 1 },
  swatchBack: { left: 12, zIndex: 0 },
});
