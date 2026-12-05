import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { ConversationItem } from '@/types/models';

export default function MessagesScreen() {
  const { theme, refreshMe } = useAppStore();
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

  const deleteSingleChat = (conv: ConversationItem) => {
    Alert.alert('Hapus Chat', `Hapus percakapan dengan ${conv.display_title}?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/messages/${conv.id}/delete-chat`, { method: 'POST' });
            setItems((prev) => prev.filter((c) => c.id !== conv.id));
            refreshMe().catch(() => {});
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Gagal menghapus chat.');
          }
        },
      },
    ]);
  };

  const deleteAllChats = () => {
    if (items.length === 0) return;
    Alert.alert('Hapus Semua Chat', 'Hapus SEMUA percakapan dari daftar pesan Anda? Tindakan ini tidak dapat dibatalkan.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus Semua',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest('/messages/delete-all', { method: 'POST' });
            setItems([]);
            refreshMe().catch(() => {});
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Gagal menghapus semua chat.');
          }
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      {items.length > 0 && (
        <View style={[styles.topActionBar, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
          <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '600' }}>{items.length} percakapan</Text>
          <Pressable onPress={deleteAllChats} style={[styles.clearAllBtn, { backgroundColor: palette.dangerSoft }]}>
            <Trash2 size={14} color={palette.danger} />
            <Text style={{ color: palette.danger, fontWeight: '700', fontSize: 12 }}>Hapus Semua Chat</Text>
          </Pressable>
        </View>
      )}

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
              Belum ada percakapan. Cari teman di Explore untuk mulai mengobrol.
            </Text>
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Pressable
              onPress={() => router.push(`/chat/${item.id}`)}
              onLongPress={() => deleteSingleChat(item)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}
            >
              <Avatar uri={item.peer?.avatar_url} name={item.display_title} size={44} />
              <View style={{ flex: 1 }}>
                <StyledName
                  name={item.display_title}
                  nameColor={(item.peer as any)?.name_color}
                  nameGradient={(item.peer as any)?.name_gradient}
                  nameFont={(item.peer as any)?.name_font}
                  nameEffect={(item.peer as any)?.name_effect}
                  fallbackColor={palette.text}
                  fontSize={15}
                  fontWeight="700"
                />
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
            <Pressable
              onPress={() => deleteSingleChat(item)}
              style={{ padding: 8 }}
              accessibilityLabel="Hapus chat"
            >
              <Trash2 size={17} color={palette.danger} />
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topActionBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1 },
  clearAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.pill },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: Radius.lg, borderWidth: 1, marginBottom: 10 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
