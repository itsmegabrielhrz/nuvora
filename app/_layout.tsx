import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { registerForPushNotificationsAsync } from '@/services/pushNotifications';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

export default function RootLayout() {
  const { hydrated, user, theme, bootstrap } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!hydrated) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && inAuthGroup) {
      router.replace('/(tabs)');
    }
    if (user) {
      registerForPushNotificationsAsync().catch(() => {});
    }
  }, [hydrated, user, segments, router]);

  if (!hydrated) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={palette.violet} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.surface },
          headerTintColor: palette.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.bg },
        }}
      >
        <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/register" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="post/[id]" options={{ title: 'Post' }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Conversation' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="identity-studio" options={{ title: 'Identity Studio' }} />
        <Stack.Screen name="moodspace" options={{ title: 'MoodSpace' }} />
        <Stack.Screen name="memory-lane" options={{ title: 'Memory Lane' }} />
        <Stack.Screen name="creator-space" options={{ title: 'Creator Space' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
