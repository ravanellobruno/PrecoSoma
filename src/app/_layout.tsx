import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { DATABASE_NAME, migrate } from '@/db';
import { MOTION_MS } from '@/components/motion';
import { colors } from '@/theme';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrate}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.background },
          // SDK 58 makes iOS 26 headers transparent; these screens put fixed content above their lists.
          headerTransparent: false,
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text },
          headerBackButtonDisplayMode: 'minimal',
          // A quick fade: Android's default push animation takes 450 ms (the fade, 150 ms), and its
          // length cannot be set there; on iOS it can.
          animation: 'fade',
          animationDuration: MOTION_MS,
        }}>
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
        <Stack.Screen name="purchase/[id]" options={{ title: 'Compra' }} />
        <Stack.Screen name="scan" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
      </Stack>
    </SQLiteProvider>
  );
}
