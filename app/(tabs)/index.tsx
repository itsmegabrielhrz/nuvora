import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ResizeMode, Video } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { Image as ImageIcon, Plus, Send, Sparkles, Trash2, X } from 'lucide-react-native';
import { apiRequest, getCachedApiResponse, resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { FeedSkeleton } from '@/components/FeedSkeleton';
import { MentionPicker } from '@/components/MentionPicker';
import { PostCard } from '@/components/PostCard';
import { REACTION_LIST, ReactionBadge, ReactionKey } from '@/components/ReactionBadge';
import { SwipeTabView } from '@/components/SwipeTabView';
import { t } from '@/i18n';
import { notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Elevation, Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem, StoryItem } from '@/types/models';

interface SelectedMedia {
  uri: string;
  type: 'image' | 'video';
}

export default function HomeFeedScreen() {
  const user = useAppStore((s) => s.user);
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const homeRefreshTick = useAppStore((s) => s.homeRefreshTick);
  const openStoryTick = useAppStore((s) => s.openStoryTick);
  const refreshMe = useAppStore((s) => s.refreshMe);
  const setPickerActive = useAppStore((s) => s.setPickerActive);
  const userId = user?.id ?? null;
  const palette = useNuvoraTheme(theme);
  const router = useRouter();
  const listRef = useRef<FlatList<PostItem>>(null);
  const lastRefreshTickRef = useRef(homeRefreshTick);
  const lastStoryTickRef = useRef(openStoryTick);

  const [tab, setTab] = useState<'for_you' | 'friends'>('for_you');
  const initialCache = getCachedApiResponse<{ posts?: PostItem[]; stories?: StoryItem[]; daily_prompt?: any }>('/feed?tab=for_you&page=1');
  const [posts, setPosts] = useState<PostItem[]>(() => initialCache?.posts || []);
  const [stories, setStories] = useState<StoryItem[]>(() => initialCache?.stories || []);
  const [dailyPrompt, setDailyPrompt] = useState<{ tag: string; prompt: string; date: string } | null>(() => initialCache?.daily_prompt || null);
  const [loading, setLoading] = useState(!initialCache?.posts?.length);
  const [refreshing, setRefreshing] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Facebook-style Post Composer Modal + Optional Poll
  const [composerOpen, setComposerOpen] = useState(false);
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'friends' | 'private'>('public');
  const [mediaItems, setMediaItems] = useState<SelectedMedia[]>([]);
  const [showPoll, setShowPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [uploadPct, setUploadPct] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Create Story / Status Modal
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyMedia, setStoryMedia] = useState<SelectedMedia | null>(null);
  const [storyBg, setStoryBg] = useState('#8067EB');
  const [storySaving, setStorySaving] = useState(false);

  // Grouped Story Viewer (1 ring per author; swipe/tap to slide through multiple stories)
  const storyGroups = useMemo(() => {
    const map = new Map<string, { author_id: string; display_name: string; avatar_url: string | null; all_viewed: boolean; items: StoryItem[] }>();
    for (const st of stories) {
      let g = map.get(st.author_id);
      if (!g) {
        g = { author_id: st.author_id, display_name: st.display_name, avatar_url: st.avatar_url, all_viewed: true, items: [] };
        map.set(st.author_id, g);
      }
      if (!st.has_viewed) g.all_viewed = false;
      g.items.push(st);
    }
    return Array.from(map.values()).map((g) => ({ ...g, items: [...g.items].reverse() }));
  }, [stories]);

  const [viewerPos, setViewerPos] = useState<{ gIdx: number; sIdx: number } | null>(null);
  const storyTouchX = useRef(0);
  const activeGroup = viewerPos ? storyGroups[viewerPos.gIdx] || null : null;
  const activeStory = activeGroup && viewerPos ? activeGroup.items[viewerPos.sIdx] || null : null;
  const [storyReplyText, setStoryReplyText] = useState('');
  const [sendingStoryReply, setSendingStoryReply] = useState(false);

  const stepStory = useCallback((dir: 1 | -1) => {
    setViewerPos((pos) => {
      if (!pos) return null;
      const grp = storyGroups[pos.gIdx];
      if (!grp) return null;
      if (dir === 1) {
        if (pos.sIdx + 1 < grp.items.length) return { gIdx: pos.gIdx, sIdx: pos.sIdx + 1 };
        if (pos.gIdx + 1 < storyGroups.length) return { gIdx: pos.gIdx + 1, sIdx: 0 };
        return null;
      }
      if (pos.sIdx > 0) return { gIdx: pos.gIdx, sIdx: pos.sIdx - 1 };
      if (pos.gIdx > 0) {
        const prevGrp = storyGroups[pos.gIdx - 1];
        return { gIdx: pos.gIdx - 1, sIdx: Math.max(0, (prevGrp?.items.length || 1) - 1) };
      }
      return pos;
    });
  }, [storyGroups]);

  const loadFeed = useCallback(
    async (showLoader = false) => {
      if (!userId) return; // Prevents "Authentication required" popup while redirecting to login
      const path = `/feed?tab=${tab}&page=1`;
      const cached = getCachedApiResponse<{ posts?: PostItem[]; stories?: StoryItem[]; daily_prompt?: any }>(path);
      if (cached?.posts?.length) {
        setPosts(cached.posts);
        if (cached.stories) setStories(cached.stories);
        if (cached.daily_prompt) setDailyPrompt(cached.daily_prompt);
        setLoading(false);
      } else if (showLoader) {
        setLoading(true);
      }
      try {
        setFeedError(null);
        const res = await apiRequest<{ posts: PostItem[]; stories: StoryItem[]; daily_prompt?: any }>(path, { fresh: true });
        setPosts(res.posts || []);
        setStories(res.stories || []);
        if (res.daily_prompt) setDailyPrompt(res.daily_prompt);
      } catch (err: any) {
        if (err?.status !== 401) {
          setFeedError(err?.message || 'Gagal menyegarkan feed. Menampilkan data tersimpan.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tab, userId]
  );

  useEffect(() => {
    if (userId) {
      loadFeed(true);
    }
  }, [loadFeed, userId]);

  // Auto-refresh & scroll to top ONLY when user explicitly taps Home tab
  useEffect(() => {
    if (homeRefreshTick > lastRefreshTickRef.current && userId) {
      lastRefreshTickRef.current = homeRefreshTick;
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
      setRefreshing(true);
      loadFeed(false);
      refreshMe().catch(() => {});
    }
  }, [homeRefreshTick, userId, loadFeed, refreshMe]);

  // Auto-open Story Composer ONLY when triggered from Profile "+ Tambahkan ke cerita"
  useEffect(() => {
    if (openStoryTick > lastStoryTickRef.current) {
      lastStoryTickRef.current = openStoryTick;
      setStoryComposerOpen(true);
    }
  }, [openStoryTick]);

  const reactToStory = async (storyId: string, reaction: string) => {
    try {
      await apiRequest(`/stories/${storyId}/react`, { method: 'POST', body: { reaction } });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Gagal mengirim reaksi.');
    }
  };

  const replyToStory = async () => {
    if (!activeStory || !storyReplyText.trim()) return;
    setSendingStoryReply(true);
    try {
      await apiRequest(`/stories/${activeStory.id}/reply`, {
        method: 'POST',
        body: { message: storyReplyText.trim() },
      });
      setStoryReplyText('');
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak bisa membalas cerita ini.');
    } finally {
      setSendingStoryReply(false);
    }
  };

  const handleReact = useCallback(async (postId: string, type: string) => {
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
  }, []);

  const handleBookmark = useCallback(async (postId: string) => {
    try {
      const res = await apiRequest<{ bookmarked: boolean }>(`/posts/${postId}/bookmark`, { method: 'POST' });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, is_bookmarked: res.bookmarked ? 1 : 0 } : p)));
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  }, []);

  const handleRepost = useCallback(async (postId: string) => {
    Alert.alert('Share Post', 'Share / repost this to your feed?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Share',
        onPress: async () => {
          try {
            await apiRequest('/posts', { method: 'POST', body: { repost_of_id: postId, content: '', visibility: 'public' } });
            loadFeed(false);
          } catch (err: any) {
            Alert.alert('Share Failed', err?.message);
          }
        },
      },
    ]);
  }, [loadFeed]);

  const handleOpenPost = useCallback((id: string) => router.push(`/post/${id}`), [router]);
  const handleOpenProfile = useCallback((uname: string) => router.push(`/user/${uname}`), [router]);

  const renderPostItem = useCallback(
    ({ item }: { item: PostItem }) => (
      <PostCard
        post={item}
        palette={palette}
        onReact={handleReact}
        onBookmark={handleBookmark}
        onRepost={handleRepost}
        onOpen={handleOpenPost}
        onOpenProfile={handleOpenProfile}
      />
    ),
    [palette, handleReact, handleBookmark, handleRepost, handleOpenPost, handleOpenProfile]
  );

  const pickMedia = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        selectionLimit: 4,
        quality: 0.85,
      });
      if (!res.canceled && res.assets.length > 0) {
        const picked: SelectedMedia[] = res.assets.map((a) => ({
          uri: a.uri,
          type: a.type === 'video' ? 'video' : 'image',
        }));
        setMediaItems((prev) => [...prev, ...picked].slice(0, 4));
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const publishPost = async () => {
    if (!content.trim() && mediaItems.length === 0) return;
    setSubmitting(true);
    setUploadPct(0);
    try {
      const pollOpts = [pollOpt1.trim(), pollOpt2.trim()].filter(Boolean);
      if (mediaItems.length > 0) {
        const fd = new FormData();
        fd.append('content', content.trim());
        fd.append('visibility', visibility);
        if (showPoll && pollQuestion.trim() && pollOpts.length >= 2) {
          fd.append('poll_question', pollQuestion.trim());
          fd.append('poll_options', JSON.stringify(pollOpts));
        }
        mediaItems.forEach((m, i) => {
          fd.append('media[]', {
            uri: m.uri,
            name: m.type === 'video' ? `video_${i}.mp4` : `photo_${i}.jpg`,
            type: m.type === 'video' ? 'video/mp4' : 'image/jpeg',
          } as any);
        });
        await uploadWithProgress('/posts', fd, setUploadPct);
      } else {
        await apiRequest('/posts', {
          method: 'POST',
          body: {
            content: content.trim(),
            visibility,
            ...(showPoll && pollQuestion.trim() && pollOpts.length >= 2
              ? { poll_question: pollQuestion.trim(), poll_options: pollOpts }
              : {}),
          },
        });
      }
      setContent('');
      setMediaItems([]);
      setShowPoll(false);
      setPollQuestion('');
      setPollOpt1('');
      setPollOpt2('');
      setUploadPct(0);
      setComposerOpen(false);
      loadFeed(false);
    } catch (err: any) {
      Alert.alert('Publish Failed', err?.message || 'Could not create post.');
    } finally {
      setSubmitting(false);
    }
  };

  const pickStoryMedia = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.85 });
      if (!res.canceled && res.assets[0]) {
        setStoryMedia({ uri: res.assets[0].uri, type: res.assets[0].type === 'video' ? 'video' : 'image' });
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const publishStory = async () => {
    if (!storyCaption.trim() && !storyMedia) {
      Alert.alert('Empty Status', 'Write a status or pick a photo/video.');
      return;
    }
    setStorySaving(true);
    try {
      const fd = new FormData();
      fd.append('caption', storyCaption.trim());
      fd.append('bg_gradient', `linear-gradient(135deg,${storyBg},#48D9C1)`);
      fd.append('privacy', 'public');
      if (storyMedia) {
        fd.append('media', {
          uri: storyMedia.uri,
          name: storyMedia.type === 'video' ? 'story.mp4' : 'story.jpg',
          type: storyMedia.type === 'video' ? 'video/mp4' : 'image/jpeg',
        } as any);
      }
      await apiRequest('/stories', { method: 'POST', body: fd, isMultipart: true });
      setStoryCaption('');
      setStoryMedia(null);
      setStoryComposerOpen(false);
      loadFeed(false);
    } catch (err: any) {
      Alert.alert('Story Failed', err?.message);
    } finally {
      setStorySaving(false);
    }
  };

  const keyExtractor = useCallback((item: PostItem) => item.id, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadFeed(false);
  }, [loadFeed]);

  const listHeader = useMemo(() => {
    if (!user) return null;
    return (
      <View>
        {feedError && (
          <Pressable
            onPress={() => loadFeed(false)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 12,
              backgroundColor: palette.dangerSoft,
              marginBottom: 12,
            }}
          >
            <Text style={{ color: palette.danger, fontSize: 12.5, fontWeight: '700', flex: 1 }} numberOfLines={2}>
              {feedError}
            </Text>
            <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '800', marginLeft: 10 }}>Coba Lagi</Text>
          </Pressable>
        )}

        <View style={styles.topRow}>
          <View style={[styles.segmentedBar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            {(['for_you', 'friends'] as const).map((key) => {
              const active = tab === key;
              const label = key === 'for_you' ? t(locale, 'forYou') : t(locale, 'friends');
              return (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  android_ripple={{ color: palette.ripple }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.segmentBtn,
                    active && { backgroundColor: palette.violetSoft },
                    { opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={{ color: active ? palette.violet : palette.muted, fontWeight: active ? '800' : '600', fontSize: 13 }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {dailyPrompt && (
          <Pressable
            onPress={() => {
              setContent(`${dailyPrompt.tag} `);
              setComposerOpen(true);
            }}
            android_ripple={{ color: palette.ripple }}
            style={({ pressed }) => [
              styles.sparkCard,
              palette.mode === 'light' && Elevation.card,
              { backgroundColor: palette.surface, borderColor: palette.border, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <View style={[styles.sparkIconBox, { backgroundColor: palette.mintSoft }]}>
              <Sparkles size={18} color={palette.mint} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.mint, fontSize: 11, fontWeight: '800', letterSpacing: 0.4 }}>
                DAILY SPARK · {dailyPrompt.date}
              </Text>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14, marginTop: 2, lineHeight: 20 }}>
                {dailyPrompt.prompt}
              </Text>
            </View>
            <View style={[styles.sparkCta, { backgroundColor: palette.violetSoft }]}>
              <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 12 }}>Jawab</Text>
            </View>
          </Pressable>
        )}

        {/* 24-Hour Stories / Status Strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.storiesRow}>
          <Pressable onPress={() => setStoryComposerOpen(true)} style={styles.storyItem}>
            <View style={[styles.storyRing, { borderColor: palette.violet, borderStyle: 'dashed' }]}>
              <View style={[styles.addStoryCircle, { backgroundColor: palette.violetSoft }]}>
                <Plus size={22} color={palette.violet} />
              </View>
            </View>
            <Text style={[styles.storyName, { color: palette.text }]} numberOfLines={1}>
              Buat Status
            </Text>
          </Pressable>

          {storyGroups.map((grp, gIdx) => (
            <Pressable
              key={grp.author_id}
              onPress={() => {
                setViewerPos({ gIdx, sIdx: 0 });
                const first = grp.items[0];
                if (first) apiRequest(`/stories/${first.id}/view`, { method: 'POST' }).catch(() => {});
              }}
              style={styles.storyItem}
            >
              <View style={[styles.storyRing, { borderColor: grp.all_viewed ? palette.border : palette.mint, position: 'relative' }]}>
                <Avatar uri={grp.avatar_url} name={grp.display_name} size={52} />
                {grp.items.length > 1 && (
                  <View style={{ position: 'absolute', bottom: -2, right: -2, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, backgroundColor: palette.violet, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: palette.bg }}>
                    <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>{grp.items.length}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.storyName, { color: palette.text }]} numberOfLines={1}>
                {grp.display_name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Quick Composer Trigger Bar */}
        <Pressable
          onPress={() => setComposerOpen(true)}
          android_ripple={{ color: palette.ripple }}
          accessibilityRole="button"
          accessibilityLabel={t(locale, 'composePlaceholder')}
          style={({ pressed }) => [
            styles.quickCompose,
            palette.mode === 'light' && Elevation.card,
            { backgroundColor: palette.surface, borderColor: palette.border, opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <Avatar uri={user.avatar_url} name={user.display_name} size={38} />
          <View style={[styles.composeFakeInput, { backgroundColor: palette.elevated }]}>
            <Text style={{ color: palette.muted, fontSize: 14 }} numberOfLines={1}>
              {t(locale, 'composePlaceholder')}
            </Text>
          </View>
          <View style={[styles.composeMediaChip, { backgroundColor: palette.mintSoft }]}>
            <ImageIcon size={19} color={palette.mint} />
          </View>
        </Pressable>
      </View>
    );
  }, [user, feedError, loadFeed, palette, tab, locale, dailyPrompt, storyGroups]);

  if (!user) return null;

  return (
    <SwipeTabView currentIndex={0}>
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <FlatList<PostItem>
        ref={listRef}
        data={posts}
        keyExtractor={keyExtractor}
        contentContainerStyle={{ padding: 14, paddingBottom: 108 }}
        initialNumToRender={4}
        maxToRenderPerBatch={3}
        updateCellsBatchingPeriod={50}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={notifyScrollActive}
        onMomentumScrollBegin={notifyScrollActive}
        onScrollEndDrag={() => notifyScrollIdle(220)}
        onMomentumScrollEnd={() => notifyScrollIdle(180)}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={palette.violet}
          />
        }
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          loading ? (
            <FeedSkeleton palette={palette} count={3} />
          ) : (
            <View style={[styles.emptyBox, { borderColor: palette.border }]}>
              <Text style={{ color: palette.muted, textAlign: 'center' }}>{t(locale, 'emptyFeed')}</Text>
            </View>
          )
        }
        renderItem={renderPostItem}
      />

      {/* Conditionally mount Modals only when open (zero wasted Android Dialog view hierarchy) */}
      {composerOpen && (
      <Modal visible animationType="slide" onRequestClose={() => setComposerOpen(false)}>
        <View style={[styles.fbModal, { backgroundColor: palette.bg }]}>
          <View style={[styles.fbHeader, { borderBottomColor: palette.border, backgroundColor: palette.surface }]}>
            <Pressable onPress={() => setComposerOpen(false)}>
              <X size={24} color={palette.text} />
            </Pressable>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Postingan Baru</Text>
            <Pressable
              onPress={publishPost}
              disabled={submitting}
              style={[styles.publishBtn, { backgroundColor: palette.violet, opacity: submitting ? 0.6 : 1 }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>{submitting ? `${uploadPct}%` : t(locale, 'publish')}</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Avatar uri={user.avatar_url} name={user.display_name} size={44} />
              <View>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 15 }}>{user.display_name}</Text>
                <Pressable
                  onPress={() => setVisibility(visibility === 'public' ? 'friends' : visibility === 'friends' ? 'private' : 'public')}
                  style={[styles.audiencePill, { backgroundColor: palette.elevated }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>{visibility.toUpperCase()}</Text>
                </Pressable>
              </View>
            </View>

            <TextInput
              value={content}
              onChangeText={setContent}
              multiline
              blurOnSubmit={false}
              placeholder={t(locale, 'composePlaceholder')}
              placeholderTextColor={palette.muted}
              style={{ color: palette.text, fontSize: 17, minHeight: 96, textAlignVertical: 'top' }}
            />
            <MentionPicker
              text={content}
              palette={palette}
              allowHighlight
              onSelect={setContent}
            />

            {/* Facebook-style Media Preview with Overlay Actions */}
            {mediaItems.length > 0 && (
              <View style={{ gap: 10, marginTop: 10 }}>
                {mediaItems.map((m, idx) => (
                  <View key={m.uri + idx} style={styles.fbPreviewCard}>
                    {m.type === 'video' ? (
                      <Video source={{ uri: m.uri }} style={styles.fbPreviewImg} useNativeControls resizeMode={ResizeMode.COVER} />
                    ) : (
                      <Image source={{ uri: m.uri }} style={styles.fbPreviewImg} resizeMode="cover" />
                    )}
                    <View style={styles.fbOverlayTop}>
                      {idx === 0 && (
                        <Pressable onPress={pickMedia} style={styles.fbOverlayChip}>
                          <ImageIcon size={15} color="#FFF" />
                          <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Tambahkan media</Text>
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => setMediaItems((prev) => prev.filter((_, i) => i !== idx))}
                        style={styles.fbOverlayIcon}
                      >
                        <Trash2 size={16} color="#FFF" />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {submitting && uploadPct > 0 && (
              <View style={{ marginTop: 14 }}>
                <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 6 }}>Uploading media... {uploadPct}%</Text>
                <View style={{ height: 8, borderRadius: 99, backgroundColor: palette.elevated, overflow: 'hidden' }}>
                  <View style={{ height: 8, width: `${uploadPct}%`, backgroundColor: palette.violet }} />
                </View>
              </View>
            )}
          </ScrollView>

          <View style={[styles.fbFooter, { borderTopColor: palette.border, backgroundColor: palette.surface, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
            <Pressable onPress={pickMedia} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ImageIcon size={22} color={palette.mint} />
              <Text style={{ color: palette.text, fontWeight: '700' }}>Foto / Video</Text>
            </Pressable>
            <Pressable onPress={() => setShowPoll((v) => !v)} style={[styles.pill, { backgroundColor: showPoll ? palette.violetSoft : palette.elevated, borderColor: showPoll ? palette.violet : palette.border }]}>
              <Text style={{ color: showPoll ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{showPoll ? 'Hapus Poll' : '+ Tambah Poll'}</Text>
            </Pressable>
          </View>
          {showPoll && (
            <View style={{ padding: 14, backgroundColor: palette.surface, borderTopWidth: 1, borderTopColor: palette.border, gap: 8 }}>
              <TextInput value={pollQuestion} onChangeText={setPollQuestion} placeholder="Pertanyaan polling..." placeholderTextColor={palette.muted} style={{ backgroundColor: palette.elevated, color: palette.text, padding: 10, borderRadius: 10 }} />
              <TextInput value={pollOpt1} onChangeText={setPollOpt1} placeholder="Pilihan 1" placeholderTextColor={palette.muted} style={{ backgroundColor: palette.elevated, color: palette.text, padding: 10, borderRadius: 10 }} />
              <TextInput value={pollOpt2} onChangeText={setPollOpt2} placeholder="Pilihan 2" placeholderTextColor={palette.muted} style={{ backgroundColor: palette.elevated, color: palette.text, padding: 10, borderRadius: 10 }} />
            </View>
          )}
        </View>
      </Modal>
      )}

      {/* Create Story / Status Modal */}
      {storyComposerOpen && (
      <Modal visible animationType="slide" transparent onRequestClose={() => setStoryComposerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: palette.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Buat Status (24 Jam)</Text>
              <Pressable onPress={() => setStoryComposerOpen(false)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>

            <View style={{ backgroundColor: storyBg, borderRadius: 16, padding: 18, minHeight: 170, justifyContent: 'center' }}>
              {storyMedia && storyMedia.type === 'image' && (
                <Image source={{ uri: storyMedia.uri }} style={{ width: '100%', height: 150, borderRadius: 10, marginBottom: 10 }} />
              )}
              <TextInput
                value={storyCaption}
                onChangeText={setStoryCaption}
                multiline
                placeholder="Tulis status 24 jam Anda..."
                placeholderTextColor="rgba(255,255,255,0.75)"
                style={{ color: '#FFF', fontSize: 18, fontWeight: '600', textAlign: 'center' }}
              />
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {['#8067EB', '#11131B', '#EC4899', '#F59E0B', '#0EA5E9'].map((hex) => (
                  <Pressable
                    key={hex}
                    onPress={() => setStoryBg(hex)}
                    style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: hex, borderWidth: storyBg === hex ? 2 : 0, borderColor: '#FFF' }}
                  />
                ))}
              </View>
              <Pressable onPress={pickStoryMedia} style={[styles.pill, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                <ImageIcon size={16} color={palette.text} />
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>Media</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={publishStory}
              disabled={storySaving}
              style={[styles.publishBtn, { backgroundColor: palette.violet, marginTop: 16, justifyContent: 'center' }]}
            >
              <Send size={15} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '700' }}>{storySaving ? 'Menyimpan...' : 'Bagikan Status'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      )}

      {/* Grouped Story Viewer Modal (Swipe Left/Right + Segmented Progress Bars + Reactions & Reply) */}
      {Boolean(activeStory) && (
      <Modal visible animationType="fade" transparent onRequestClose={() => setViewerPos(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: '#191C28' }]}>
            {activeGroup && viewerPos && (
              <View style={{ flexDirection: 'row', gap: 4, marginBottom: 10 }}>
                {activeGroup.items.map((it, idx) => (
                  <View
                    key={it.id}
                    style={{
                      flex: 1,
                      height: 3,
                      borderRadius: 99,
                      backgroundColor: idx < viewerPos.sIdx ? '#FFF' : idx === viewerPos.sIdx ? palette.mint : 'rgba(255,255,255,0.28)',
                    }}
                  />
                ))}
              </View>
            )}
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 16 }}>{activeGroup?.display_name}</Text>
                {activeGroup && activeGroup.items.length > 1 && viewerPos && (
                  <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: '700' }}>
                    {viewerPos.sIdx + 1}/{activeGroup.items.length}
                  </Text>
                )}
              </View>
              <Pressable onPress={() => setViewerPos(null)}>
                <X size={22} color="#FFF" />
              </Pressable>
            </View>
            <View
              onTouchStart={(e) => { storyTouchX.current = e.nativeEvent.pageX; }}
              onTouchEnd={(e) => {
                const dx = e.nativeEvent.pageX - storyTouchX.current;
                if (dx < -40) stepStory(1);
                else if (dx > 40) stepStory(-1);
              }}
              style={{ backgroundColor: palette.violet, borderRadius: 16, padding: 14, minHeight: 240, justifyContent: 'center', position: 'relative' }}
            >
              {activeStory?.media_url && activeStory.story_type === 'video' ? (
                <Video source={{ uri: resolveMediaUrl(activeStory.media_url) || activeStory.media_url }} style={{ width: '100%', height: 260, borderRadius: 12 }} useNativeControls shouldPlay resizeMode={ResizeMode.CONTAIN} />
              ) : activeStory?.media_url ? (
                <Image source={{ uri: resolveMediaUrl(activeStory.media_url) || activeStory.media_url }} style={{ width: '100%', height: 260, borderRadius: 12, marginBottom: 10 }} />
              ) : null}
              <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '600', textAlign: 'center', paddingVertical: 14 }}>
                {activeStory?.caption || ''}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Pressable onPress={() => stepStory(-1)} style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(0,0,0,0.35)' }}>
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>‹ Sebelumnya</Text>
                </Pressable>
                <Pressable onPress={() => stepStory(1)} style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(0,0,0,0.35)' }}>
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>Selanjutnya ›</Text>
                </Pressable>
              </View>
            </View>

            {/* Quick Story Reactions */}
            {activeStory && (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, backgroundColor: '#242838', borderRadius: 99, paddingVertical: 8, paddingHorizontal: 10 }}>
                {REACTION_LIST.map(({ key }) => (
                  <Pressable key={key} onPress={() => reactToStory(activeStory.id, key)} hitSlop={4} accessibilityLabel={`React ${key}`}>
                    <ReactionBadge type={key as ReactionKey} size={28} />
                  </Pressable>
                ))}
              </View>
            )}

            {/* Reply to Story -> Direct Message */}
            {activeStory && activeStory.author_id !== user.id && (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 12 }}>
                <TextInput
                  value={storyReplyText}
                  onChangeText={setStoryReplyText}
                  multiline
                  blurOnSubmit={false}
                  placeholder="Balas cerita (masuk ke Pesan)..."
                  placeholderTextColor="#9CA3AF"
                  style={{ flex: 1, backgroundColor: '#242838', color: '#FFF', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, maxHeight: 96, textAlignVertical: 'top' }}
                />
                <Pressable
                  onPress={replyToStory}
                  disabled={sendingStoryReply}
                  style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: palette.violet, alignItems: 'center', justifyContent: 'center', opacity: sendingStoryReply ? 0.6 : 1 }}
                >
                  <Send size={17} color="#FFF" />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
      )}
      {/* Material 3 Primary Compose FAB */}
      <Pressable
        onPress={() => setComposerOpen(true)}
        android_ripple={{ color: 'rgba(255,255,255,0.25)' }}
        accessibilityRole="button"
        accessibilityLabel="Buat postingan baru"
        style={({ pressed }) => [
          styles.fab,
          Elevation.fab,
          { backgroundColor: palette.violet, opacity: pressed ? 0.88 : 1 },
        ]}
      >
        <Plus size={25} color="#FFFFFF" strokeWidth={2.5} />
      </Pressable>
    </View>
    </SwipeTabView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topRow: { marginBottom: 14 },
  segmentedBar: { flexDirection: 'row', padding: 4, borderRadius: Radius.pill, borderWidth: 1, gap: 4 },
  segmentBtn: { flex: 1, minHeight: 40, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tabsRow: { flexDirection: 'row', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.sm, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sparkCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, marginBottom: 14, overflow: 'hidden' },
  sparkIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sparkCta: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill },
  storiesRow: { marginBottom: 14 },
  storyItem: { width: 76, alignItems: 'center', marginRight: 10 },
  storyRing: { padding: 3, borderRadius: 999, borderWidth: 2, marginBottom: 5 },
  addStoryCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  storyName: { fontSize: 12, fontWeight: '600' },
  quickCompose: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, borderWidth: 1, marginBottom: 14, overflow: 'hidden' },
  composeFakeInput: { flex: 1, minHeight: 40, borderRadius: Radius.pill, paddingHorizontal: 14, justifyContent: 'center' },
  composeMediaChip: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: 18, bottom: 20, width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  emptyBox: { padding: 32, borderRadius: Radius.lg, borderWidth: 1, borderStyle: 'dashed', marginTop: 12 },
  fbModal: { flex: 1, paddingTop: 44 },
  fbHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1 },
  fbFooter: { padding: 16, borderTopWidth: 1 },
  audiencePill: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, borderRadius: Radius.sm, marginTop: 4 },
  fbPreviewCard: { position: 'relative', borderRadius: Radius.md, overflow: 'hidden', backgroundColor: '#0C0E13' },
  fbPreviewImg: { width: '100%', height: 272 },
  fbOverlayTop: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fbOverlayChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(12,14,19,0.82)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.sm },
  fbOverlayIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(12,14,19,0.82)', alignItems: 'center', justifyContent: 'center' },
  publishBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: Radius.sm },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(9,11,16,0.72)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
});
