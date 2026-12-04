import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { apiRequest } from '@/api/client';

export const REALTIME_CHANNEL_ID = 'nuvora-realtime';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Configures high-priority Android Notification Channels & registers Expo Push Token
 * so notifications & messages arrive immediately in real time even when app is closed.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'android') {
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

    await Notifications.setNotificationChannelAsync('nuvora-default', {
      name: 'NUVORA Notifications',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#8067EB',
      sound: 'default',
    }).catch(() => {});
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return null;
  }

  if (!Device.isDevice) {
    return null;
  }

  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      (Constants as any).easConfig?.projectId ||
      undefined;
    const tokenObj = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const pushToken = tokenObj.data;

    await apiRequest('/devices/push-token', {
      method: 'POST',
      body: {
        push_token: pushToken,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        device_name: Device.modelName || Platform.OS,
      },
    });
    return pushToken;
  } catch {
    return null;
  }
}
