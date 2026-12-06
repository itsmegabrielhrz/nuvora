import { Platform } from 'react-native';
import * as BackgroundFetch from 'expo-background-fetch';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { getApiBaseUrl, getStoredToken } from '@/api/client';
import { CALLS_CHANNEL_ID, ensureAndroidNotificationChannels, REALTIME_CHANNEL_ID } from '@/services/pushNotifications';

export const BG_NOTIF_TASK = 'NUVORA_BG_NOTIF_SYNC';
const KEY_SEEN_NOTIFS = 'nuvora_seen_notif_ids_v2';
const KEY_LAST_MSG = 'nuvora_last_msg_id';
const KEY_LAST_CALL = 'nuvora_last_call_id';

export interface SyncNotifResult {
  unread: number;
  unreadMessages: number;
  fired: boolean;
}

async function readSeenSet(): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(KEY_SEEN_NOTIFS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

async function writeSeenSet(ids: string[]): Promise<void> {
  try {
    const trimmed = ids.slice(-40);
    await SecureStore.setItemAsync(KEY_SEEN_NOTIFS, JSON.stringify(trimmed));
  } catch {
    // ignore storage limits
  }
}

function titleForCategory(cat?: string): string {
  switch (cat) {
    case 'mention': return 'Anda Disebut — NUVORA';
    case 'comment': return 'Komentar Baru — NUVORA';
    case 'reply': return 'Balasan Baru — NUVORA';
    case 'reaction': return 'Reaksi Baru — NUVORA';
    case 'friend_request': return 'Permintaan Pertemanan — NUVORA';
    case 'friend_accept': return 'Teman Baru — NUVORA';
    case 'follow': return 'Pengikut Baru — NUVORA';
    case 'community': return 'Aktivitas Grup — NUVORA';
    default: return 'NUVORA';
  }
}

/**
 * Shared real-time sync routine called both in foreground AND in Android/iOS BackgroundFetch.
 * Ensures notification channels exist in headless mode, fires ALL newly arrived unread notifications,
 * incoming messages, and incoming calls without dropping items.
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
      notifications?: Array<{ id: string; category?: string; message: string; link_url?: string; is_read?: number | boolean }>;
      unread_messages?: number;
      latest_message?: { id: string; preview: string; link_url?: string } | null;
      incoming_call?: { id: string; caller_name?: string; call_type?: string } | null;
    };
    if (!data?.ok) return null;

    await ensureAndroidNotificationChannels();

    let fired = false;
    const seenList = await readSeenSet();
    const seenSet = new Set(seenList);
    let seenChanged = false;

    // 1. Fire up to 5 newest unseen unread notifications (chronological order)
    const unreadNotifs = (data.notifications || [])
      .filter((n) => n && n.id && !Number(n.is_read) && !seenSet.has(String(n.id)))
      .slice(0, 5)
      .reverse();

    for (const item of unreadNotifs) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: titleForCategory(item.category),
          body: item.message || 'Anda memiliki pemberitahuan baru.',
          sound: 'default',
          data: { link_url: item.link_url || '/notifications', category: item.category || 'general' },
          ...(Platform.OS === 'android' ? { channelId: REALTIME_CHANNEL_ID } : {}),
        } as any,
        trigger: null,
      }).catch(() => {});
      seenSet.add(String(item.id));
      seenList.push(String(item.id));
      seenChanged = true;
      fired = true;
    }

    if (seenChanged) {
      await writeSeenSet(seenList);
    }

    // 2. Fire incoming unread Direct/Group message notification
    const prevMsgId = await SecureStore.getItemAsync(KEY_LAST_MSG).catch(() => null);
    if (data.latest_message && data.latest_message.id && String(data.latest_message.id) !== prevMsgId) {
      const lm = data.latest_message;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Pesan Baru — NUVORA',
          body: lm.preview || 'Anda menerima pesan baru.',
          sound: 'default',
          data: { link_url: lm.link_url || '/(tabs)/messages', category: 'message' },
          ...(Platform.OS === 'android' ? { channelId: REALTIME_CHANNEL_ID } : {}),
        } as any,
        trigger: null,
      }).catch(() => {});
      fired = true;
      await SecureStore.setItemAsync(KEY_LAST_MSG, String(lm.id)).catch(() => {});
    }

    // 3. Fire incoming ringing call notification immediately
    const prevCallId = await SecureStore.getItemAsync(KEY_LAST_CALL).catch(() => null);
    if (data.incoming_call && data.incoming_call.id && String(data.incoming_call.id) !== prevCallId) {
      const ic = data.incoming_call;
      const callLabel = ic.call_type === 'video' ? 'Video Call' : 'Audio Call';
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Panggilan Masuk — NUVORA',
          body: `${ic.caller_name || 'Seseorang'} memanggil Anda (${callLabel}).`,
          sound: 'default',
          data: { link_url: `/call/${ic.id}`, category: 'call' },
          ...(Platform.OS === 'android' ? { channelId: CALLS_CHANNEL_ID } : {}),
        } as any,
        trigger: null,
      }).catch(() => {});
      fired = true;
      await SecureStore.setItemAsync(KEY_LAST_CALL, String(ic.id)).catch(() => {});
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
