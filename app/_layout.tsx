import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ShimejiOverlay } from '@/components/ShimejiOverlay';
import { checkAppUpdate } from '@/services/appUpdater';
import { registerBackgroundNotificationTask, syncNotificationsAndNotify } from '@/services/backgroundNotifications';
import { registerForPushNotificationsAsync } from '@/services/pushNotifications';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

function navigateFromLink(router: ReturnType<typeof useRouter>, linkUrl?: string | null) {
  if (!linkUrl) {
    router.push('/notifications');
    return;
  }
  const postMatch = linkUrl.match(/^\/post\/([a-f0-9-]{36})/i);
  if (postMatch) {
    router.push(`/post/${postMatch[1]}`);
    return;
  }
  const msgMatch = linkUrl.match(/^\/messages\/([a-f0-9-]{36})/i);
  if (msgMatch) {
    router.push(`/chat/${msgMatch[1]}`);
    return;
  }
  const userMatch = linkUrl.match(/^\/u\/([a-zA-Z0-9_]+)/);
  if (userMatch) {
    router.push(`/user/${userMatch[1]}`);
    return;
  }
  if (linkUrl.startsWith('/reels')) {
    router.push('/(tabs)/reels');
    return;
  }
  if (linkUrl.startsWith('/friends')) {
    router.push('/friends');
    return;
  }
  if (linkUrl.startsWith('/subscription')) {
    router.push('/subscription');
    return;
  }
  router.push('/notifications');
}

export default function RootLayout() {
  const { hydrated, user, theme, bootstrap, setUnreadNotifs, setUnreadMessages } = useAppStore();
  const userId = user?.id ?? null;
  const palette = useNuvoraTheme(theme);
  const segments = useSegments();
  const router = useRouter();
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    bootstrap();
    checkAppUpdate(false).catch(() => {});
  }, [bootstrap]);

  useEffect(() => {
    if (!hydrated) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!userId && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (userId && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [hydrated, userId, segments, router]);

  useEffect(() => {
    if (userId) {
      registerForPushNotificationsAsync().catch(() => {});
      registerBackgroundNotificationTask().catch(() => {});
    }
  }, [userId]);

  // Ensure leaving the app to background and reopening lands on Home + triggers immediate notification sync
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev === 'background' && nextState === 'active') {
        const st = useAppStore.getState();
        if (st.user) {
          syncNotificationsAndNotify()
            .then((r) => {
              if (r) {
                setUnreadNotifs(r.unread);
                setUnreadMessages(r.unreadMessages);
              }
            })
            .catch(() => {});
          registerForPushNotificationsAsync().catch(() => {});
          if (!st.pickerActive) {
            router.replace('/(tabs)');
          }
        }
      }
    });
    return () => sub.remove();
  }, [router, setUnreadNotifs, setUnreadMessages]);

  // Tap on OS Notification Bar -> Navigate directly to the Post / Chat / Profile / Reel
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const linkUrl = resp.notification.request.content.data?.link_url as string | undefined;
      navigateFromLink(router, linkUrl);
    });
    return () => sub.remove();
  }, [router]);

  // Fast 3s Foreground Real-Time Sync (paired with Android/iOS BackgroundFetch + Server Expo Push)
  useEffect(() => {
    if (!userId) return;
    let active = true;

    const runSync = async () => {
      const r = await syncNotificationsAndNotify();
      if (active && r) {
        setUnreadNotifs(r.unread);
        setUnreadMessages(r.unreadMessages);
      }
    };

    runSync();
    const timer = setInterval(runSync, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [userId, setUnreadNotifs, setUnreadMessages]);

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
      <View style={{ flex: 1, backgroundColor: palette.bg }}>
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
          <Stack.Screen name="user/[username]" options={{ title: 'Profile' }} />
          <Stack.Screen name="group/[slug]" options={{ title: 'Grup NUVORA' }} />
          <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
          <Stack.Screen name="friends" options={{ title: 'Friends & Requests' }} />
          <Stack.Screen name="identity-studio" options={{ title: 'Identity Studio' }} />
          <Stack.Screen name="moodspace" options={{ title: 'MoodSpace' }} />
          <Stack.Screen name="memory-lane" options={{ title: 'Memory Lane' }} />
          <Stack.Screen name="creator-space" options={{ title: 'Creator Space' }} />
          <Stack.Screen name="subscription" options={{ title: 'NUVORA Plus' }} />
          <Stack.Screen name="privacy" options={{ title: 'Privacy Center' }} />
          <Stack.Screen name="time-capsule" options={{ title: 'Time Capsule' }} />
          <Stack.Screen name="live" options={{ title: 'NUVORA Live Studio' }} />
          <Stack.Screen name="live/[id]" options={{ title: 'Live Stream', headerShown: false }} />
          <Stack.Screen name="admin" options={{ title: 'Admin Panel' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        </Stack>
        <ShimejiOverlay />
      </View>
    </SafeAreaProvider>
  );
}
