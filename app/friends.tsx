import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BadgeCheck } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

function isVerifiedFlag(v: any): boolean {
  return v === true || Number(v) === 1;
}

export default function FriendsScreen() {
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();
  const [incoming, setIncoming] = useState<any[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ incoming: any[]; friends: any[] }>('/friends', { fresh: true });
      setIncoming(res.incoming || []);
      setFriends(res.friends || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const respond = useCallback(async (fid: string, action: 'accept' | 'reject' | 'remove') => {
    await apiRequest('/friends/respond', { method: 'POST', body: { friendship_id: fid, action } });
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14 }}>
      <Text style={[styles.sec, { color: palette.text }]}>Permintaan Pertemanan ({incoming.length})</Text>
      {incoming.length === 0 ? (
        <Text style={{ color: palette.muted, marginBottom: 18 }}>Belum ada permintaan pertemanan masuk.</Text>
      ) : (
        incoming.map((r) => (
          <View key={r.friendship_id} style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Pressable onPress={() => router.push(`/user/${r.username}`)} style={styles.userTap}>
              <Avatar uri={r.avatar_url} name={r.display_name} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.nameLine}>
                  <StyledName
                    name={r.display_name}
                    nameColor={r.name_color}
                    nameGradient={r.name_gradient}
                    nameFont={r.name_font}
                    nameEffect={r.name_effect}
                    fallbackColor={palette.text}
                    fontSize={14}
                    fontWeight="700"
                  />
                  {isVerifiedFlag(r.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
                </View>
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
      {friends.map((fr) => (
        <View key={fr.friendship_id} style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Pressable onPress={() => router.push(`/user/${fr.username}`)} style={styles.userTap}>
            <Avatar uri={fr.avatar_url} name={fr.display_name} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.nameLine}>
                <StyledName
                  name={fr.display_name}
                  nameColor={fr.name_color}
                  nameGradient={fr.name_gradient}
                  nameFont={fr.name_font}
                  nameEffect={fr.name_effect}
                  fallbackColor={palette.text}
                  fontSize={14}
                  fontWeight="700"
                />
                {isVerifiedFlag(fr.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
              </View>
              <Text style={{ color: palette.muted, fontSize: 12 }}>@{fr.username}</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={async () => {
              const res = await apiRequest<{ conversation_id: string }>('/messages/start', { method: 'POST', body: { user_id: fr.user_id } });
              router.push(`/chat/${res.conversation_id}`);
            }}
            style={[styles.btn, { backgroundColor: palette.elevated }]}
          >
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Chat</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sec: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
  userTap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  btn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill },
});
