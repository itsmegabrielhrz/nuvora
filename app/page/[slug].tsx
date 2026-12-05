import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { BadgeCheck, BarChart3, ExternalLink, Send, Star, Users } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { BrandPageItem, BrandPageReview, PostItem } from '@/types/models';

export default function BrandPageDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);

  const [page, setPage] = useState<BrandPageItem | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [reviews, setReviews] = useState<BrandPageReview[]>([]);
  const [insights, setInsights] = useState<Record<string, number> | null>(null);
  const [tab, setTab] = useState<'posts' | 'reviews' | 'insights'>('posts');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [postText, setPostText] = useState('');
  const [posting, setPosting] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (!slug) return;
      if (isRefresh) setRefreshing(true);
      try {
        const res = await apiRequest<{
          page: BrandPageItem;
          posts: PostItem[];
          reviews: BrandPageReview[];
          insights?: Record<string, number>;
        }>(`/pages/${encodeURIComponent(slug)}`, { fresh: isRefresh });
        setPage(res.page);
        setPosts(res.posts || []);
        setReviews(res.reviews || []);
        setInsights(res.insights || null);
        navigation.setOptions({ title: res.page.name });
      } catch (err: any) {
        Alert.alert('Tidak Ditemukan', err?.message || 'Halaman tidak tersedia.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [slug, navigation]
  );

  useEffect(() => {
    loadDetail(false);
  }, [loadDetail]);

  const toggleFollow = async () => {
    if (!page) return;
    try {
      const res = await apiRequest<{ is_following: boolean; followers_count: number; likes_count: number }>(
        `/pages/${page.id}/follow`,
        { method: 'POST' }
      );
      setPage((prev) =>
        prev
          ? {
              ...prev,
              is_following: res.is_following ? 1 : 0,
              followers_count: res.followers_count,
              likes_count: res.likes_count,
            }
          : prev
      );
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat memproses.');
    }
  };

  const publishPagePost = async () => {
    if (!page || !postText.trim()) return;
    setPosting(true);
    try {
      await apiRequest(`/pages/${page.id}/posts`, {
        method: 'POST',
        body: { content: postText.trim() },
      });
      setPostText('');
      loadDetail(true);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menerbitkan postingan.');
    } finally {
      setPosting(false);
    }
  };

  const submitReview = async () => {
    if (!page) return;
    setSubmittingReview(true);
    try {
      await apiRequest(`/pages/${page.id}/reviews`, {
        method: 'POST',
        body: { rating, review_text: reviewText.trim() },
      });
      setReviewText('');
      loadDetail(true);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat mengirim ulasan.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading && !page) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  if (!page) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: palette.muted }}>Halaman tidak ditemukan.</Text>
      </View>
    );
  }

  const coverUri = resolveMediaUrl(page.cover_url);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDetail(true)} tintColor={palette.violet} />}
    >
      {/* Header Card */}
      <View style={{ backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border }}>
        <View style={{ height: 140, backgroundColor: palette.violetSoft }}>
          {coverUri ? <Image source={{ uri: coverUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
        </View>
        <View style={{ padding: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -46, marginBottom: 10 }}>
            <View style={{ borderWidth: 3, borderColor: palette.surface, borderRadius: 42, overflow: 'hidden' }}>
              <Avatar uri={page.avatar_url} name={page.name} size={74} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={toggleFollow}
                style={[
                  styles.actionBtn,
                  { backgroundColor: page.is_following ? palette.elevated : palette.violet },
                ]}
              >
                <Text style={{ color: page.is_following ? palette.text : '#FFF', fontWeight: '800', fontSize: 13 }}>
                  {page.is_following ? 'Mengikuti' : 'Ikuti & Sukai'}
                </Text>
              </Pressable>
              {Boolean(page.cta_label && page.cta_url) && (
                <Pressable
                  onPress={() => page.cta_url && Linking.openURL(page.cta_url).catch(() => {})}
                  style={[styles.actionBtn, { backgroundColor: palette.mintSoft }]}
                >
                  <ExternalLink size={14} color={palette.mint} />
                  <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 13 }}>{page.cta_label}</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 20 }}>{page.name}</Text>
            {Boolean(page.is_verified) && <BadgeCheck size={18} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontSize: 13, marginTop: 2 }}>
            {page.category} · {page.followers_count} pengikut · {page.posts_count} postingan
          </Text>
          {Boolean(page.bio) && (
            <Text style={{ color: palette.text, fontSize: 14, marginTop: 8, lineHeight: 20 }}>{page.bio}</Text>
          )}

          {/* Tabs */}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            <Pressable
              onPress={() => setTab('posts')}
              style={[styles.tabBtn, { backgroundColor: tab === 'posts' ? palette.violetSoft : palette.elevated }]}
            >
              <Text style={{ color: tab === 'posts' ? palette.violet : palette.text, fontWeight: '700', fontSize: 13 }}>
                Postingan
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab('reviews')}
              style={[styles.tabBtn, { backgroundColor: tab === 'reviews' ? palette.violetSoft : palette.elevated }]}
            >
              <Text style={{ color: tab === 'reviews' ? palette.violet : palette.text, fontWeight: '700', fontSize: 13 }}>
                Ulasan ({reviews.length})
              </Text>
            </Pressable>
            {Boolean(page.can_manage) && (
              <Pressable
                onPress={() => setTab('insights')}
                style={[styles.tabBtn, { backgroundColor: tab === 'insights' ? palette.violetSoft : palette.elevated }]}
              >
                <Text style={{ color: tab === 'insights' ? palette.violet : palette.text, fontWeight: '700', fontSize: 13 }}>
                  Insight
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <View style={{ padding: 14 }}>
        {tab === 'posts' && (
          <>
            {Boolean(page.can_manage) && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <TextInput
                  value={postText}
                  onChangeText={setPostText}
                  placeholder={`Tulis update sebagai ${page.name}...`}
                  placeholderTextColor={palette.muted}
                  multiline
                  style={{ color: palette.text, fontSize: 14, minHeight: 60, textAlignVertical: 'top' }}
                />
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
                  <Pressable
                    onPress={publishPagePost}
                    disabled={posting || !postText.trim()}
                    style={[styles.actionBtn, { backgroundColor: palette.violet, opacity: posting || !postText.trim() ? 0.5 : 1 }]}
                  >
                    <Send size={14} color="#FFF" />
                    <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>
                      {posting ? 'Mengirim...' : 'Publikasikan'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
            {posts.length === 0 ? (
              <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 24 }}>Belum ada postingan halaman.</Text>
            ) : (
              posts.map((po: PostItem) => (
                <PostCard
                  key={po.id}
                  post={po}
                  palette={palette}
                  onReact={async (pid: string, type: string) => {
                    try {
                      const res = await apiRequest<{ reaction: { active: boolean; type: string | null; count: number } }>(`/posts/${pid}/react`, {
                        method: 'POST',
                        body: { type },
                      });
                      setPosts((prev: PostItem[]) =>
                        prev.map((x: PostItem) =>
                          x.id === pid
                            ? {
                                ...x,
                                user_reaction: (res.reaction.active ? res.reaction.type : null) as PostItem['user_reaction'],
                                reactions_count: res.reaction.count,
                              }
                            : x
                        )
                      );
                    } catch {}
                  }}
                  onBookmark={async (pid: string) => {
                    try {
                      const res = await apiRequest<{ bookmarked: boolean }>(`/posts/${pid}/bookmark`, { method: 'POST' });
                      setPosts((prev: PostItem[]) =>
                        prev.map((x: PostItem) => (x.id === pid ? { ...x, is_bookmarked: res.bookmarked ? 1 : 0 } : x))
                      );
                    } catch {}
                  }}
                  onOpen={(pid: string) => router.push(`/post/${pid}`)}
                  onOpenProfile={(u: string) => router.push(`/user/${u}`)}
                  onRemoved={(pid: string) => setPosts((prev: PostItem[]) => prev.filter((x: PostItem) => x.id !== pid))}
                />
              ))
            )}
          </>
        )}

        {tab === 'reviews' && (
          <>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '800', marginBottom: 8 }}>Beri Rating &amp; Ulasan</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                {[1, 2, 3, 4, 5].map((star: number) => (
                  <Pressable key={star} onPress={() => setRating(star)} hitSlop={6}>
                    <Star size={24} color={star <= rating ? '#F59E0B' : palette.muted} fill={star <= rating ? '#F59E0B' : 'transparent'} />
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={reviewText}
                onChangeText={setReviewText}
                placeholder="Tulis pengalaman Anda dengan halaman ini..."
                placeholderTextColor={palette.muted}
                multiline
                style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
              />
              <Pressable
                onPress={submitReview}
                disabled={submittingReview}
                style={[styles.actionBtn, { backgroundColor: palette.violet, alignSelf: 'flex-end', marginTop: 8 }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>
                  {submittingReview ? 'Menyimpan...' : 'Kirim Ulasan'}
                </Text>
              </Pressable>
            </View>
            {reviews.map((rv: BrandPageReview) => (
              <View key={rv.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar uri={rv.avatar_url} name={rv.display_name} size={30} />
                    <Text style={{ color: palette.text, fontWeight: '700' }}>{rv.display_name}</Text>
                  </View>
                  <Text style={{ color: '#F59E0B', fontWeight: '800' }}>{rv.rating} / 5</Text>
                </View>
                {Boolean(rv.review_text) && <Text style={{ color: palette.text, fontSize: 13.5 }}>{rv.review_text}</Text>}
              </View>
            ))}
          </>
        )}

        {tab === 'insights' && insights && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {[
              ['Kunjungan', String(insights.views ?? 0), BarChart3],
              ['Pengikut', String(insights.followers ?? 0), Users],
              ['Postingan', String(insights.posts ?? 0), Send],
              ['Rating', `${insights.rating ?? 0} / 5`, Star],
            ].map(([lbl, val, IconCmp]: any) => (
              <View
                key={lbl}
                style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <IconCmp size={18} color={palette.violet} />
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 20, marginTop: 8 }}>{val}</Text>
                <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>{lbl}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 38, borderRadius: Radius.pill },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: Radius.pill },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, marginBottom: 12 },
  input: { borderRadius: 12, borderWidth: 1, padding: 10, minHeight: 64, textAlignVertical: 'top', fontSize: 14 },
  statBox: { width: '48%', borderRadius: 16, borderWidth: 1, padding: 14 },
});
