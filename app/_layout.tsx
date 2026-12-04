import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { apiRequest } from '@/api/client';
import { checkAppUpdate } from '@/services/appUpdater';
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
  router.push('/notifications');
}

export default function RootLayout() {
  const { hydrated, user, theme, bootstrap, setUnreadNotifs, setUnreadMessages } = useAppStore();
  const userId = user?.id ?? null;
  const palette = useNuvoraTheme(theme);
  const segments = useSegments();
  const router = useRouter();
  const lastSeenNotifId = useRef<string | null>(null);
  const lastSeenMsgId = useRef<string | null>(null);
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
    }
  }, [userId]);

  // Ensure leaving the app to background and reopening always lands on Home
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev === 'background' && nextState === 'active') {
        const st = useAppStore.getState();
        if (st.user && !st.pickerActive) {
          router.replace('/(tabs)');
        }
      }
    });
    return () => sub.remove();
  }, [router]);

  // Tap on OS Notification Bar -> Navigate directly to the Post / Chat / Profile / Reel
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const linkUrl = resp.notification.request.content.data?.link_url as string | undefined;
      navigateFromLink(router, linkUrl);
    });
    return () => sub.remove();
  }, [router]);

  // Realtime Notification Polling -> Fires native Android/iOS notification bar banner
  useEffect(() => {
    if (!userId) return;
    let active = true;

    const poll = async () => {
      try {
        const res = await apiRequest<{
          unread: number;
          notifications: any[];
          unread_messages?: number;
          latest_message?: { id: string; preview: string; link_url: string } | null;
        }>('/notifications/latest');
        if (!active) return;
        setUnreadNotifs(res.unread || 0);
        setUnreadMessages(res.unread_messages || 0);
        const newest = res.notifications?.[0];
        if (newest) {
          if (lastSeenNotifId.current !== null && newest.id !== lastSeenNotifId.current && !newest.is_read) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: 'NUVORA',
                body: newest.message,
                data: { link_url: newest.link_url || '/notifications' },
              },
              trigger: null,
            });
          }
          lastSeenNotifId.current = newest.id;
        }
        // Separate real-time push banner for incoming DMs (kept out of Alerts tab, updates Message badge)
        if (res.latest_message) {
          const lm = res.latest_message;
          if (lastSeenMsgId.current !== null && lm.id !== lastSeenMsgId.current) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: 'Pesan Baru — NUVORA',
                body: lm.preview,
                data: { link_url: lm.link_url || '/(tabs)/messages' },
              },
              trigger: null,
            });
          }
          lastSeenMsgId.current = lm.id;
        }
      } catch {
        // Ignore transient polling error
      }
    };

    poll();
    const timer = setInterval(poll, 8000);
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
    </SafeAreaProvider>
  );
}
