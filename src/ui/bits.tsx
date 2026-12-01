import { Image } from 'expo-image';
import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { base, font, radius } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';

/** Small uppercase panel label, as in the concept ("YOUR COLLECTION") */
export function Label({ children, style, right }: { children: ReactNode; style?: StyleProp<ViewStyle>; right?: ReactNode }) {
  const mood = useMood();
  return (
    <View style={[styles.labelRow, style]}>
      <Text style={[styles.label, { color: mood.accent }]} accessibilityRole="header">
        {children}
      </Text>
      {right}
    </View>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  const mood = useMood();
  return (
    <Text style={[styles.wordmark, { fontSize: size, color: mood.accent }]} accessibilityRole="header">
      playvora.
    </Text>
  );
}

export function Artwork({ uri, size, round, style }: { uri?: string; size: number; round?: boolean; style?: StyleProp<ViewStyle> }) {
  const mood = useMood();
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: round ? size / 2 : radius.sm - 2, overflow: 'hidden', backgroundColor: mood.art },
        style,
      ]}
    >
      {/* YouTube's 4:3 thumbnails carry letterbox bars; zoom past them */}
      {!!uri && <Image source={uri} style={[StyleSheet.absoluteFill, CROP]} contentFit="cover" transition={120} />}
    </View>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  active,
  disabled,
  caption,
  size = 44,
}: {
  icon: ReactNode;
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  caption?: string;
  size?: number;
}) {
  const mood = useMood();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      style={({ pressed }) => [styles.iconBtnWrap, (pressed || disabled) && { opacity: disabled ? 0.35 : 0.6 }]}
    >
      <View
        style={[
          styles.iconBtn,
          { width: size, height: size, borderRadius: radius.md },
          active && { backgroundColor: mood.soft },
        ]}
      >
        {icon}
      </View>
      {!!caption && <Text style={[styles.caption, active && { color: mood.accent }]}>{caption}</Text>}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  style,
  textStyle,
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost';
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  disabled?: boolean;
}) {
  const mood = useMood();
  const primary = kind === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        primary ? { backgroundColor: mood.accent } : { backgroundColor: base.raised },
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      {icon}
      <Text style={[styles.buttonText, { color: primary ? base.obsidian : base.moonlight }, textStyle]}>{label}</Text>
    </Pressable>
  );
}

export const CROP = { transform: [{ scale: 1.34 }] };

const styles = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: font.uiMedium, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  wordmark: { fontFamily: font.heading, letterSpacing: -0.5 },
  iconBtnWrap: { alignItems: 'center', gap: 4 },
  iconBtn: { alignItems: 'center', justifyContent: 'center' },
  caption: { fontFamily: font.uiMedium, fontSize: 11, color: base.mist },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: radius.md,
    paddingHorizontal: 18,
  },
  buttonText: { fontFamily: font.uiSemi, fontSize: 15 },
});
