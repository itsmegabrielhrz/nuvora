import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { apiRequest } from '@/api/client';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Registers device push token for Android (FCM via Expo) and iOS (APNs via Expo).
 * Lock-screen privacy: backend sends generic alert summaries, never private message bodies.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!Device.isDevice) {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('nuvora-default', {
      name: 'NUVORA Notifications',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#8067EB',
    });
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

  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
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
