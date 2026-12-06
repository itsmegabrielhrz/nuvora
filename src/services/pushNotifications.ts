import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { apiRequest } from '@/api/client';

export const REALTIME_CHANNEL_ID = 'nuvora-realtime';
export const CALLS_CHANNEL_ID = 'nuvora-calls';

export interface PushDiagnostics {
  permission: string;
  fcmToken: string | null;
  expoToken: string | null;
  registered: boolean;
  lastError: string | null;
}

let lastDiagnostics: PushDiagnostics = {
  permission: 'unknown',
  fcmToken: null,
  expoToken: null,
  registered: false,
  lastError: null,
};

export function getPushDiagnostics(): PushDiagnostics {
  return { ...lastDiagnostics };
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Creates all high-priority Android Notification Channels.
 * Must be callable both during normal startup AND inside headless BackgroundFetch tasks.
 */
export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(REALTIME_CHANNEL_ID, {
    name: 'NUVORA Realtime Alerts & Messages',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 220, 140, 220],
    enableVibrate: true,
    enableLights: true,
    lightColor: '#8067EB',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
  }).catch(() => {});

  await Notifications.setNotificationChannelAsync(CALLS_CHANNEL_ID, {
    name: 'NUVORA Panggilan Masuk',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 450, 250, 450, 250, 450],
    enableVibrate: true,
    enableLights: true,
    lightColor: '#48D9C1',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
  }).catch(() => {});

  await Notifications.setNotificationChannelAsync('nuvora-default', {
    name: 'NUVORA Notifications',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#8067EB',
    sound: 'default',
  }).catch(() => {});
}

/**
 * Dual-token push registration:
 * 1. Native Android FCM / iOS APNs device token via getDevicePushTokenAsync() -> wakes app even when completely closed!
 * 2. Expo Push Token via getExpoPushTokenAsync() when EAS projectId is present.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  await ensureAndroidNotificationChannels();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  lastDiagnostics.permission = finalStatus;
  if (finalStatus !== 'granted') {
    lastDiagnostics.registered = false;
    lastDiagnostics.lastError = 'Izin notifikasi belum diaktifkan di pengaturan HP.';
    return null;
  }

  if (!Device.isDevice) {
    lastDiagnostics.lastError = 'Emulator tidak mendukung push token fisik.';
    return null;
  }

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const deviceName = Device.modelName || Platform.OS;
  let primaryToken: string | null = null;
  let lastErr: string | null = null;

  // 1. Register Native FCM (Android) / APNs (iOS) device token for direct Firebase FCM HTTP v1 delivery
  try {
    const devTokObj = await Notifications.getDevicePushTokenAsync();
    const rawTok = typeof devTokObj?.data === 'string' ? devTokObj.data.trim() : '';
    if (rawTok) {
      lastDiagnostics.fcmToken = rawTok;
      await apiRequest('/devices/push-token', {
        method: 'POST',
        body: {
          push_token: rawTok,
          token_type: platform === 'ios' ? 'apns' : 'fcm',
          platform,
          device_name: deviceName,
        },
      });
      primaryToken = rawTok;
    }
  } catch (err: any) {
    lastErr = err?.message || 'Firebase google-services.json belum terpasang pada build APK ini.';
  }

  // 2. Also register Expo Push Token when EAS projectId is configured
  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      (Constants as any).easConfig?.projectId ||
      undefined;
    if (projectId) {
      const expoObj = await Notifications.getExpoPushTokenAsync({ projectId });
      const expoTok = typeof expoObj?.data === 'string' ? expoObj.data.trim() : '';
      if (expoTok) {
        lastDiagnostics.expoToken = expoTok;
        await apiRequest('/devices/push-token', {
          method: 'POST',
          body: {
            push_token: expoTok,
            token_type: 'expo',
            platform,
            device_name: deviceName,
          },
        });
        if (!primaryToken) primaryToken = expoTok;
      }
    }
  } catch (err: any) {
    if (!primaryToken && !lastErr) {
      lastErr = err?.message || 'Gagal mendaftarkan Expo Push Token.';
    }
  }

  lastDiagnostics.registered = Boolean(primaryToken);
  lastDiagnostics.lastError = primaryToken ? null : lastErr;
  return primaryToken;
}
