import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, MessageCircle, UserPlus } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function UserProfileScreen() {
  const params = useLocalSearchParams<{ username?: string | string[] }>();
  const uname = Array.isArray(params.username) ? params.username[0] : params.username;
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [data, setData] = useState<any>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!uname) {
      setErrorMsg('Invalid username.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest(`/profile/${encodeURIComponent(uname)}`);
      if (!res.profile) {
        setErrorMsg('Profile not found.');
      } else {
        setData(res);
        setPosts(res.posts || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load profile.');
    } finally {
      setLoading(false);
    }
  }, [uname]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={palette.violet} />
      </View>
    );
  }

  if (errorMsg || !data?.profile) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>
          {errorMsg || 'Profile could not be loaded.'}
        </Text>
        <Pressable onPress={load} style={{ marginTop: 14, backgroundColor: palette.violet, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999 }}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const p = data.profile;
  const accent = p.accent_color || palette.violet;
  const coverUri = resolveMediaUrl(p.cover_url);

  const addFriend = async () => {
    try {
      await apiRequest('/friends/request', { method: 'POST', body: { user_id: p.user_id } });
      Alert.alert('Friend Request', 'Permintaan pertemanan terkirim!');
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const startChat = async () => {
    try {
      const res = await apiRequest<{ conversation_id: string }>('/messages/start', { method: 'POST', body: { user_id: p.user_id } });
      router.push(`/chat/${res.conversation_id}`);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        {coverUri ? (
          <Image source={{ uri: coverUri }} style={{ height: 120, width: '100%' }} resizeMode="cover" />
        ) : (
          <View style={{ height: 104, backgroundColor: accent }} />
        )}
        <View style={{ padding: 16, paddingTop: 0 }}>
          <View style={{ marginTop: -36, marginBottom: 8 }}>
            <Avatar uri={p.avatar_url} name={p.display_name} size={74} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: palette.text, fontSize: 20, fontWeight: '800' }}>{p.display_name}</Text>
            {Boolean(p.is_verified) && <BadgeCheck size={18} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted }}>@{p.username}</Text>
          {p.bio ? <Text style={{ color: palette.text, marginTop: 8 }}>{p.bio}</Text> : null}

          <View style={styles.statsRow}>
            {[
              ['Posts', p.posts_count],
              ['Friends', p.friends_count],
            ].map(([lbl, val]) => (
              <View key={String(lbl)} style={{ alignItems: 'center' }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>{val}</Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>{lbl}</Text>
              </View>
            ))}
          </View>

          {!data.is_own && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              {data.is_friend ? (
                <View style={[styles.btn, { flex: 1, backgroundColor: palette.mintSoft }]}>
                  <Text style={{ color: palette.mint, fontWeight: '700' }}>Friends</Text>
                </View>
              ) : data.friendship?.status === 'pending' ? (
                <View style={[styles.btn, { flex: 1, backgroundColor: palette.elevated }]}>
                  <Text style={{ color: palette.muted, fontWeight: '700' }}>Request Pending</Text>
                </View>
              ) : data.friend_requests_closed ? (
                <View style={[styles.btn, { flex: 1, backgroundColor: palette.elevated }]}>
                  <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 12 }}>Permintaan Pertemanan Ditutup</Text>
                </View>
              ) : (
                <Pressable onPress={addFriend} style={[styles.btn, { flex: 1, backgroundColor: palette.violet, flexDirection: 'row', gap: 6 }]}>
                  <UserPlus size={16} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '700' }}>Add Friend</Text>
                </Pressable>
              )}
              <Pressable onPress={startChat} style={[styles.btn, { backgroundColor: palette.elevated, paddingHorizontal: 16 }]}>
                <MessageCircle size={18} color={palette.text} />
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {posts.length === 0 ? (
        <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 18 }}>No posts yet.</Text>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            palette={palette}
            onReact={async (pid, type) => {
              const res = await apiRequest(`/posts/${pid}/react`, { method: 'POST', body: { type } });
              setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, user_reaction: res.reaction.active, reactions_count: res.reaction.count } : x)));
            }}
            onBookmark={async (pid) => {
              const res = await apiRequest(`/posts/${pid}/bookmark`, { method: 'POST' });
              setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, is_bookmarked: res.bookmarked ? 1 : 0 } : x)));
            }}
            onOpen={(pid) => router.push(`/post/${pid}`)}
          />
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden', marginBottom: 14 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.18)' },
  btn: { paddingVertical: 10, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
