import * as Haptics from 'expo-haptics';
import { Ellipsis } from '@/ui/icons';
import { memo, ReactNode } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Track } from '@/api';
import { base, font, formatTime, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { Artwork } from './bits';

export type RowAction = { label: string; destructive?: boolean; run: () => void };

export function showActions(title: string, actions: RowAction[]) {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  if (Platform.OS === 'ios') {
    const d = actions.findIndex((a) => a.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...actions.map((a) => a.label), 'Cancel'],
        cancelButtonIndex: actions.length,
        destructiveButtonIndex: d >= 0 ? d : undefined,
        userInterfaceStyle: 'dark',
      },
      (i) => actions[i]?.run(),
    );
  } else {
    Alert.alert(title, undefined, [
      ...actions.map((a) => ({ text: a.label, onPress: a.run, style: a.destructive ? ('destructive' as const) : undefined })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }
}

type Props = {
  track: Track;
  active?: boolean;
  subtitle?: string;
  trailing?: ReactNode;
  onPress: () => void;
  actions?: RowAction[];
  leading?: ReactNode;
};

function TrackRowBase({ track, active, subtitle, trailing, onPress, actions, leading }: Props) {
  const mood = useMood();
  const dur = track.durationSec < 0 ? 'Live' : track.durationSec > 0 ? formatTime(track.durationSec) : '';
  return (
    <Pressable
      onPress={onPress}
      onLongPress={actions ? () => showActions(track.title, actions) : undefined}
      delayLongPress={320}
      style={({ pressed }) => [
        styles.row,
        active && { backgroundColor: mood.soft },
        pressed && !active && { backgroundColor: base.raised },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${track.title}, ${track.channel}${active ? ', now playing' : ''}`}
      accessibilityHint={actions ? 'Long press for more options' : undefined}
    >
      {leading}
      <Artwork uri={track.thumbnail} size={52} />
      <View style={styles.text}>
        <Text style={[styles.title, active && { color: mood.accent }]} numberOfLines={2}>
          {track.title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {subtitle ?? track.channel}
        </Text>
      </View>
      {trailing ?? (!!dur && <Text style={styles.dur}>{dur}</Text>)}
      {actions && (
        <Pressable
          hitSlop={10}
          onPress={() => showActions(track.title, actions)}
          accessibilityLabel={`More options for ${track.title}`}
          style={styles.more}
        >
          <Ellipsis size={18} color={base.faint} />
        </Pressable>
      )}
    </Pressable>
  );
}

export const TrackRow = memo(TrackRowBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  text: { flex: 1, gap: 3 },
  title: { fontFamily: font.uiMedium, fontSize: 15, lineHeight: 20, color: base.moonlight },
  sub: { fontFamily: font.ui, fontSize: 13, color: base.mist },
  dur: { fontFamily: font.mono, fontSize: 12, color: base.faint },
  more: { paddingLeft: 4, paddingVertical: 6 },
});
