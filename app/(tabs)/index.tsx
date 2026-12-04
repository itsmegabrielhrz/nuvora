import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Bell, Image as ImageIcon, Plus, Send, X } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem, StoryItem } from '@/types/models';

export default function HomeFeedScreen() {
  const { theme, locale, unreadNotifs } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [tab, setTab] = useState<'for_you' | 'following' | 'friends'>('for_you');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Composer Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'friends' | 'private'>('public');
  const [pickedImage, setPickedImage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Story Viewer Modal
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);

  const loadFeed = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const res = await apiRequest<{ posts: PostItem[]; stories: StoryItem[] }>(`/feed?tab=${tab}&page=1`);
      setPosts(res.posts || []);
      setStories(res.stories || []);
    } catch (err: any) {
      Alert.alert('Feed Error', err?.message || 'Unable to load feed.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab]);

  useEffect(() => {
    loadFeed(true);
  }, [loadFeed]);

  const handleReact = async (postId: string, type: string) => {
    try {
      const res = await apiRequest<{ reaction: { active: any; count: number } }>(`/posts/${postId}/react`, {
        method: 'POST',
        body: { type },
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, user_reaction: res.reaction.active, reactions_count: res.reaction.count }
            : p
        )
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const handleBookmark = async (postId: string) => {
    try {
      const res = await apiRequest<{ bookmarked: boolean }>(`/posts/${postId}/bookmark`, { method: 'POST' });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, is_bookmarked: res.bookmarked ? 1 : 0 } : p)));
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const pickMedia = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]) {
      setPickedImage(res.assets[0].uri);
    }
  };

  const publishPost = async () => {
    if (!content.trim() && !pickedImage) return;
    setSubmitting(true);
    try {
      if (pickedImage) {
        const fd = new FormData();
        fd.append('content', content.trim());
        fd.append('visibility', visibility);
        fd.append('media', {
          uri: pickedImage,
          name: 'upload.jpg',
          type: 'image/jpeg',
        } as any);
        await apiRequest('/posts', { method: 'POST', body: fd, isMultipart: true });
      } else {
        await apiRequest('/posts', { method: 'POST', body: { content: content.trim(), visibility } });
      }
      setContent('');
      setPickedImage(null);
      setComposerOpen(false);
      loadFeed(false);
    } catch (err: any) {
      Alert.alert('Publish Failed', err?.message || 'Could not create post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 90 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadFeed(false);
            }}
            tintColor={palette.violet}
          />
        }
        ListHeaderComponent={
          <View>
            {/* Quick Top Action Bar */}
            <View style={styles.topRow}>
              <View style={styles.tabsRow}>
                {(['for_you', 'following', 'friends'] as const).map((key) => {
                  const active = tab === key;
                  const label = key === 'for_you' ? t(locale, 'forYou') : key === 'following' ? t(locale, 'following') : t(locale, 'friends');
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setTab(key)}
                      style={[
                        styles.pill,
                        { backgroundColor: active ? palette.violetSoft : palette.surface, borderColor: active ? palette.violet : palette.border },
                      ]}
                    >
                      <Text style={{ color: active ? palette.violet : palette.muted, fontWeight: '700', fontSize: 13 }}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                onPress={() => router.push('/notifications')}
                style={[styles.iconBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
                accessibilityLabel="Notifications"
              >
                <Bell size={18} color={unreadNotifs > 0 ? palette.violet : palette.text} />
              </Pressable>
            </View>

            {/* 24-Hour Stories Strip */}
            {stories.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.storiesRow}>
                {stories.map((st) => (
                  <Pressable key={st.id} onPress={() => setActiveStory(st)} style={styles.storyItem}>
                    <View style={[styles.storyRing, { borderColor: st.has_viewed ? palette.border : palette.mint }]}>
                      <Avatar uri={st.avatar_url} name={st.display_name} size={52} />
                    </View>
                    <Text style={[styles.storyName, { color: palette.text }]} numberOfLines={1}>
                      {st.display_name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator size="large" color={palette.violet} style={{ marginTop: 40 }} />
          ) : (
            <View style={[styles.emptyBox, { borderColor: palette.border }]}>
              <Text style={{ color: palette.muted, textAlign: 'center' }}>{t(locale, 'emptyFeed')}</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            palette={palette}
            onReact={handleReact}
            onBookmark={handleBookmark}
            onOpen={(id) => router.push(`/post/${id}`)}
          />
        )}
      />

      {/* Floating Compose Button */}
      <Pressable
        onPress={() => setComposerOpen(true)}
        style={[styles.fab, { backgroundColor: palette.violet }]}
        accessibilityLabel="Create new post"
      >
        <Plus size={24} color="#FFFFFF" />
      </Pressable>

      {/* Post Composer Modal */}
      <Modal visible={composerOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: palette.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>New Post</Text>
              <Pressable onPress={() => setComposerOpen(false)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>

            <TextInput
              value={content}
              onChangeText={setContent}
              multiline
              numberOfLines={4}
              placeholder={t(locale, 'composePlaceholder')}
              placeholderTextColor={palette.muted}
              style={[styles.textarea, { backgroundColor: palette.elevated, color: palette.text }]}
            />

            {pickedImage && (
              <Image source={{ uri: pickedImage }} style={{ width: '100%', height: 160, borderRadius: 12, marginTop: 10 }} />
            )}

            <View style={styles.composerBar}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable onPress={pickMedia} style={[styles.pill, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                  <ImageIcon size={16} color={palette.text} />
                </Pressable>
                <Pressable
                  onPress={() => setVisibility(visibility === 'public' ? 'friends' : visibility === 'friends' ? 'private' : 'public')}
                  style={[styles.pill, { backgroundColor: palette.elevated, borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>{visibility.toUpperCase()}</Text>
                </Pressable>
              </View>

              <Pressable
                onPress={publishPost}
                disabled={submitting}
                style={[styles.publishBtn, { backgroundColor: palette.violet }]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Send size={15} color="#FFF" />
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>{t(locale, 'publish')}</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Story Viewer Modal */}
      <Modal visible={Boolean(activeStory)} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: palette.violet }]}>
            <View style={styles.modalHeader}>
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 16 }}>{activeStory?.display_name}</Text>
              <Pressable onPress={() => setActiveStory(null)}>
                <X size={22} color="#FFF" />
              </Pressable>
            </View>
            {activeStory?.media_url && (
              <Image source={{ uri: activeStory.media_url }} style={{ width: '100%', height: 280, borderRadius: 14, marginBottom: 12 }} />
            )}
            <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '600', textAlign: 'center', paddingVertical: 24 }}>
              {activeStory?.caption || '24-hour story'}
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  tabsRow: { flexDirection: 'row', gap: 6 },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  storiesRow: { marginBottom: 14 },
  storyItem: { width: 72, alignItems: 'center', marginRight: 10 },
  storyRing: { padding: 3, borderRadius: 99, borderWidth: 2.5, marginBottom: 5 },
  storyName: { fontSize: 11, fontWeight: '600' },
  emptyBox: { padding: 32, borderRadius: Radius.lg, borderWidth: 1, borderStyle: 'dashed', marginTop: 12 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  textarea: { borderRadius: Radius.md, padding: 14, minHeight: 110, textAlignVertical: 'top', fontSize: 15 },
  composerBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 },
  publishBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 10, borderRadius: Radius.pill },
});
