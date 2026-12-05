import { Platform } from 'react-native';
import * as BackgroundFetch from 'expo-background-fetch';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { getApiBaseUrl, getStoredToken } from '@/api/client';
import { REALTIME_CHANNEL_ID } from '@/services/pushNotifications';

export const BG_NOTIF_TASK = 'NUVORA_BG_NOTIF_SYNC';
const KEY_LAST_NOTIF = 'nuvora_last_notif_id';
const KEY_LAST_MSG = 'nuvora_last_msg_id';

export interface SyncNotifResult {
  unread: number;
  unreadMessages: number;
  fired: boolean;
}

/**
 * Shared real-time sync routine called both in foreground (3s interval) AND in Android/iOS BackgroundFetch.
 * Persists notified IDs in SecureStore so alerts & incoming messages trigger native OS notifications immediately
 * even when the app was closed or minimized!
 */
export async function syncNotificationsAndNotify(): Promise<SyncNotifResult | null> {
  const token = await getStoredToken();
  if (!token) return null;

  try {
    const res = await fetch(`${getApiBaseUrl()}/notifications/latest`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      unread?: number;
      notifications?: Array<{ id: string; message: string; link_url?: string; is_read?: number | boolean }>;
      unread_messages?: number;
      latest_message?: { id: string; preview: string; link_url?: string } | null;
    };
    if (!data?.ok) return null;

    let fired = false;
    const prevNotifId = await SecureStore.getItemAsync(KEY_LAST_NOTIF).catch(() => null);
    const prevMsgId = await SecureStore.getItemAsync(KEY_LAST_MSG).catch(() => null);

    // Check latest unread notification
    const newest = data.notifications?.find((n) => !n.is_read) || data.notifications?.[0];
    if (newest && newest.id) {
      if (newest.id !== prevNotifId && !newest.is_read) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'NUVORA',
            body: newest.message || 'Anda memiliki pemberitahuan baru.',
            sound: 'default',
            data: { link_url: newest.link_url || '/notifications' },
            ...(Platform.OS === 'android' ? { channelId: REALTIME_CHANNEL_ID } : {}),
          } as any,
          trigger: null,
        });
        fired = true;
      }
      if (newest.id !== prevNotifId) {
        await SecureStore.setItemAsync(KEY_LAST_NOTIF, String(newest.id)).catch(() => {});
      }
    }

    // Check latest unread incoming DM
    if (data.latest_message && data.latest_message.id) {
      const lm = data.latest_message;
      if (lm.id !== prevMsgId) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Pesan Baru — NUVORA',
            body: lm.preview || 'Anda menerima pesan baru.',
            sound: 'default',
            data: { link_url: lm.link_url || '/(tabs)/messages' },
            ...(Platform.OS === 'android' ? { channelId: REALTIME_CHANNEL_ID } : {}),
          } as any,
          trigger: null,
        });
        fired = true;
        await SecureStore.setItemAsync(KEY_LAST_MSG, String(lm.id)).catch(() => {});
      }
    }

    return {
      unread: Number(data.unread || 0),
      unreadMessages: Number(data.unread_messages || 0),
      fired,
    };
  } catch {
    return null;
  }
}

// Register top-level headless OS background task (runs even when app is minimized/closed)
if (!TaskManager.isTaskDefined(BG_NOTIF_TASK)) {
  TaskManager.defineTask(BG_NOTIF_TASK, async () => {
    try {
      const result = await syncNotificationsAndNotify();
      if (result && result.fired) {
        return BackgroundFetch.BackgroundFetchResult.NewData;
      }
      return BackgroundFetch.BackgroundFetchResult.NoData;
    } catch {
      return BackgroundFetch.BackgroundFetchResult.Failed;
    }
  });
}

export async function registerBackgroundNotificationTask(): Promise<void> {
  try {
    const status = await BackgroundFetch.getStatusAsync();
    if (status === BackgroundFetch.BackgroundFetchStatus.Restricted || status === BackgroundFetch.BackgroundFetchStatus.Denied) {
      return;
    }
    const isReg = await TaskManager.isTaskRegisteredAsync(BG_NOTIF_TASK);
    if (!isReg) {
      await BackgroundFetch.registerTaskAsync(BG_NOTIF_TASK, {
        minimumInterval: 60, // Minimum OS allowed background interval
        stopOnTerminate: false,
        startOnBoot: true,
      });
    }
  } catch {
    // Gracefully ignore on simulators / restricted environments
  }
}
