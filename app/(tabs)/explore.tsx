import React, { useCallback, useEffect, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { Hash, Search } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { SwipeTabView } from '@/components/SwipeTabView';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function ExploreScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [hashtags, setHashtags] = useState<Array<{ tag: string; usage_count: number }>>([]);
  const [people, setPeople] = useState<any[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);

  const loadExplore = useCallback(async (query = '') => {
    setLoading(true);
    try {
      const res = await apiRequest(`/explore?q=${encodeURIComponent(query)}`);
      setHashtags(res.hashtags || []);
      setPeople(res.people || []);
      setPosts(res.posts || []);
    } catch (err: any) {
      Alert.alert('Explore Error', err?.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExplore('');
  }, [loadExplore]);

  const toggleFollow = async (userId: string) => {
    try {
      const res = await apiRequest<{ following: boolean }>('/follow', { method: 'POST', body: { user_id: userId } });
      setPeople((prev) => prev.map((p) => (p.user_id === userId ? { ...p, is_following: res.following ? 1 : 0 } : p)));
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <SwipeTabView currentIndex={4}>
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
                      <Text style={{ color: palette.muted, fontSize: 12 }}>@{p.username} · {p.followers_count} followers</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => toggleFollow(p.user_id)}
                    style={[styles.followBtn, { backgroundColor: p.is_following ? palette.elevated : palette.violet }]}
                  >
                    <Text style={{ color: p.is_following ? palette.text : '#FFF', fontWeight: '700', fontSize: 12 }}>
                      {p.is_following ? 'Following' : 'Follow'}
                    </Text>
                  </Pressable>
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
    </SwipeTabView>
  );
}

const styles = StyleSheet.create({
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: Radius.pill, borderWidth: 1, height: 46 },
  searchInput: { flex: 1, fontSize: 15 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  tagChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, marginRight: 8 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
  followBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: Radius.pill },
});
