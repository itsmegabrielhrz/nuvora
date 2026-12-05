import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { apiRequest, getCachedApiResponse } from '@/api/client';
import { notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { NotificationItem } from '@/types/models';

export default function AlertsTabScreen() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const refreshMe = useAppStore((s) => s.refreshMe);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();
  const cached = getCachedApiResponse<{ notifications?: NotificationItem[] }>('/notifications');
  const [items, setItems] = useState<NotificationItem[]>(() => cached?.notifications || []);
  const [loading, setLoading] = useState(!cached);

  const load = useCallback(async () => {
    if (!userId) return;
    if (!getCachedApiResponse('/notifications')) setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/notifications', { fresh: true });
      setItems(res.notifications || []);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const openNotification = (n: NotificationItem) => {
    const link = n.link_url || '';
    const postMatch = link.match(/^\/post\/([a-f0-9-]{36})/i);
    if (postMatch) {
      router.push(`/post/${postMatch[1]}`);
      return;
    }
    const msgMatch = link.match(/^\/messages\/([a-f0-9-]{36})/i);
    if (msgMatch) {
      router.push(`/chat/${msgMatch[1]}`);
      return;
    }
    const userMatch = link.match(/^\/u\/([a-zA-Z0-9_]+)/);
    if (userMatch) {
      router.push(`/user/${userMatch[1]}`);
      return;
    }
    if (link.startsWith('/reels')) {
      router.push('/(tabs)/reels');
      return;
    }
    if (link.startsWith('/friends')) {
      router.push('/friends');
      return;
    }
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    await refreshMe();
    load();
  };

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <FlatList<NotificationItem>
        data={items}
        keyExtractor={(n: NotificationItem) => n.id}
        contentContainerStyle={{ padding: 14 }}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        onScrollBeginDrag={notifyScrollActive}
        onMomentumScrollBegin={notifyScrollActive}
        onScrollEndDrag={() => notifyScrollIdle(200)}
        onMomentumScrollEnd={() => notifyScrollIdle(180)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.violet} />}
        ListHeaderComponent={
          <Pressable onPress={markAllRead} style={[styles.markBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.violet, fontWeight: '700' }}>Mark all notifications as read</Text>
          </Pressable>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={palette.violet} />
          ) : (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 28 }}>You are all caught up.</Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => openNotification(item)}
            style={[
              styles.card,
              {
                backgroundColor: item.is_read ? palette.surface : palette.violetSoft,
                borderColor: palette.border,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontWeight: item.is_read ? '500' : '700' }}>{item.message}</Text>
              <Text style={{ color: palette.muted, fontSize: 11, marginTop: 4 }}>{item.category.toUpperCase()}</Text>
            </View>
            <ChevronRight size={17} color={palette.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  markBtn: { padding: 12, borderRadius: Radius.md, borderWidth: 1, alignItems: 'center', marginBottom: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
});
