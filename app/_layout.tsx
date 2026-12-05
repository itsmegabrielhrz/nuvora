import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { enableFreeze } from 'react-native-screens';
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

// Freeze off-screen tabs & stack screens natively so switching views is instant with zero background JS work
enableFreeze(true);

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
  // Fine-grained selectors: badge/polling updates never re-render the root Stack
  const hydrated = useAppStore((s) => s.hydrated);
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const setUnreadCounts = useAppStore((s) => s.setUnreadCounts);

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

  // Foreground resume sync (pauses cleanly when backgrounded)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev === 'background' && nextState === 'active') {
        const st = useAppStore.getState();
        if (st.user) {
          syncNotificationsAndNotify()
            .then((r) => {
              if (r) setUnreadCounts(r.unread, r.unreadMessages);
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
  }, [router, setUnreadCounts]);

  // Tap on OS Notification Bar -> Navigate directly to the Post / Chat / Profile / Reel
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const linkUrl = resp.notification.request.content.data?.link_url as string | undefined;
      navigateFromLink(router, linkUrl);
    });
    return () => sub.remove();
  }, [router]);

  // Lightweight 12s foreground sync (skips when app is backgrounded & avoids redundant re-renders)
  useEffect(() => {
    if (!userId) return;
    let active = true;

    const runSync = async () => {
      if (AppState.currentState !== 'active') return;
      const r = await syncNotificationsAndNotify();
      if (active && r) {
        setUnreadCounts(r.unread, r.unreadMessages);
      }
    };

    const initial = setTimeout(runSync, 1500);
    const timer = setInterval(runSync, 12000);
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [userId, setUnreadCounts]);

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
        <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} backgroundColor={palette.surface} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: palette.surface },
            headerTitleStyle: { fontWeight: '800', fontSize: 18 },
            headerTintColor: palette.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: palette.bg },
            freezeOnBlur: true,
            animation: 'fade_from_bottom',
            animationDuration: 150,
          }}
        >
          <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)/register" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none' }} />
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
