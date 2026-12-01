import * as Haptics from 'expo-haptics';
import { GripVertical } from '@/ui/icons';
import { useState } from 'react';
import { useLatest } from '@/lib/useLatest';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { Track } from '@/api';
import { base, font, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { TrackRow } from './TrackRow';

const ROW_H = 74;

type Props = {
  queue: Track[];
  index: number;
  onJump: (i: number) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (i: number) => void;
  onPlayNext: (i: number) => void;
  onDragChange?: (dragging: boolean) => void;
};

/**
 * Smart queue: the current track, then everything up next. Hold the grip and
 * drag to reorder; long-press a row to play it next or remove it.
 */
export function QueueList({ queue, index, onJump, onMove, onRemove, onPlayNext, onDragChange }: Props) {
  const mood = useMood();
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const first = index + 1;
  const last = queue.length - 1;

  const target = drag ? Math.max(first, Math.min(last, drag.from + Math.round(drag.dy / ROW_H))) : -1;

  const offsetFor = (j: number) => {
    if (!drag || j === drag.from) return 0;
    if (drag.from < target && j > drag.from && j <= target) return -ROW_H;
    if (drag.from > target && j >= target && j < drag.from) return ROW_H;
    return 0;
  };

  const current = queue[index];
  const upcoming = queue.slice(first);

  return (
    <View>
      {current && (
        <View style={{ height: ROW_H, justifyContent: 'center' }}>
          <TrackRow track={current} active subtitle={current.channel} onPress={() => {}} />
        </View>
      )}
      {upcoming.length === 0 ? (
        <Text style={styles.empty}>
          Nothing queued. Long-press any track to add it, or let related tracks play on.
        </Text>
      ) : (
        <View style={{ height: upcoming.length * ROW_H }}>
          {upcoming.map((t, k) => {
            const j = first + k;
            const isDragged = drag?.from === j;
            return (
              <View
                key={`${t.id}-${j}`}
                style={[
                  styles.slot,
                  {
                    top: k * ROW_H,
                    transform: [{ translateY: isDragged ? drag!.dy : offsetFor(j) }],
                    zIndex: isDragged ? 10 : 0,
                  },
                  isDragged && [styles.lifted, { borderColor: mood.accent }],
                ]}
              >
                <TrackRow
                  track={t}
                  onPress={() => onJump(j)}
                  actions={[
                    { label: 'Play now', run: () => onJump(j) },
                    ...(j > first ? [{ label: 'Play next', run: () => onPlayNext(j) }] : []),
                    { label: 'Remove from queue', destructive: true, run: () => onRemove(j) },
                  ]}
                  trailing={
                    <Grip
                      onStart={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                        setDrag({ from: j, dy: 0 });
                        onDragChange?.(true);
                      }}
                      onMove={(dy) => setDrag((d) => (d ? { ...d, dy } : d))}
                      onEnd={(dy) => {
                        const to = Math.max(first, Math.min(last, j + Math.round(dy / ROW_H)));
                        setDrag(null);
                        onDragChange?.(false);
                        if (to !== j) {
                          Haptics.selectionAsync().catch(() => {});
                          onMove(j, to);
                        }
                      }}
                      label={`Reorder ${t.title}`}
                    />
                  }
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Grip({
  onStart,
  onMove,
  onEnd,
  label,
}: {
  onStart: () => void;
  onMove: (dy: number) => void;
  onEnd: (dy: number) => void;
  label: string;
}) {
  const h = useLatest({ onStart, onMove, onEnd });
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => h.current.onStart(),
      onPanResponderMove: (_, g) => h.current.onMove(g.dy),
      onPanResponderRelease: (_, g) => h.current.onEnd(g.dy),
      onPanResponderTerminate: (_, g) => h.current.onEnd(g.dy),
    }),
  );
  return (
    <View {...pan.panHandlers} style={styles.grip} accessibilityLabel={label} accessibilityHint="Drag up or down">
      <GripVertical size={18} color={base.faint} />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: 0, right: 0, height: ROW_H, justifyContent: 'center' },
  lifted: {
    backgroundColor: base.raised,
    borderRadius: radius.md,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  grip: { width: 36, height: 48, alignItems: 'center', justifyContent: 'center' },
  empty: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, color: base.mist, paddingHorizontal: 12, paddingVertical: 14 },
});
