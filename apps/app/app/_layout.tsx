import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { StatusBar } from 'expo-status-bar';
import { interrupt } from '../src/session';
import { readTheme, useTheme } from '../src/theme';

export default function Root() {
  const { colors, mode } = useTheme();
  useEffect(() => {
    void readTheme().catch(() => undefined);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background') void interrupt().catch(() => undefined);
    });
    return () => listener.remove();
  }, []);
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><BottomSheetModalProvider>
    <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade' }} />
  </BottomSheetModalProvider></SafeAreaProvider></GestureHandlerRootView>;
}
