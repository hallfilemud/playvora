import { router } from 'expo-router';
import { Search, Settings, X } from '@/ui/icons';
import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Track, yt } from '@/api';
import { useEngine } from '@/player/engine';
import { actions, useStore } from '@/store/store';
import { base, font, gutter, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Button, Label, Wordmark } from '@/ui/bits';
import { trackActions } from '@/ui/trackActions';
import { TrackRow } from '@/ui/TrackRow';

export default function Discover() {
  const insets = useSafeAreaInsets();
  const mood = useMood();
  const engine = useEngine();
  const searches = useStore((s) => s.searches);
  const history = useStore((s) => s.history);
  const liked = useStore((s) => s.liked);

  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [focused, setFocused] = useState(false);
  const [suggest, setSuggest] = useState<{ q: string; list: string[] }>({ q: '', list: [] });
  const [results, setResults] = useState<Track[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const tokenRef = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (!focused || q.length < 2 || q === submitted) return;
    const t = setTimeout(() => {
      yt.suggestions(q).then((s) => setSuggest({ q, list: s.filter((x) => x.toLowerCase() !== q.toLowerCase()) }));
    }, 220);
    return () => clearTimeout(t);
  }, [query, focused, submitted]);
  // Only show suggestions that belong to what's typed right now
  const suggestions = suggest.q === query.trim() && query.trim() !== submitted ? suggest.list : [];

  const runSearch = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const tk = ++tokenRef.current;
    Keyboard.dismiss();
    setQuery(q);
    setSubmitted(q);
    setSuggest({ q: '', list: [] });
    setResults([]);
    setNext(null);
    setError(null);
    setLoading(true);
    actions.addSearch(q);
    try {
      const page = await yt.search(q);
      if (tk !== tokenRef.current) return;
      setResults(page.items);
      setNext(page.next ?? null);
    } catch (e) {
      if (tk === tokenRef.current) setError((e as Error).message);
    } finally {
      if (tk === tokenRef.current) setLoading(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!next || loadingMore || loading) return;
    const tk = tokenRef.current;
    setLoadingMore(true);
    try {
      const page = await yt.search(submitted, next);
      if (tk !== tokenRef.current) return;
      setResults((r) => {
        const seen = new Set(r.map((x) => x.id));
        return [...r, ...page.items.filter((x) => !seen.has(x.id))];
      });
      setNext(page.next ?? null);
    } catch {
      setNext(null);
    } finally {
      setLoadingMore(false);
    }
  }, [next, loadingMore, loading, submitted]);

  const clear = () => {
    tokenRef.current++;
    setQuery('');
    setSubmitted('');
    setResults([]);
    setError(null);
    setLoading(false);
    inputRef.current?.focus();
  };

  const likedIds = new Set(liked.map((l) => l.id));
  const currentId = engine.current?.id;

  const renderTrack = ({ item: t }: { item: Track }) => (
    <TrackRow
      track={t}
      active={t.id === currentId}
      onPress={() => engine.play(t)}
      actions={trackActions(t, engine, likedIds.has(t.id))}
    />
  );

  const showSuggestions = focused && suggestions.length > 0;
  const showRecent = focused && !query.trim() && searches.length > 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.top}>
        <Wordmark />
        <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings">
          <Settings size={22} color={base.mist} />
        </Pressable>
      </View>

      <View style={styles.searchRow}>
        <View style={[styles.field, focused && { borderColor: mood.accent }]}>
          <Search size={18} color={focused ? mood.accent : base.faint} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => runSearch(query)}
            placeholder="Search music, artists, videos"
            placeholderTextColor={base.faint}
            selectionColor={mood.accent}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            style={styles.input}
            accessibilityLabel="Search music, artists, videos"
          />
          {!!query && (
            <Pressable onPress={clear} hitSlop={10} accessibilityLabel="Clear search">
              <X size={16} color={base.faint} />
            </Pressable>
          )}
        </View>
      </View>

      {showSuggestions || showRecent ? (
        <FlatList
          keyboardShouldPersistTaps="handled"
          data={showSuggestions ? suggestions : searches}
          keyExtractor={(s) => s}
          contentContainerStyle={styles.listPad}
          ListHeaderComponent={
            !showSuggestions ? (
              <Label
                style={styles.label}
                right={
                  <Pressable onPress={actions.clearSearches} hitSlop={8}>
                    <Text style={styles.labelAction}>Clear</Text>
                  </Pressable>
                }
              >
                Recent searches
              </Label>
            ) : undefined
          }
          renderItem={({ item: s }) => (
            <Pressable
              onPress={() => runSearch(s)}
              style={({ pressed }) => [styles.suggestion, pressed && { backgroundColor: base.raised }]}
            >
              <Search size={15} color={base.faint} />
              <Text style={styles.suggestionText} numberOfLines={1}>
                {s}
              </Text>
            </Pressable>
          )}
        />
      ) : submitted ? (
        loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={mood.accent} size="large" />
          </View>
        ) : error ? (
          <View style={styles.message}>
            <Text style={styles.messageTitle}>Search didn’t go through</Text>
            <Text style={styles.messageBody}>{error}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <Button label="Try again" onPress={() => runSearch(submitted)} />
              <Button label="Choose a server" kind="ghost" onPress={() => router.push('/settings')} />
            </View>
          </View>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(t) => t.id}
            renderItem={renderTrack}
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.listPad}
            onEndReached={loadMore}
            onEndReachedThreshold={0.6}
            ListEmptyComponent={
              <View style={styles.message}>
                <Text style={styles.messageTitle}>Nothing found for “{submitted}”</Text>
                <Text style={styles.messageBody}>Try fewer words, or check the spelling.</Text>
              </View>
            }
            ListFooterComponent={
              loadingMore ? <ActivityIndicator color={base.faint} style={{ marginVertical: 20 }} /> : undefined
            }
          />
        )
      ) : (
        <FlatList
          data={history.slice(0, 12)}
          keyExtractor={(t) => t.id}
          renderItem={renderTrack}
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.listPad}
          ListHeaderComponent={
            history.length ? (
              <Label style={styles.label}>Jump back in</Label>
            ) : (
              <View style={styles.intro}>
                <Text style={styles.introTitle}>Everything on YouTube, as pure audio.</Text>
                <Text style={styles.introBody}>
                  No ads and no video eating your data. Playvora picks the best audio track available and
                  keeps playing when you switch apps or lock your phone.
                </Text>
              </View>
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: base.obsidian },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: gutter,
    height: 48,
  },
  searchRow: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 8 },
  field: {
    height: 50,
    borderRadius: radius.pill,
    backgroundColor: base.carbon,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  input: { flex: 1, height: '100%', fontFamily: font.ui, fontSize: 16, color: base.moonlight },
  listPad: { paddingHorizontal: gutter - 12, paddingBottom: 24 },
  label: { paddingHorizontal: 12, paddingTop: 18, paddingBottom: 8 },
  labelAction: { fontFamily: font.uiMedium, fontSize: 13, color: base.mist },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, paddingVertical: 14, borderRadius: radius.md },
  suggestionText: { flex: 1, fontFamily: font.ui, fontSize: 16, color: base.moonlight },
  center: { flex: 1, alignItems: 'center', paddingTop: 80 },
  message: { paddingHorizontal: gutter, paddingTop: 48, gap: 8 },
  messageTitle: { fontFamily: font.heading, fontSize: 22, color: base.moonlight },
  messageBody: { fontFamily: font.ui, fontSize: 15, lineHeight: 22, color: base.mist, maxWidth: 380 },
  intro: { paddingHorizontal: 12, paddingTop: 56, gap: 16 },
  introTitle: { fontFamily: font.heading, fontSize: 36, lineHeight: 40, letterSpacing: -0.8, color: base.moonlight },
  introBody: { fontFamily: font.ui, fontSize: 16, lineHeight: 24, color: base.mist, maxWidth: 380 },
});
