import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Check, Hash, Search, UserCheck, UserPlus } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function ExploreScreen() {
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [q, setQ] = useState('');
  const qRef = useRef('');
  qRef.current = q;
  const hasLoadedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [hashtags, setHashtags] = useState<Array<{ tag: string; usage_count: number }>>([]);
  const [people, setPeople] = useState<any[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);

  const loadExplore = useCallback(async (query = '', silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest(`/explore?q=${encodeURIComponent(query)}`, { fresh: true });
      setHashtags(res.hashtags || []);
      setPeople(res.people || []);
      setPosts(res.posts || []);
    } catch (err: any) {
      if (!silent) Alert.alert('Explore Error', err?.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const silent = hasLoadedRef.current;
      hasLoadedRef.current = true;
      loadExplore(qRef.current, silent);
    }, [loadExplore])
  );

  const sendFriendReq = async (userId: string) => {
    try {
      const res = await apiRequest<{ status?: string }>('/friends/request', { method: 'POST', body: { user_id: userId } });
      const st = res.status;
      setPeople((prev) =>
        prev.map((item) => {
          if (item.user_id !== userId) return item;
          if (st === 'already_friends') {
            return { ...item, friendship_status: 'accepted', is_friend: 1, friendship_direction: null };
          }
          if (st === 'sent' || st === 'pending') {
            return { ...item, friendship_status: 'pending', friendship_direction: 'outgoing' };
          }
          return item;
        })
      );
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Tidak bisa mengirim permintaan pertemanan.');
    }
  };

  const acceptFriendReq = async (userId: string, friendshipId: string) => {
    try {
      await apiRequest('/friends/respond', { method: 'POST', body: { friendship_id: friendshipId, action: 'accept' } });
      setPeople((prev) =>
        prev.map((item) =>
          item.user_id === userId
            ? { ...item, friendship_status: 'accepted', is_friend: 1, friendship_direction: null }
            : item
        )
      );
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Tidak bisa menerima permintaan pertemanan.');
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      <View style={[styles.searchBar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Search size={18} color={palette.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => loadExplore(q)}
          returnKeyType="search"
          placeholder="Search creators, #hashtags, topics..."
          placeholderTextColor={palette.muted}
          style={[styles.searchInput, { color: palette.text }]}
        />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={palette.violet} style={{ marginTop: 32 }} />
      ) : (
        <>
          {hashtags.length > 0 && (
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Trending Hashtags</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {hashtags.map((h) => (
                  <Pressable
                    key={h.tag}
                    onPress={() => {
                      setQ('#' + h.tag);
                      loadExplore('#' + h.tag);
                    }}
                    style={[styles.tagChip, { backgroundColor: palette.violetSoft }]}
                  >
                    <Hash size={13} color={palette.violet} />
                    <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 13 }}>{h.tag}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {people.length > 0 && (
            <View style={{ marginTop: 18 }}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Circle Discovery</Text>
              {people.slice(0, 6).map((p) => (
                <View key={p.user_id} style={[styles.personRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <Pressable onPress={() => router.push(`/user/${p.username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <Avatar uri={p.avatar_url} name={p.display_name} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: palette.text, fontWeight: '700' }}>{p.display_name}</Text>
                      <Text style={{ color: palette.muted, fontSize: 12 }}>@{p.username}</Text>
                    </View>
                  </Pressable>
                  {p.friendship_status === 'accepted' || Boolean(p.is_friend) ? (
                    <Pressable
                      onPress={() => router.push(`/user/${p.username}`)}
                      style={[styles.followBtn, { backgroundColor: palette.elevated, borderWidth: 1, borderColor: palette.border }]}
                    >
                      <UserCheck size={13} color={palette.mint} />
                      <Text style={{ color: palette.mint, fontWeight: '700', fontSize: 12 }}>Berteman</Text>
                    </Pressable>
                  ) : p.friendship_status === 'pending' && p.friendship_direction === 'incoming' && p.friendship_id ? (
                    <Pressable
                      onPress={() => acceptFriendReq(p.user_id, p.friendship_id)}
                      style={[styles.followBtn, { backgroundColor: palette.mintSoft }]}
                    >
                      <Check size={13} color={palette.mint} />
                      <Text style={{ color: palette.mint, fontWeight: '700', fontSize: 12 }}>Konfirmasi</Text>
                    </Pressable>
                  ) : p.friendship_status === 'pending' ? (
                    <View style={[styles.followBtn, { backgroundColor: palette.elevated }]}>
                      <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 12 }}>Diminta</Text>
                    </View>
                  ) : Boolean(p.friend_requests_closed) ? (
                    <View style={[styles.followBtn, { backgroundColor: palette.elevated }]}>
                      <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 12 }}>Tertutup</Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => sendFriendReq(p.user_id)}
                      style={[styles.followBtn, { backgroundColor: palette.violet }]}
                    >
                      <UserPlus size={13} color="#FFF" />
                      <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Add Friend</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          )}

          <Text style={[styles.sectionTitle, { color: palette.text, marginTop: 18 }]}>Trending Posts</Text>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              palette={palette}
              onReact={async (id, type) => {
                const res = await apiRequest(`/posts/${id}/react`, { method: 'POST', body: { type } });
                setPosts((prev) => prev.map((x) => (x.id === id ? { ...x, user_reaction: res.reaction.active, reactions_count: res.reaction.count } : x)));
              }}
              onBookmark={async (id) => {
                const res = await apiRequest(`/posts/${id}/bookmark`, { method: 'POST' });
                setPosts((prev) => prev.map((x) => (x.id === id ? { ...x, is_bookmarked: res.bookmarked ? 1 : 0 } : x)));
              }}
              onOpen={(id) => router.push(`/post/${id}`)}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: Radius.pill, borderWidth: 1, height: 46 },
  searchInput: { flex: 1, fontSize: 15 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  tagChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, marginRight: 8 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
  followBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 13, paddingVertical: 7, borderRadius: Radius.pill },
});
