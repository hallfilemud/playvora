import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { JetBrainsMono_400Regular, JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AudioEngineProvider } from '@/player/engine';
import { hydrate, isReady, useStore } from '@/store/store';
import { base } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => {});
hydrate();

export default function RootLayout() {
  const ready = useStore(() => isReady());
  const [fontsLoaded] = useFonts({
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });
  const go = ready && fontsLoaded;
  useEffect(() => {
    if (go) SplashScreen.hideAsync().catch(() => {});
  }, [go]);
  if (!go) return null;

  return (
    <SafeAreaProvider>
      <AudioEngineProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: base.obsidian } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="collection/[kind]" />
          <Stack.Screen name="stats" />
          <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
          <Stack.Screen name="visualizer" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        </Stack>
      </AudioEngineProvider>
    </SafeAreaProvider>
  );
}
