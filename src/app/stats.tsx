import { router } from 'expo-router';
import { ChevronLeft } from '@/ui/icons';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEngine } from '@/player/engine';
import { actions, useStore } from '@/store/store';
import { base, font, formatDurationLong, gutter, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Label } from '@/ui/bits';
import { TrackRow } from '@/ui/TrackRow';

export default function Stats() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const mood = useMood();
  const engine = useEngine();
  const stats = useStore((s) => s.stats);

  const days = lastSevenDays();
  const dayValues = days.map((d) => stats.days[d.key] ?? 0);
  const weekSec = dayValues.reduce((a, b) => a + b, 0);
  const maxDay = Math.max(60, ...dayValues);

  const channels = Object.entries(stats.channels).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topChannel = channels[0]?.[1] ?? 1;
  const tracks = Object.values(stats.tracks).sort((a, b) => b.sec - a.sec).slice(0, 8);

  const chartW = Math.min(width, 640) - gutter * 2 - 40;
  const chartH = 120;
  const slot = chartW / 7;
  const barW = Math.min(28, slot * 0.5);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: insets.bottom + 40 }}>
      <View style={styles.top}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Back" style={{ width: 40, height: 40, justifyContent: 'center' }}>
          <ChevronLeft size={24} color={base.moonlight} />
        </Pressable>
      </View>

      <Text style={styles.heading} accessibilityRole="header">
        {stats.totalSec >= 60 ? `You’ve listened for ${formatDurationLong(stats.totalSec)}.` : 'Your listening, over time.'}
      </Text>
      <Text style={styles.lead}>
        {stats.totalSec >= 60
          ? `${formatDurationLong(weekSec)} of that was in the last seven days.`
          : 'Play something and your listening time, artists and favourite tracks show up here.'}
      </Text>

      <View style={styles.panel}>
        <Label style={{ marginBottom: 16 }}>Last seven days</Label>
        <Svg width={chartW} height={chartH + 22} accessibilityLabel="Minutes listened per day">
          {days.map((d, i) => {
            const v = dayValues[i];
            const h = Math.max(4, (v / maxDay) * chartH);
            return [
              <Rect
                key={`b${d.key}`}
                x={i * slot + (slot - barW) / 2}
                y={chartH - h}
                width={barW}
                height={h}
                rx={6}
                fill={i === 6 ? mood.accent : mood.deep}
                opacity={v ? 1 : 0.35}
              />,
              <SvgText
                key={`t${d.key}`}
                x={i * slot + slot / 2}
                y={chartH + 18}
                fontSize={11}
                fontFamily={font.mono}
                fill={base.faint}
                textAnchor="middle"
              >
                {d.label}
              </SvgText>,
            ];
          })}
        </Svg>
      </View>

      {channels.length > 0 && (
        <View style={styles.panel}>
          <Label style={{ marginBottom: 12 }}>Top artists</Label>
          {channels.map(([name, sec]) => (
            <View key={name} style={styles.artistRow}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Text style={styles.artist} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.mono}>{formatDurationLong(sec)}</Text>
              </View>
              <View style={styles.track}>
                <View style={{ width: `${(sec / topChannel) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: mood.accent }} />
              </View>
            </View>
          ))}
        </View>
      )}

      {tracks.length > 0 && (
        <View style={[styles.panel, { paddingHorizontal: 8 }]}>
          <Label style={{ marginBottom: 6, paddingHorizontal: 12 }}>Most played</Label>
          {tracks.map((t) => (
            <TrackRow
              key={t.track.id}
              track={t.track}
              subtitle={`${t.plays} ${t.plays === 1 ? 'play' : 'plays'}, ${formatDurationLong(t.sec)}`}
              onPress={() => engine.play(t.track)}
            />
          ))}
        </View>
      )}

      {stats.totalSec > 0 && (
        <Pressable
          onPress={() =>
            Alert.alert('Reset listening stats?', 'Your history, likes and sessions are kept.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Reset', style: 'destructive', onPress: actions.resetStats },
            ])
          }
          style={{ alignSelf: 'center', marginTop: 12, padding: 10 }}
        >
          <Text style={{ fontFamily: font.uiMedium, fontSize: 14, color: base.faint }}>Reset stats</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function lastSevenDays() {
  const out: { key: string; label: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
    });
  }
  return out;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: base.obsidian },
  top: { paddingHorizontal: gutter - 6, height: 44, justifyContent: 'center' },
  heading: {
    fontFamily: font.heading,
    fontSize: 30,
    lineHeight: 35,
    letterSpacing: -0.6,
    color: base.moonlight,
    paddingHorizontal: gutter,
    maxWidth: 560,
  },
  lead: { fontFamily: font.ui, fontSize: 15, lineHeight: 22, color: base.mist, paddingHorizontal: gutter, marginTop: 8, marginBottom: 20, maxWidth: 480 },
  panel: { backgroundColor: base.carbon, borderRadius: radius.lg, marginHorizontal: gutter - 6, padding: 20, marginBottom: 14, maxWidth: 640 },
  artistRow: { gap: 8, marginBottom: 14 },
  artist: { flex: 1, fontFamily: font.uiMedium, fontSize: 15, color: base.moonlight },
  mono: { fontFamily: font.mono, fontSize: 12, color: base.mist },
  track: { height: 6, borderRadius: 3, backgroundColor: base.raised, overflow: 'hidden' },
});
