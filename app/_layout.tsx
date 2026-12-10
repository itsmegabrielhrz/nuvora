import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, InteractionManager, View } from 'react-native';
import { enableFreeze } from 'react-native-screens';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { hydrateApiDiskCache } from '@/api/client';
import { GlobalCallHost } from '@/components/GlobalCallHost';
import { GlobalGroupMusicHost } from '@/components/GlobalGroupMusicHost';
import { ShimejiOverlay } from '@/components/ShimejiOverlay';
import { isListScrolling } from '@/lib/perfBus';
import { checkAppUpdate } from '@/services/appUpdater';
import { registerBackgroundNotificationTask, syncNotificationsAndNotify } from '@/services/backgroundNotifications';
import { registerForPushNotificationsAsync } from '@/services/pushNotifications';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

// Freeze off-screen tabs & stack screens natively so switching views is instant with zero background JS work
enableFreeze(true);

const HANDLED_NOTIF_STORAGE_KEY = 'nuvora_handled_notif_resps_v1';
const handledNotifKeysMem = new Set<string>();

async function claimNotificationResponseOnce(resp: Notifications.NotificationResponse | null | undefined): Promise<boolean> {
  if (!resp) return false;
  if (resp.actionIdentifier && resp.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
    return false;
  }
  const id = String(resp.notification?.request?.identifier || '').trim();
  const title = String(resp.notification?.request?.content?.title || '');
  const body = String(resp.notification?.request?.content?.body || '');
  const key = id || `${title}:${body}:${resp.notification?.date ?? ''}`;
  if (!key || handledNotifKeysMem.has(key)) {
    return false;
  }
  handledNotifKeysMem.add(key);
  try {
    const raw = await SecureStore.getItemAsync(HANDLED_NOTIF_STORAGE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list) && list.includes(key)) {
      return false;
    }
    const next = [...(Array.isArray(list) ? list : []), key].slice(-25);
    await SecureStore.setItemAsync(HANDLED_NOTIF_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // fallback to memory deduplication
  }
  try {
    const clearFn = (Notifications as any).clearLastNotificationResponseAsync;
    if (typeof clearFn === 'function') {
      clearFn().catch(() => {});
    }
  } catch {
    // optional in older expo-notifications builds
  }
  return true;
}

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
  if (linkUrl === '/messages/curhat' || linkUrl.startsWith('/messages/curhat?') || linkUrl === '/curhat' || linkUrl.startsWith('/curhat?')) {
    router.push('/curhat' as any);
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
  if (linkUrl.startsWith('/subscription') || linkUrl.startsWith('/monetize')) {
    router.push('/subscription');
    return;
  }
  const pageMatch = linkUrl.match(/^\/p\/([a-zA-Z0-9\-_]+)/);
  if (pageMatch) {
    router.push(`/page/${pageMatch[1]}` as any);
    return;
  }
  if (linkUrl.startsWith('/pages')) {
    router.push('/pages' as any);
    return;
  }
  const groupMatch = linkUrl.match(/^\/c\/([a-zA-Z0-9\-_]+)/);
  if (groupMatch) {
    router.push(`/group/${groupMatch[1]}` as any);
    return;
  }
  if (linkUrl.startsWith('/groups')) {
    router.push('/(tabs)/communities');
    return;
  }
  const hashtagMatch = linkUrl.match(/^\/hashtag\/([a-zA-Z0-9_]+)/i);
  if (hashtagMatch) {
    router.push({ pathname: '/daily-trend' as any, params: { tag: hashtagMatch[1] } });
    return;
  }
  if (linkUrl.startsWith('/daily-trend')) {
    router.push('/daily-trend' as any);
    return;
  }
  const callMatch = linkUrl.match(/^\/call\/([a-f0-9-]{36})/i);
  if (callMatch) {
    router.push(`/call/${callMatch[1]}` as any);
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
  const routerRef = useRef(router);
  routerRef.current = router;
  const appStateRef = useRef(AppState.currentState);
  const lastPushRegAtRef = useRef<number>(0);

  useEffect(() => {
    // Hydrate disk SWR cache in parallel with session bootstrap so first paint renders cached Feed in <50ms
    hydrateApiDiskCache().catch(() => {});
    bootstrap();
    // Defer non-critical update check after initial screen animations settle (zero cold-start jank)
    let updateTimer: ReturnType<typeof setTimeout> | null = null;
    const task = InteractionManager.runAfterInteractions(() => {
      updateTimer = setTimeout(() => {
        checkAppUpdate(false).catch(() => {});
      }, 2800);
    });
    return () => {
      task.cancel();
      if (updateTimer) clearTimeout(updateTimer);
    };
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
    if (!userId) return;
    // Defer push & background task registration until after first screen transition completes
    const task = InteractionManager.runAfterInteractions(() => {
      lastPushRegAtRef.current = Date.now();
      registerForPushNotificationsAsync().catch(() => {});
      registerBackgroundNotificationTask().catch(() => {});
    });
    return () => task.cancel();
  }, [userId]);

  // Foreground resume sync (pauses cleanly when backgrounded; NEVER navigates away from last screen)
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
          // Throttle FCM re-registration on resume to max once per 30 min (zero resume latency!)
          if (Date.now() - lastPushRegAtRef.current > 30 * 60 * 1000) {
            lastPushRegAtRef.current = Date.now();
            registerForPushNotificationsAsync().catch(() => {});
          }
        }
      }
    });
    return () => sub.remove();
  }, [setUnreadCounts]);

  // Tap on OS Notification Bar — strictly deduplicated per notification identifier so reopening app from
  // Home/Launcher NEVER replays an old notification tap or jumps to /notifications.
  useEffect(() => {
    const subTap = Notifications.addNotificationResponseReceivedListener((resp) => {
      claimNotificationResponseOnce(resp).then((shouldNavigate) => {
        if (!shouldNavigate || !useAppStore.getState().user) return;
        const linkUrl = resp.notification.request.content.data?.link_url as string | undefined;
        navigateFromLink(routerRef.current, linkUrl);
      });
    });
    const subRecv = Notifications.addNotificationReceivedListener(() => {
      if (useAppStore.getState().user) {
        syncNotificationsAndNotify()
          .then((r) => {
            if (r) setUnreadCounts(r.unread, r.unreadMessages);
          })
          .catch(() => {});
      }
    });
    // Check cold-start notification tap ONCE per process; ignore if already handled or stale
    Notifications.getLastNotificationResponseAsync()
      .then(async (resp) => {
        const linkUrl = resp?.notification?.request?.content?.data?.link_url as string | undefined;
        if (!resp || !linkUrl) return;
        const shouldNavigate = await claimNotificationResponseOnce(resp);
        if (!shouldNavigate) return;
        setTimeout(() => {
          if (useAppStore.getState().user) {
            navigateFromLink(routerRef.current, linkUrl);
          }
        }, 450);
      })
      .catch(() => {});
    return () => {
      subTap.remove();
      subRecv.remove();
    };
  }, [setUnreadCounts]);

  // Lightweight 20s foreground sync (skips when backgrounded or while actively scrolling)
  useEffect(() => {
    if (!userId) return;
    let active = true;

    const runSync = async () => {
      if (AppState.currentState !== 'active' || isListScrolling()) return;
      const r = await syncNotificationsAndNotify();
      if (active && r) {
        setUnreadCounts(r.unread, r.unreadMessages);
      }
    };

    const initial = setTimeout(runSync, 3500);
    const timer = setInterval(runSync, 30000);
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
          <Stack.Screen name="curhat" options={{ title: 'Teman Cerita' }} />
          <Stack.Screen name="user/[username]" options={{ title: 'Profile' }} />
          <Stack.Screen name="group/[slug]" options={{ title: 'Grup NUVORA' }} />
          <Stack.Screen name="pages" options={{ title: 'Halaman Kreator & Bisnis' }} />
          <Stack.Screen name="page/[slug]" options={{ title: 'Halaman NUVORA' }} />
          <Stack.Screen name="call/[id]" options={{ title: 'Panggilan NUVORA', headerShown: false }} />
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
          <Stack.Screen name="settings" options={{ title: 'Pengaturan' }} />
          <Stack.Screen name="account-settings" options={{ title: 'Pengaturan Akun' }} />
          <Stack.Screen name="missions" options={{ title: 'Misi Free Trial' }} />
          <Stack.Screen name="daily-trend" options={{ title: 'Daily Trend' }} />
        </Stack>
        <GlobalCallHost />
        <GlobalGroupMusicHost />
        <ShimejiOverlay />
      </View>
    </SafeAreaProvider>
  );
}
