import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Shield } from 'lucide-react-native';
import { apiRequest, getCachedApiResponse } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { SwipeTabView } from '@/components/SwipeTabView';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function FriendsTabScreen() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();
  const cached = getCachedApiResponse<{ incoming?: any[]; friends?: any[] }>('/friends');
  const [incoming, setIncoming] = useState<any[]>(() => cached?.incoming || []);
  const [friends, setFriends] = useState<any[]>(() => cached?.friends || []);
  const [loading, setLoading] = useState(!cached);

  const load = useCallback(async () => {
    if (!userId) return;
    if (!getCachedApiResponse('/friends')) setLoading(true);
    try {
      const res = await apiRequest<{ incoming: any[]; friends: any[] }>('/friends', { fresh: true });
      setIncoming(res.incoming || []);
      setFriends(res.friends || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const respond = async (fid: string, action: 'accept' | 'reject' | 'remove') => {
    try {
      await apiRequest('/friends/respond', { method: 'POST', body: { friendship_id: fid, action } });
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <SwipeTabView currentIndex={2}>
      <ScrollView
        style={{ flex: 1, backgroundColor: palette.bg }}
        contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.violet} />}
      >
        <Pressable
          onPress={() => router.push('/privacy')}
          style={[styles.privacyBanner, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Shield size={18} color={palette.mint} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Kontrol Permintaan Pertemanan</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Atur buka/tutup permintaan pertemanan di Privacy Center</Text>
          </View>
          <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 12 }}>Privacy</Text>
        </Pressable>

        <Text style={[styles.sec, { color: palette.text }]}>Permintaan Pertemanan ({incoming.length})</Text>
        {loading && incoming.length === 0 ? (
          <ActivityIndicator color={palette.violet} style={{ marginVertical: 16 }} />
        ) : incoming.length === 0 ? (
          <Text style={{ color: palette.muted, marginBottom: 18 }}>Belum ada permintaan pertemanan masuk.</Text>
        ) : (
          incoming.map((r) => (
            <View key={r.friendship_id} style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Pressable onPress={() => router.push(`/user/${r.username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Avatar uri={r.avatar_url} name={r.display_name} size={40} />
                <View>
                  <Text style={{ color: palette.text, fontWeight: '700' }}>{r.display_name}</Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>@{r.username}</Text>
                </View>
              </Pressable>
              <Pressable onPress={() => respond(r.friendship_id, 'accept')} style={[styles.btn, { backgroundColor: palette.violet }]}>
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Terima</Text>
              </Pressable>
              <Pressable onPress={() => respond(r.friendship_id, 'reject')} style={[styles.btn, { backgroundColor: palette.elevated }]}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Tutup</Text>
              </Pressable>
            </View>
          ))
        )}

        <Text style={[styles.sec, { color: palette.text, marginTop: 12 }]}>Daftar Teman ({friends.length})</Text>
        {friends.length === 0 ? (
          <Text style={{ color: palette.muted }}>Cari teman baru lewat Menu → Explore.</Text>
        ) : (
          friends.map((fr) => (
            <View key={fr.friendship_id} style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Pressable onPress={() => router.push(`/user/${fr.username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Avatar uri={fr.avatar_url} name={fr.display_name} size={40} />
                <View>
                  <Text style={{ color: palette.text, fontWeight: '700' }}>{fr.display_name}</Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>@{fr.username}</Text>
                </View>
              </Pressable>
              <Pressable
                onPress={async () => {
                  try {
                    const res = await apiRequest<{ conversation_id: string }>('/messages/start', { method: 'POST', body: { user_id: fr.user_id } });
                    router.push(`/chat/${res.conversation_id}`);
                  } catch (err: any) {
                    Alert.alert('Chat', err?.message);
                  }
                }}
                style={[styles.btn, { backgroundColor: palette.elevated }]}
              >
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Chat</Text>
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>
    </SwipeTabView>
  );
}

const styles = StyleSheet.create({
  privacyBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 16 },
  sec: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill },
});
