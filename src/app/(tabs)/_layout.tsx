import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Compass, Library, Orbit } from '@/ui/icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { base, font } from '@/theme/tokens';
import { useMood } from '@/theme/useMood';
import { useFocusMode } from '@/store/store';
import { MiniPlayer } from '@/ui/MiniPlayer';

const TABS: Record<string, { label: string; Icon: typeof Compass }> = {
  index: { label: 'Discover', Icon: Compass },
  library: { label: 'Library', Icon: Library },
  studio: { label: 'Studio', Icon: Orbit },
};

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const mood = useMood();
  const onStudio = state.routes[state.index]?.name === 'studio';
  const focus = useFocusMode();
  if (focus && onStudio) return null;
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {!onStudio && (
        <View style={{ marginBottom: 10 }}>
          <MiniPlayer />
        </View>
      )}
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === i;
          const color = focused ? mood.accent : base.faint;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => !focused && navigateToTab(route.key)}
              style={styles.tab}
            >
              <tab.Icon size={21} color={color} />
              <Text style={[styles.label, { color }]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: base.obsidian } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="studio" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: base.obsidian,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: base.line,
  },
  bar: { flexDirection: 'row', justifyContent: 'space-around' },
  tab: { alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 18 },
  label: { fontFamily: font.uiMedium, fontSize: 11 },
});
