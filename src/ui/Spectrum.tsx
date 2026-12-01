import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { BANDS, levels } from '@/player/levels';
import { base, font } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';

/** Throttled subscription to the live spectrum (~24 fps). */
export function useBands() {
  const [, tick] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const unsub = levels.subscribe(() => {
      if (raf) return;
      raf = requestAnimationFrame((t) => {
        raf = 0;
        if (t - last < 40) return;
        last = t;
        tick((x) => x + 1);
      });
    });
    return () => {
      unsub();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return { bands: levels.bands, level: levels.level, live: levels.live };
}

/** "Sound profile": a live 16-band spectrum of what's playing. */
export function Spectrum({ height = 88, playing }: { height?: number; playing: boolean }) {
  const mood = useMood();
  const { bands, live } = useBands();
  const [width, setWidth] = useState(0);
  const gap = 6;
  const barW = (width - gap * (BANDS - 1)) / BANDS;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && <Svg width={width} height={height}>
        {Array.from({ length: BANDS }).map((_, i) => {
          const v = live && playing ? bands[i] : 0.06 + ((i * 7) % 5) * 0.02;
          const h = Math.max(6, v * height);
          return (
            <Rect
              key={i}
              x={i * (barW + gap)}
              y={height - h}
              width={barW}
              height={h}
              rx={Math.min(5, barW / 2)}
              fill={mood.deep}
              opacity={live && playing ? 0.55 + v * 0.45 : 0.35}
            />
          );
        })}
      </Svg>}
      <Text style={{ fontFamily: font.ui, fontSize: 13, color: base.mist, marginTop: 10 }}>
        {live && playing ? 'Live, from the audio you’re hearing' : playing ? 'Waiting for audio' : 'Paused'}
      </Text>
    </View>
  );
}
