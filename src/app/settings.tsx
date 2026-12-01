import { router } from 'expo-router';
import { X } from '@/ui/icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SourceSetting, yt } from '@/api';
import { actions, useStore } from '@/store/store';
import { base, font, gutter, MoodKey, moods, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Label } from '@/ui/bits';

type Mode = SourceSetting['mode'];

export default function Settings() {
  const insets = useSafeAreaInsets();
  const mood = useMood();
  const settings = useStore((s) => s.settings);
  const saved = settings.source;
  const [mode, setMode] = useState<Mode>(saved.mode);
  const [url, setUrl] = useState(saved.mode === 'auto' ? '' : saved.url);
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = (m: Mode) => {
    setMode(m);
    setCheck(null);
    if (m === 'auto') actions.updateSettings({ source: { mode: 'auto' } });
  };

  const save = async () => {
    if (mode === 'auto') return;
    let clean = url.trim().replace(/\/+$/, '');
    if (!clean) return;
    if (!/^https?:\/\//.test(clean)) clean = `https://${clean}`;
    setChecking(true);
    setCheck(null);
    try {
      const n = await yt.test({ mode, url: clean });
      actions.updateSettings({ source: { mode, url: clean } });
      setUrl(clean);
      setCheck({ ok: true, text: `Connected. A test search returned ${n} results.` });
    } catch (e) {
      setCheck({ ok: false, text: (e as Error).message });
    } finally {
      setChecking(false);
    }
  };

  const options: { m: Mode; title: string; body: string }[] = [
    {
      m: 'auto',
      title: 'Public servers',
      body: settings.lastGoodServer
        ? `Races several and keeps the fastest. Last used: ${settings.lastGoodServer.replace(/^https?:\/\//, '')}`
        : 'Races several public Piped servers and keeps the fastest.',
    },
    { m: 'piped', title: 'My Piped server', body: 'The API address, for example https://pipedapi.example.com' },
    { m: 'invidious', title: 'My Invidious server', body: 'The site address, for example https://yt.example.com' },
  ];

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.heading} accessibilityRole="header">
          Settings
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close settings">
          <X size={22} color={base.mist} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <Label style={styles.groupLabel}>Audio source</Label>
        <Text style={styles.note}>
          Playvora streams through Piped or Invidious, open-source servers that fetch YouTube with no ads or
          tracking. It always picks the best audio an iPhone can play: a dedicated AAC track at up to 128 kbps,
          which is the most YouTube offers. Public servers are often blocked or only hand out lower-quality
          sound. A server you host yourself gives you full quality reliably.
        </Text>

        <View style={styles.group}>
          {options.map((o, i) => {
            const on = mode === o.m;
            return (
              <Pressable
                key={o.m}
                onPress={() => pick(o.m)}
                style={[styles.row, i > 0 && styles.divider]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <View style={[styles.radio, on && { borderColor: mood.accent }]}>
                  {on && <View style={[styles.radioDot, { backgroundColor: mood.accent }]} />}
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.rowTitle}>{o.title}</Text>
                  <Text style={styles.rowBody}>{o.body}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {mode !== 'auto' && (
          <View style={styles.urlBlock}>
            <TextInput
              value={url}
              onChangeText={(t) => {
                setUrl(t);
                setCheck(null);
              }}
              placeholder={mode === 'piped' ? 'https://pipedapi.example.com' : 'https://yt.example.com'}
              placeholderTextColor={base.faint}
              selectionColor={mood.accent}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="done"
              onSubmitEditing={save}
              style={styles.urlInput}
              accessibilityLabel="Server address"
            />
            <Pressable
              style={[styles.button, { backgroundColor: mood.accent }, (!url.trim() || checking) && { opacity: 0.5 }]}
              onPress={save}
              disabled={!url.trim() || checking}
            >
              {checking ? <ActivityIndicator color={base.obsidian} /> : <Text style={styles.buttonText}>Check and save</Text>}
            </Pressable>
            {check && <Text style={[styles.check, { color: check.ok ? mood.accent : base.danger }]}>{check.text}</Text>}
          </View>
        )}

        <Label style={styles.groupLabel}>Playback</Label>
        <View style={styles.group}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.rowTitle}>Keep going with related tracks</Text>
              <Text style={styles.rowBody}>When the queue runs out, play something related.</Text>
            </View>
            <Switch
              value={settings.autoplay}
              onValueChange={(v) => actions.updateSettings({ autoplay: v })}
              trackColor={{ true: mood.deep, false: base.raised }}
              ios_backgroundColor={base.raised}
            />
          </View>
        </View>

        <Label style={styles.groupLabel}>Mood</Label>
        <View style={styles.moodRow}>
          {(Object.keys(moods) as MoodKey[]).map((k) => {
            const m = moods[k];
            const on = settings.mood === k;
            return (
              <Pressable
                key={k}
                onPress={() => actions.updateSettings({ mood: k })}
                style={[styles.moodCard, on && { borderColor: m.accent }]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${m.name} mood`}
              >
                <View style={[styles.moodDisc, { backgroundColor: m.disc }]}>
                  <View style={[styles.moodRing, { borderColor: m.accent }]} />
                </View>
                <Text style={[styles.moodName, on && { color: m.accent }]}>{m.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: base.obsidian },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: gutter,
    paddingTop: 24,
    paddingBottom: 4,
  },
  heading: { fontFamily: font.heading, fontSize: 30, letterSpacing: -0.5, color: base.moonlight },
  groupLabel: { paddingHorizontal: gutter, marginTop: 28, marginBottom: 10 },
  note: { fontFamily: font.ui, fontSize: 14, lineHeight: 21, color: base.mist, paddingHorizontal: gutter, marginBottom: 14, maxWidth: 520 },
  group: { marginHorizontal: gutter - 6, backgroundColor: base.carbon, borderRadius: radius.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 15 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: base.line },
  rowTitle: { fontFamily: font.uiMedium, fontSize: 15, color: base.moonlight },
  rowBody: { fontFamily: font.ui, fontSize: 13, lineHeight: 18, color: base.mist },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: base.faint, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  urlBlock: { paddingHorizontal: gutter, marginTop: 12, gap: 10 },
  urlInput: {
    height: 50,
    borderRadius: radius.md,
    backgroundColor: base.carbon,
    paddingHorizontal: 16,
    fontFamily: font.mono,
    fontSize: 14,
    color: base.moonlight,
  },
  button: { height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: font.uiSemi, fontSize: 15, color: base.obsidian },
  check: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  moodRow: { flexDirection: 'row', gap: 10, paddingHorizontal: gutter - 6 },
  moodCard: {
    flex: 1,
    alignItems: 'center',
    gap: 10,
    paddingVertical: 16,
    backgroundColor: base.carbon,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  moodDisc: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  moodRing: { width: 36, height: 36, borderRadius: 18, borderWidth: 3 },
  moodName: { fontFamily: font.uiMedium, fontSize: 13, color: base.mist },
});
