import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { useLatest } from '@/lib/useLatest';
import { Animated, Easing, PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G } from 'react-native-svg';
import { levelAnim } from '@/player/levels';
import { base } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { CROP } from './bits';

type Props = {
  size: number;
  artwork?: string;
  progress: number; // 0..1
  playing: boolean;
  seekable: boolean;
  onSeekPreview: (fraction: number | null) => void;
  onSeek: (fraction: number) => void;
  onTapCenter: () => void;
};

const ORBIT_LINES = 8;

/** Angle around the centre as 0..1, starting at 12 o'clock and going clockwise. */
function fractionAt(x: number, y: number, c: number) {
  let a = Math.atan2(x - c, -(y - c));
  if (a < 0) a += 2 * Math.PI;
  return a / (2 * Math.PI);
}

/**
 * The orbital seek controller. The ring is the timeline: drag the knob (or
 * anywhere on the ring) around the circle to scrub. The artwork in the middle
 * breathes with the music's real loudness and its orbit lines turn while playing.
 */
export function Orbit({ size, artwork, progress, playing, seekable, onSeekPreview, onSeek, onTapCenter }: Props) {
  const mood = useMood();
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? progress;

  const c = size / 2;
  const ringR = c - 20;
  const artR = size * 0.33;
  const circumference = 2 * Math.PI * ringR;
  const angle = shown * 2 * Math.PI - Math.PI / 2;
  const knob = { x: c + ringR * Math.cos(angle), y: c + ringR * Math.sin(angle) };

  // Orbit lines rotate while playing
  const [spin] = useState(() => new Animated.Value(0));
  const spinLoop = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    if (playing) {
      spinLoop.current = Animated.loop(
        Animated.timing(spin, { toValue: 1, duration: 28000, easing: Easing.linear, useNativeDriver: true }),
      );
      spinLoop.current.start();
    } else {
      spinLoop.current?.stop();
    }
    return () => spinLoop.current?.stop();
  }, [playing, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const artScale = levelAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] });
  const glowScale = levelAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const glowOpacity = levelAnim.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.5] });

  // Gesture: ring = seek, centre = tap to play/pause
  const geo = useLatest({ c, artR, seekable });
  const handlers = useLatest({ onSeekPreview, onSeek, onTapCenter });
  const mode = useRef<'seek' | 'tap' | null>(null);

  // PanResponder only calls these handlers on touch events, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => mode.current === 'seek',
      onPanResponderTerminationRequest: () => mode.current !== 'seek',
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        const { c, artR, seekable } = geo.current;
        const dist = Math.hypot(x - c, y - c);
        if (dist <= artR) {
          mode.current = 'tap';
          return;
        }
        if (!seekable) {
          mode.current = null;
          return;
        }
        mode.current = 'seek';
        Haptics.selectionAsync().catch(() => {});
        const f = fractionAt(x, y, c);
        setDrag(f);
        handlers.current.onSeekPreview(f);
      },
      onPanResponderMove: (e) => {
        if (mode.current !== 'seek') return;
        const f = fractionAt(e.nativeEvent.locationX, e.nativeEvent.locationY, geo.current.c);
        setDrag(f);
        handlers.current.onSeekPreview(f);
      },
      onPanResponderRelease: (e) => {
        if (mode.current === 'seek') {
          const f = fractionAt(e.nativeEvent.locationX, e.nativeEvent.locationY, geo.current.c);
          handlers.current.onSeek(f);
          handlers.current.onSeekPreview(null);
          setDrag(null);
        } else if (mode.current === 'tap') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          handlers.current.onTapCenter();
        }
        mode.current = null;
      },
      onPanResponderTerminate: () => {
        mode.current = null;
        setDrag(null);
        handlers.current.onSeekPreview(null);
      },
    }),
  );

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={c} fill={mood.disc} />
        <Circle cx={c} cy={c} r={ringR} stroke={base.line} strokeWidth={5} fill="none" />
        <G rotation={-90} origin={`${c}, ${c}`}>
          <Circle
            cx={c}
            cy={c}
            r={ringR}
            stroke={mood.accent}
            strokeWidth={drag != null ? 8 : 6}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - Math.max(0.002, shown))}
          />
        </G>
        {seekable && (
          <Circle
            cx={knob.x}
            cy={knob.y}
            r={drag != null ? 13 : 9}
            fill={mood.accent}
            stroke={base.obsidian}
            strokeWidth={3}
          />
        )}
      </Svg>

      {/* Glow that swells with loudness */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          {
            width: artR * 2,
            height: artR * 2,
            borderRadius: artR,
            left: c - artR,
            top: c - artR,
            backgroundColor: mood.deep,
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          },
        ]}
      />

      {/* Artwork disc */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: c - artR,
          top: c - artR,
          width: artR * 2,
          height: artR * 2,
          borderRadius: artR,
          overflow: 'hidden',
          backgroundColor: mood.art,
          transform: [{ scale: artScale }],
        }}
      >
        {!!artwork && (
          <Image source={artwork} style={[StyleSheet.absoluteFill, CROP]} contentFit="cover" transition={200} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: mood.art, opacity: 0.45 }]} />
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
          <Svg width={artR * 2} height={artR * 2}>
            {Array.from({ length: ORBIT_LINES }).map((_, k) => (
              <Ellipse
                key={k}
                cx={artR + artR * 0.08}
                cy={artR}
                rx={artR * (0.38 + k * 0.045)}
                ry={artR * (0.16 + k * 0.035)}
                stroke={mood.accent}
                strokeOpacity={0.55}
                strokeWidth={1.2}
                fill="none"
                rotation={-38 + k * 11}
                origin={`${artR}, ${artR}`}
              />
            ))}
          </Svg>
        </Animated.View>
        <View
          style={{
            position: 'absolute',
            left: artR - artR * 0.17,
            top: artR - artR * 0.17,
            width: artR * 0.34,
            height: artR * 0.34,
            borderRadius: artR * 0.17,
            backgroundColor: base.obsidian,
          }}
        />
      </Animated.View>

      <View
        style={StyleSheet.absoluteFill}
        {...pan.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position. Drag around the ring to seek. Tap the centre to play or pause."
        accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate') onTapCenter();
          else onSeek(Math.min(1, Math.max(0, progress + (e.nativeEvent.actionName === 'increment' ? 0.05 : -0.05))));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
});
