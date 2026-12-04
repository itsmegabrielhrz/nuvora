import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { NotificationItem } from '@/types/models';

export default function NotificationsScreen() {
  const { theme, refreshMe } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/notifications');
      setItems(res.notifications || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    await refreshMe();
    load();
  };

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: 14 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.violet} />}
        ListHeaderComponent={
          <Pressable onPress={markAllRead} style={[styles.markBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.violet, fontWeight: '700' }}>Mark all notifications as read</Text>
          </Pressable>
        }
        ListEmptyComponent={
          loading ? <ActivityIndicator color={palette.violet} /> : <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 28 }}>You are all caught up.</Text>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.card,
              {
                backgroundColor: item.is_read ? palette.surface : palette.violetSoft,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={{ color: palette.text, fontWeight: item.is_read ? '500' : '700' }}>{item.message}</Text>
            <Text style={{ color: palette.muted, fontSize: 12, marginTop: 4 }}>{item.category.toUpperCase()}</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  markBtn: { padding: 12, borderRadius: Radius.md, borderWidth: 1, alignItems: 'center', marginBottom: 12 },
  card: { padding: 14, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
});
