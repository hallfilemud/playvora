import { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { base, font, radius } from '@/theme/tokens';

export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.grabber} />
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {children}
      </View>
    </Modal>
  );
}

export function SheetOption({
  label,
  detail,
  selected,
  onPress,
  accent,
  leading,
}: {
  label: string;
  detail?: string;
  selected?: boolean;
  onPress: () => void;
  accent: string;
  leading?: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && { backgroundColor: base.raised }]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      {leading}
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionLabel, selected && { color: accent }]}>{label}</Text>
        {!!detail && <Text style={styles.optionDetail}>{detail}</Text>}
      </View>
      {selected && <View style={[styles.dot, { backgroundColor: accent }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(5,5,10,0.6)' },
  sheet: {
    backgroundColor: base.carbon,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: base.line,
    marginBottom: 14,
  },
  title: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 22,
    color: base.moonlight,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: radius.md,
  },
  optionLabel: { fontFamily: font.uiMedium, fontSize: 16, color: base.moonlight },
  optionDetail: { fontFamily: font.ui, fontSize: 13, color: base.mist, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
