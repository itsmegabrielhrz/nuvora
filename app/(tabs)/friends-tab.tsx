import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BadgeCheck, Shield } from 'lucide-react-native';
import { apiRequest, getCachedApiResponse } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { StyledName } from '@/components/StyledName';
import { SwipeTabView } from '@/components/SwipeTabView';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

function isVerifiedFlag(v: any): boolean {
  return v === true || Number(v) === 1;
}

const IncomingRow = React.memo(function IncomingRow({
  item,
  palette,
  onOpenProfile,
  onRespond,
}: {
  item: any;
  palette: ReturnType<typeof useNuvoraTheme>;
  onOpenProfile: (username: string) => void;
  onRespond: (fid: string, action: 'accept' | 'reject') => void;
}) {
  return (
    <View style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Pressable onPress={() => onOpenProfile(item.username)} style={styles.userTap}>
        <Avatar uri={item.avatar_url} name={item.display_name} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.nameLine}>
            <StyledName
              name={item.display_name}
              nameColor={item.name_color}
              nameGradient={item.name_gradient}
              nameFont={item.name_font}
              nameEffect={item.name_effect}
              fallbackColor={palette.text}
              fontSize={14}
              fontWeight="700"
            />
            {isVerifiedFlag(item.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontSize: 12 }} numberOfLines={1}>@{item.username}</Text>
        </View>
      </Pressable>
      <Pressable onPress={() => onRespond(item.friendship_id, 'accept')} style={[styles.btn, { backgroundColor: palette.violet }]}>
        <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Terima</Text>
      </Pressable>
      <Pressable onPress={() => onRespond(item.friendship_id, 'reject')} style={[styles.btn, { backgroundColor: palette.elevated }]}>
        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Tutup</Text>
      </Pressable>
    </View>
  );
});

const FriendRow = React.memo(function FriendRow({
  item,
  palette,
  onOpenProfile,
  onStartChat,
}: {
  item: any;
  palette: ReturnType<typeof useNuvoraTheme>;
  onOpenProfile: (username: string) => void;
  onStartChat: (userId: string) => void;
}) {
  return (
    <View style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Pressable onPress={() => onOpenProfile(item.username)} style={styles.userTap}>
        <Avatar uri={item.avatar_url} name={item.display_name} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.nameLine}>
            <StyledName
              name={item.display_name}
              nameColor={item.name_color}
              nameGradient={item.name_gradient}
              nameFont={item.name_font}
              nameEffect={item.name_effect}
              fallbackColor={palette.text}
              fontSize={14}
              fontWeight="700"
            />
            {isVerifiedFlag(item.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontSize: 12 }} numberOfLines={1}>@{item.username}</Text>
        </View>
      </Pressable>
      <Pressable onPress={() => onStartChat(item.user_id)} style={[styles.btn, { backgroundColor: palette.elevated }]}>
        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Chat</Text>
      </Pressable>
    </View>
  );
});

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
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const openProfile = useCallback(
    (username: string) => {
      router.push(`/user/${username}`);
    },
    [router]
  );

  const respond = useCallback(
    async (fid: string, action: 'accept' | 'reject') => {
      try {
        await apiRequest('/friends/respond', { method: 'POST', body: { friendship_id: fid, action } });
        load();
      } catch (err: any) {
        Alert.alert('Error', err?.message);
      }
    },
    [load]
  );

  const startChat = useCallback(
    async (targetUserId: string) => {
      try {
        const res = await apiRequest<{ conversation_id: string }>('/messages/start', { method: 'POST', body: { user_id: targetUserId } });
        router.push(`/chat/${res.conversation_id}`);
      } catch (err: any) {
        Alert.alert('Chat', err?.message);
      }
    },
    [router]
  );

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
            <IncomingRow key={r.friendship_id} item={r} palette={palette} onOpenProfile={openProfile} onRespond={respond} />
          ))
        )}

        <Text style={[styles.sec, { color: palette.text, marginTop: 12 }]}>Daftar Teman ({friends.length})</Text>
        {friends.length === 0 ? (
          <Text style={{ color: palette.muted }}>Cari teman baru lewat Menu → Explore.</Text>
        ) : (
          friends.map((fr) => (
            <FriendRow key={fr.friendship_id} item={fr} palette={palette} onOpenProfile={openProfile} onStartChat={startChat} />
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
  userTap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill },
});
