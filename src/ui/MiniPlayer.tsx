import { router } from 'expo-router';
import { Pause, Play, SkipForward } from '@/ui/icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { useEngine, usePlayback } from '@/player/engine';
import { base, font, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Artwork } from './bits';

/** Compact floating player. The play button wears a tiny orbit ring for progress. */
export function MiniPlayer() {
  const { current, loading, error, toggle, next, queue, index } = useEngine();
  const { currentTime, duration, playing } = usePlayback();
  const mood = useMood();
  if (!current) return null;

  const p = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const R = 19;
  const C = 2 * Math.PI * R;

  return (
    <Pressable
      onPress={() => router.navigate('/studio')}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`Now playing ${current.title}. Opens the listening studio.`}
    >
      <Artwork uri={current.thumbnail} size={44} round />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {current.title}
        </Text>
        <Text style={[styles.sub, !!error && { color: base.danger }]} numberOfLines={1}>
          {error ? 'Couldn’t play this one' : loading ? 'Tuning in…' : current.channel}
        </Text>
      </View>
      <Pressable onPress={toggle} hitSlop={8} accessibilityLabel={playing ? 'Pause' : 'Play'} style={styles.ringBtn}>
        <Svg width={46} height={46} style={StyleSheet.absoluteFill}>
          <Circle cx={23} cy={23} r={R} stroke={base.line} strokeWidth={3} fill="none" />
          <G rotation={-90} origin="23, 23">
            <Circle
              cx={23}
              cy={23}
              r={R}
              stroke={mood.accent}
              strokeWidth={3}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${C} ${C}`}
              strokeDashoffset={C * (1 - Math.max(0.01, p))}
            />
          </G>
        </Svg>
        {loading ? (
          <ActivityIndicator color={mood.accent} size="small" />
        ) : playing ? (
          <Pause size={18} color={base.moonlight} fill={base.moonlight} />
        ) : (
          <Play size={18} color={base.moonlight} fill={base.moonlight} style={{ marginLeft: 2 }} />
        )}
      </Pressable>
      <Pressable
        onPress={next}
        hitSlop={8}
        accessibilityLabel="Next track"
        style={[styles.nextBtn, index >= queue.length - 1 && { opacity: 0.5 }]}
      >
        <SkipForward size={20} color={base.mist} />
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: base.raised,
    borderRadius: radius.lg,
    padding: 8,
    paddingRight: 10,
    marginHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: base.line,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: font.uiSemi, fontSize: 14, color: base.moonlight },
  sub: { fontFamily: font.ui, fontSize: 12, color: base.mist },
  ringBtn: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  nextBtn: { width: 36, height: 46, alignItems: 'center', justifyContent: 'center' },
});
