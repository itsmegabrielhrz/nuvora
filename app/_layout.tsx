import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { apiRequest } from '@/api/client';
import { checkAppUpdate } from '@/services/appUpdater';
import { REALTIME_CHANNEL_ID, registerForPushNotificationsAsync } from '@/services/pushNotifications';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

const KEY_LAST_NOTIF = 'nuvora_last_notif_id';
const KEY_LAST_MSG = 'nuvora_last_msg_id';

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
  const lastSeenNotifId = useRef<string | null>(null);
  const lastSeenMsgId = useRef<string | null>(null);
  const pollFnRef = useRef<(() => Promise<void>) | null>(null);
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

  // Ensure leaving the app to background and reopening always lands on Home + immediately checks notifications
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev === 'background' && nextState === 'active') {
        const st = useAppStore.getState();
        if (st.user) {
          pollFnRef.current?.().catch(() => {});
          registerForPushNotificationsAsync().catch(() => {});
          if (!st.pickerActive) {
            router.replace('/(tabs)');
          }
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

  // Fast 3.5s Real-Time Notification Polling + Persisted Last-Seen IDs -> Fires high-priority OS notification banner
  useEffect(() => {
    if (!userId) return;
    let active = true;

    const initAndPoll = async () => {
      try {
        lastSeenNotifId.current = await SecureStore.getItemAsync(KEY_LAST_NOTIF);
        lastSeenMsgId.current = await SecureStore.getItemAsync(KEY_LAST_MSG);
      } catch {
        // ignore secure store read errors
      }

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
                  sound: 'default',
                  data: { link_url: newest.link_url || '/notifications' },
                  ...(Platform.OS === 'android' ? { channelId: REALTIME_CHANNEL_ID } : {}),
                } as any,
                trigger: null,
              });
            }
            if (newest.id !== lastSeenNotifId.current) {
              lastSeenNotifId.current = newest.id;
              SecureStore.setItemAsync(KEY_LAST_NOTIF, String(newest.id)).catch(() => {});
            }
          }

          if (res.latest_message) {
            const lm = res.latest_message;
            if (lastSeenMsgId.current !== null && lm.id !== lastSeenMsgId.current) {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title: 'Pesan Baru — NUVORA',
                  body: lm.preview,
                  sound: 'default',
                  data: { link_url: lm.link_url || '/(tabs)/messages' },
                  ...(Platform.OS === 'android' ? { channelId: REALTIME_CHANNEL_ID } : {}),
                } as any,
                trigger: null,
              });
            }
            if (lm.id !== lastSeenMsgId.current) {
              lastSeenMsgId.current = lm.id;
              SecureStore.setItemAsync(KEY_LAST_MSG, String(lm.id)).catch(() => {});
            }
          }
        } catch {
          // Ignore transient polling error
        }
      };

      pollFnRef.current = poll;
      await poll();
    };

    initAndPoll();
    const timer = setInterval(() => {
      pollFnRef.current?.().catch(() => {});
    }, 3500);
    return () => {
      active = false;
      pollFnRef.current = null;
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
