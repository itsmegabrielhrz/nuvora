import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { SwipeTabView } from '@/components/SwipeTabView';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { ConversationItem } from '@/types/models';

export default function MessagesScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [items, setItems] = useState<ConversationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ conversations: ConversationItem[] }>('/messages');
      setItems(res.conversations || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SwipeTabView currentIndex={3}>
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 14 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.violet} />}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={palette.violet} style={{ marginTop: 32 }} />
          ) : (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 36 }}>
              No conversations yet. Find friends in Explore to start chatting.
            </Text>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/chat/${item.id}`)}
            style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Avatar uri={item.peer?.avatar_url} name={item.display_title} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 15 }}>{item.display_title}</Text>
              <Text style={{ color: palette.muted, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
                {item.last_body || 'Tap to start messaging'}
              </Text>
            </View>
            {item.unread_count > 0 && (
              <View style={[styles.badge, { backgroundColor: palette.violet }]}>
                <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{item.unread_count}</Text>
              </View>
            )}
          </Pressable>
        )}
      />
    </View>
    </SwipeTabView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.lg, borderWidth: 1, marginBottom: 10 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
