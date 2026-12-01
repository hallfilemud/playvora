import { useRef, useState } from 'react';
import { useLatest } from '@/lib/useLatest';
import { LayoutChangeEvent, PanResponder, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { WAVE_BUCKETS } from '@/store/store';
import { base } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';

type Props = {
  buckets?: number[]; // -1 = not heard yet
  progress: number;
  height?: number;
  seekable: boolean;
  onSeekPreview: (f: number | null) => void;
  onSeek: (f: number) => void;
};

/**
 * Waveform timeline. Bar heights are the real loudness Playvora measured while
 * you listened; stretches you haven't heard yet show as quiet dots and fill in
 * the first time you play through them.
 */
export function Waveform({ buckets, progress, height = 52, seekable, onSeekPreview, onSeek }: Props) {
  const mood = useMood();
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const widthRef = useRef(1);
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  const h = useLatest({ onSeek, onSeekPreview, seekable });

  // PanResponder only calls these handlers on touch events, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => h.current.seekable,
      onMoveShouldSetPanResponder: () => h.current.seekable,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const f = clamp01(e.nativeEvent.locationX / widthRef.current);
        setDrag(f);
        h.current.onSeekPreview(f);
      },
      onPanResponderMove: (e) => {
        const f = clamp01(e.nativeEvent.locationX / widthRef.current);
        setDrag(f);
        h.current.onSeekPreview(f);
      },
      onPanResponderRelease: (e) => {
        h.current.onSeek(clamp01(e.nativeEvent.locationX / widthRef.current));
        h.current.onSeekPreview(null);
        setDrag(null);
      },
      onPanResponderTerminate: () => {
        setDrag(null);
        h.current.onSeekPreview(null);
      },
    }),
  );

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
    setWidth(e.nativeEvent.layout.width);
  };

  const shown = drag ?? progress;
  const n = WAVE_BUCKETS;
  const slot = width / n;
  const barW = Math.max(2, slot * 0.5);
  const playedUpTo = shown * n;

  return (
    <View
      onLayout={onLayout}
      style={{ height, justifyContent: 'center' }}
      {...pan.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Waveform timeline"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          {Array.from({ length: n }).map((_, i) => {
            const v = buckets?.[i] ?? -1;
            const known = v >= 0;
            const bh = known ? Math.max(4, Math.min(1, v * 1.15) * height) : 3;
            const played = i < playedUpTo;
            return (
              <Rect
                key={i}
                x={i * slot + (slot - barW) / 2}
                y={(height - bh) / 2}
                width={barW}
                height={bh}
                rx={barW / 2}
                fill={played ? mood.accent : known ? 'rgba(247,245,255,0.22)' : base.faint}
                opacity={known ? 1 : 0.5}
              />
            );
          })}
        </Svg>
      )}
    </View>
  );
}
