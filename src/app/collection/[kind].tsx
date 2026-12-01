import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Play } from '@/ui/icons';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Track } from '@/api';
import { useEngine } from '@/player/engine';
import { actions, BookmarkEntry, useStore } from '@/store/store';
import { base, font, formatTime, gutter } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Button } from '@/ui/bits';
import { trackActions } from '@/ui/trackActions';
import { TrackRow } from '@/ui/TrackRow';

const TITLES: Record<string, string> = {
  history: 'Recently played',
  liked: 'Liked tracks',
  bookmarks: 'Bookmarks',
};

const EMPTY: Record<string, string> = {
  history: 'Tracks you play show up here.',
  liked: 'Tap the heart in the studio to keep a track here.',
  bookmarks: 'In the studio, tap Mark to save a moment in a long mix, podcast or talk, then jump straight back to it.',
};

export default function Collection() {
  const { kind = 'history' } = useLocalSearchParams<{ kind: string }>();
  const insets = useSafeAreaInsets();
  const mood = useMood();
  const engine = useEngine();
  const history = useStore((s) => s.history);
  const liked = useStore((s) => s.liked);
  const bookmarks = useStore((s) => s.bookmarks);
  const likedIds = new Set(liked.map((l) => l.id));
  const tracks: Track[] = kind === 'liked' ? liked : history;

  const openBookmark = (b: BookmarkEntry) => {
    if (engine.current?.id === b.track.id) engine.seekTo(b.at);
    else engine.playQueue([b.track], 0, b.at);
    router.navigate('/studio');
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6 }]}>
      <View style={styles.top}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back" style={styles.back}>
          <ChevronLeft size={24} color={base.moonlight} />
        </Pressable>
        {kind === 'history' && history.length > 0 && (
          <Pressable
            hitSlop={8}
            onPress={() =>
              Alert.alert('Clear recently played?', undefined, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: actions.clearHistory },
              ])
            }
          >
            <Text style={styles.topAction}>Clear</Text>
          </Pressable>
        )}
      </View>
      <Text style={styles.heading} accessibilityRole="header">
        {TITLES[kind] ?? 'Collection'}
      </Text>

      {kind === 'bookmarks' ? (
        <FlatList
          data={bookmarks}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>{EMPTY.bookmarks}</Text>}
          renderItem={({ item: b }) => (
            <TrackRow
              track={b.track}
              subtitle={b.note ? b.note : b.track.channel}
              onPress={() => openBookmark(b)}
              trailing={<Text style={[styles.mono, { color: mood.accent }]}>{formatTime(b.at)}</Text>}
              actions={[
                { label: 'Jump to this moment', run: () => openBookmark(b) },
                { label: 'Delete bookmark', destructive: true, run: () => actions.deleteBookmark(b.id) },
              ]}
            />
          )}
        />
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(t) => t.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            tracks.length > 1 ? (
              <View style={styles.playAll}>
                <Button
                  label="Play all"
                  icon={<Play size={16} color={base.obsidian} fill={base.obsidian} />}
                  onPress={() => {
                    engine.playQueue(tracks, 0);
                    router.navigate('/studio');
                  }}
                />
              </View>
            ) : undefined
          }
          ListEmptyComponent={<Text style={styles.empty}>{EMPTY[kind]}</Text>}
          renderItem={({ item: t, index: i }) => (
            <TrackRow
              track={t}
              active={engine.current?.id === t.id}
              onPress={() => engine.playQueue(tracks, i)}
              actions={[
                ...trackActions(t, engine, likedIds.has(t.id)),
                ...(kind === 'history'
                  ? [{ label: 'Remove from history', destructive: true, run: () => actions.removeFromHistory(t.id) }]
                  : []),
              ]}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: base.obsidian },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter - 6, height: 44 },
  back: { width: 40, height: 40, justifyContent: 'center' },
  topAction: { fontFamily: font.uiMedium, fontSize: 14, color: base.mist },
  heading: { fontFamily: font.heading, fontSize: 30, letterSpacing: -0.5, color: base.moonlight, paddingHorizontal: gutter, marginBottom: 10 },
  list: { paddingHorizontal: gutter - 12, paddingBottom: 40 },
  playAll: { alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
  empty: { fontFamily: font.ui, fontSize: 15, lineHeight: 22, color: base.mist, paddingHorizontal: 12, paddingTop: 24, maxWidth: 380 },
  mono: { fontFamily: font.monoMedium, fontSize: 13 },
});
