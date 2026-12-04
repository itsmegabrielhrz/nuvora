import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, MessageCircle, UserPlus } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function UserProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [data, setData] = useState<any>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!username) return;
    setLoading(true);
    try {
      const res = await apiRequest(`/profile/${encodeURIComponent(username)}`);
      setData(res);
      setPosts(res.posts || []);
    } catch (err: any) {
      Alert.alert('Profile', err?.message || 'Unable to load profile.');
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data?.profile) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  const p = data.profile;
  const accent = p.accent_color || palette.violet;

  const toggleFollow = async () => {
    const res = await apiRequest<{ following: boolean }>('/follow', { method: 'POST', body: { user_id: p.user_id } });
    setData((d: any) => ({ ...d, is_following: res.following }));
  };

  const addFriend = async () => {
    await apiRequest('/friends/request', { method: 'POST', body: { user_id: p.user_id } });
    Alert.alert('Friend Request', 'Request sent!');
  };

  const startChat = async () => {
    const res = await apiRequest<{ conversation_id: string }>('/messages/start', { method: 'POST', body: { user_id: p.user_id } });
    router.push(`/chat/${res.conversation_id}`);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={{ height: 96, backgroundColor: accent }} />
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
              ['Followers', p.followers_count],
              ['Following', p.following_count],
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
              <Pressable onPress={toggleFollow} style={[styles.btn, { flex: 1, backgroundColor: data.is_following ? palette.elevated : palette.violet }]}>
                <Text style={{ color: data.is_following ? palette.text : '#FFF', fontWeight: '700' }}>
                  {data.is_following ? 'Following' : 'Follow'}
                </Text>
              </Pressable>
              {!data.is_friend && (
                <Pressable onPress={addFriend} style={[styles.btn, { backgroundColor: palette.elevated, paddingHorizontal: 14 }]}>
                  <UserPlus size={17} color={palette.text} />
                </Pressable>
              )}
              <Pressable onPress={startChat} style={[styles.btn, { backgroundColor: palette.elevated, paddingHorizontal: 14 }]}>
                <MessageCircle size={17} color={palette.text} />
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {posts.map((post) => (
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
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden', marginBottom: 14 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.18)' },
  btn: { paddingVertical: 10, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
