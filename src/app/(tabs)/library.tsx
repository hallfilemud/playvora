import { Href, router } from 'expo-router';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEngine } from '@/player/engine';
import { actions, Session, useStore } from '@/store/store';
import { base, font, formatDurationLong, formatTime, gutter, radius, swatches } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Label } from '@/ui/bits';
import { showActions } from '@/ui/TrackRow';

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const mood = useMood();
  const engine = useEngine();
  const history = useStore((s) => s.history);
  const liked = useStore((s) => s.liked);
  const bookmarks = useStore((s) => s.bookmarks);
  const sessions = useStore((s) => s.sessions);
  const totalSec = useStore((s) => s.stats.totalSec);

  const collection: { label: string; detail: string; href: Href }[] = [
    { label: 'Recently played', detail: count(history.length, 'track'), href: '/collection/history' },
    { label: 'Liked tracks', detail: count(liked.length, 'track'), href: '/collection/liked' },
    { label: 'Bookmarks', detail: count(bookmarks.length, 'moment'), href: '/collection/bookmarks' },
    { label: 'Listening stats', detail: totalSec ? formatDurationLong(totalSec) : 'Nothing yet', href: '/stats' },
  ];

  const resume = (s: Session) => {
    engine.playQueue(s.tracks, s.index, s.position);
    router.navigate('/studio');
  };

  const manage = (s: Session) =>
    showActions(s.name, [
      { label: 'Resume', run: () => resume(s) },
      {
        label: 'Rename',
        run: () =>
          Platform.OS === 'ios'
            ? Alert.prompt('Rename session', undefined, (name) => name?.trim() && actions.renameSession(s.id, name.trim()), 'plain-text', s.name)
            : undefined,
      },
      {
        label: 'Delete session',
        destructive: true,
        run: () =>
          Alert.alert(`Delete “${s.name}”?`, 'The tracks stay in your history.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => actions.deleteSession(s.id) },
          ]),
      },
    ]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 24 }}
    >
      <Text style={styles.heading} accessibilityRole="header">
        Library
      </Text>

      <View style={styles.panel}>
        <Label style={styles.panelLabel}>Your collection</Label>
        {collection.map((c) => (
          <Pressable
            key={c.label}
            onPress={() => router.push(c.href)}
            style={({ pressed }) => [styles.collectionRow, pressed && { backgroundColor: mood.soft }]}
            accessibilityRole="button"
            accessibilityLabel={`${c.label}, ${c.detail}`}
          >
            <View style={[styles.bullet, { backgroundColor: mood.accent }]} />
            <Text style={styles.collectionLabel}>{c.label}</Text>
            <Text style={styles.collectionDetail}>{c.detail}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.panel}>
        <Label style={styles.panelLabel}>Saved sessions</Label>
        {sessions.length === 0 ? (
          <Text style={styles.empty}>
            Save your queue from the studio to come back to it later, right where you stopped.
          </Text>
        ) : (
          sessions.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => resume(s)}
              onLongPress={() => manage(s)}
              style={({ pressed }) => [styles.sessionRow, pressed && { backgroundColor: base.raised }]}
              accessibilityRole="button"
              accessibilityLabel={`${s.name}, ${s.tracks.length} tracks. Resumes playback.`}
              accessibilityHint="Long press to rename or delete"
            >
              <View style={[styles.tile, { backgroundColor: swatches[s.swatch % swatches.length] }]} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.sessionName} numberOfLines={1}>
                  {s.name}
                </Text>
                <Text style={styles.sessionMeta} numberOfLines={1}>
                  {count(s.tracks.length, 'track')}, resumes at track {s.index + 1}
                  {s.position > 5 ? ` from ${formatTime(s.position)}` : ''}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function count(n: number, noun: string) {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: base.obsidian },
  heading: {
    fontFamily: font.heading,
    fontSize: 32,
    letterSpacing: -0.6,
    color: base.moonlight,
    paddingHorizontal: gutter,
    marginTop: 8,
    marginBottom: 16,
  },
  panel: {
    backgroundColor: base.carbon,
    borderRadius: radius.lg,
    marginHorizontal: gutter - 6,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginBottom: 14,
  },
  panelLabel: { paddingHorizontal: 12, paddingBottom: 8 },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderRadius: radius.sm,
  },
  bullet: { width: 9, height: 9, borderRadius: 5 },
  collectionLabel: { flex: 1, fontFamily: font.uiMedium, fontSize: 16, color: base.moonlight },
  collectionDetail: { fontFamily: font.ui, fontSize: 13, color: base.faint },
  empty: { fontFamily: font.ui, fontSize: 14, lineHeight: 21, color: base.mist, paddingHorizontal: 12, paddingVertical: 8 },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.sm,
  },
  tile: { width: 52, height: 52, borderRadius: radius.sm },
  sessionName: { fontFamily: font.uiMedium, fontSize: 16, color: base.moonlight },
  sessionMeta: { fontFamily: font.ui, fontSize: 13, color: base.faint },
});
