import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { X } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BANDS } from '@/player/levels';
import { useEngine, usePlayback } from '@/player/engine';
import { base, font } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Artwork } from '@/ui/bits';
import { useBands } from '@/ui/Spectrum';

const SPOKES = 96;

/** Full-screen ambient visualizer: a radial spectrum orbiting the artwork. */
export default function Visualizer() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const mood = useMood();
  const { current } = useEngine();
  const { playing } = usePlayback();
  const { bands, level, live } = useBands();

  const size = Math.min(width, height) * 0.92;
  const c = size / 2;
  const inner = size * 0.24;
  const maxLen = size * 0.22;

  // Idle drift when there's no live audio data: a slow clock of its own
  const [t, setT] = useState(0);
  useEffect(() => {
    if (live) return;
    const id = setInterval(() => setT((x) => x + (playing ? 0.12 : 0.03)), 50);
    return () => clearInterval(id);
  }, [live, playing]);

  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 60000, easing: Easing.linear, useNativeDriver: true }),
    );
    if (playing) loop.start();
    return () => loop.stop();
  }, [playing, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Pressable style={[styles.screen, { paddingTop: insets.top }]} onPress={() => router.back()} accessibilityLabel="Close visualizer">
      <View style={styles.close}>
        <X size={22} color={base.faint} />
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
          <Svg width={size} height={size}>
            <Circle cx={c} cy={c} r={inner + maxLen + 10} stroke={base.line} strokeWidth={1} fill="none" />
            {Array.from({ length: SPOKES }).map((_, i) => {
              // Mirror the 16 bands around the circle
              const pos = i % (BANDS * 2);
              const band = pos < BANDS ? pos : BANDS * 2 - 1 - pos;
              const v = live && playing
                ? bands[band]
                : 0.16 + (playing ? 0.12 : 0.04) * (Math.sin(t + i * 0.35) + Math.sin(t * 0.6 - i * 0.13)) / 2;
              const len = 6 + v * maxLen;
              const a = (i / SPOKES) * Math.PI * 2;
              const x1 = c + Math.cos(a) * inner;
              const y1 = c + Math.sin(a) * inner;
              const x2 = c + Math.cos(a) * (inner + len);
              const y2 = c + Math.sin(a) * (inner + len);
              return (
                <Line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={i % 2 ? mood.accent : mood.deep}
                  strokeOpacity={0.45 + v * 0.55}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              );
            })}
          </Svg>
        </Animated.View>
        <View
          style={{
            position: 'absolute',
            transform: [{ scale: 1 + (live && playing ? level * 0.08 : 0) }],
          }}
        >
          <Artwork uri={current?.thumbnail} size={inner * 2 - 16} round />
        </View>
      </View>

      <View style={[styles.caption, { paddingBottom: insets.bottom + 28 }]}>
        <Text style={styles.title} numberOfLines={2}>
          {current?.title ?? 'Nothing playing'}
        </Text>
        {!!current && <Text style={styles.channel}>{current.channel}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: base.obsidian },
  close: { alignSelf: 'flex-end', padding: 20 },
  caption: { alignItems: 'center', paddingHorizontal: 32, gap: 6 },
  title: { fontFamily: font.heading, fontSize: 24, lineHeight: 29, color: base.moonlight, textAlign: 'center' },
  channel: { fontFamily: font.ui, fontSize: 15, color: base.mist },
});
