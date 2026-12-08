import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  ChevronRight,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react-native';
import { apiRequest, getCachedApiResponse } from '@/api/client';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { DailyTrendItem, DailyTrendResponse, PostItem } from '@/types/models';

export default function DailyTrendScreen() {
  const { tag: initialTagParam } = useLocalSearchParams<{ tag?: string }>();
  const theme = useAppStore((s) => s.theme);
  const userId = useAppStore((s) => s.user?.id ?? null);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const initialCache = getCachedApiResponse<DailyTrendResponse>('/daily-trend');
  const [items, setItems] = useState<DailyTrendItem[]>(() => initialCache?.items || []);
  const [periodLabel, setPeriodLabel] = useState<string>(() => initialCache?.period_label || 'Hari ini');
  const [updatedAt, setUpdatedAt] = useState<string>(() => initialCache?.updated_at || '');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(!initialCache?.items);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const reqSeqRef = useRef(0);

  // Selected hashtag posts view (reuses real NUVORA hashtag posts endpoint)
  const [selectedTag, setSelectedTag] = useState<string | null>(() => {
    const clean = typeof initialTagParam === 'string' ? initialTagParam.replace(/^#+/, '').trim() : '';
    return clean || null;
  });
  const [tagPosts, setTagPosts] = useState<PostItem[]>([]);
  const [tagCount, setTagCount] = useState(0);
  const [tagLoading, setTagLoading] = useState(false);
  const [tagRefreshing, setTagRefreshing] = useState(false);
  const [tagError, setTagError] = useState<string | null>(null);

  const loadTrends = useCallback(
    async (searchText: string, showLoader = false) => {
      if (!userId) return;
      const seq = ++reqSeqRef.current;
      const cleanQ = searchText.trim();
      const path = cleanQ ? `/daily-trend?q=${encodeURIComponent(cleanQ)}` : '/daily-trend';
      if (showLoader) setLoading(true);
      try {
        setErrorMsg(null);
        const res = await apiRequest<DailyTrendResponse>(path, { fresh: true });
        if (seq !== reqSeqRef.current) return;
        setItems(res.items || []);
        if (res.period_label) setPeriodLabel(res.period_label);
        if (res.updated_at) setUpdatedAt(res.updated_at);
      } catch (err: any) {
        if (seq !== reqSeqRef.current) return;
        if (err?.status !== 401) {
          setErrorMsg(err?.message || 'Gagal memuat Daily Trend.');
        }
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [userId]
  );

  const loadTagPosts = useCallback(
    async (tag: string, showLoader = false) => {
      if (!userId || !tag) return;
      if (showLoader) setTagLoading(true);
      try {
        setTagError(null);
        const res = await apiRequest<{ ok: boolean; tag: string; count: number; posts: PostItem[] }>(
          `/hashtags/${encodeURIComponent(tag)}`,
          { fresh: true }
        );
        setTagPosts(res.posts || []);
        setTagCount(Number(res.count || (res.posts ? res.posts.length : 0)));
      } catch (err: any) {
        if (err?.status !== 401) {
          setTagError(err?.message || 'Gagal memuat postingan untuk topik ini.');
        }
      } finally {
        setTagLoading(false);
        setTagRefreshing(false);
      }
    },
    [userId]
  );

  // Sync deep-linked ?tag= param if it changes
  useEffect(() => {
    const clean = typeof initialTagParam === 'string' ? initialTagParam.replace(/^#+/, '').trim() : '';
    if (clean) {
      setSelectedTag(clean);
    }
  }, [initialTagParam]);

  // Debounced fetch when search query changes
  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => {
      loadTrends(query, items.length === 0 && !query.trim());
    }, query.trim() ? 260 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, userId]);

  useEffect(() => {
    if (selectedTag && userId) {
      setTagPosts([]);
      loadTagPosts(selectedTag, true);
    }
  }, [selectedTag, userId, loadTagPosts]);

  const handleReact = useCallback(async (postId: string, type: string) => {
    try {
      const res = await apiRequest<{ reaction: { active: any; count: number } }>(`/posts/${postId}/react`, {
        method: 'POST',
        body: { type },
      });
      setTagPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, user_reaction: res.reaction.active, reactions_count: res.reaction.count }
            : p
        )
      );
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak bisa mengirim reaksi.');
    }
  }, []);

  const handleBookmark = useCallback(async (postId: string) => {
    try {
      const res = await apiRequest<{ bookmarked: boolean }>(`/posts/${postId}/bookmark`, { method: 'POST' });
      setTagPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, is_bookmarked: res.bookmarked ? 1 : 0 } : p)));
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak bisa menyimpan postingan.');
    }
  }, []);

  const handleRepost = useCallback(
    async (postId: string) => {
      Alert.alert('Bagikan Postingan', 'Bagikan ulang postingan ini ke beranda Anda?', [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Bagikan',
          onPress: async () => {
            try {
              await apiRequest('/posts', {
                method: 'POST',
                body: { repost_of_id: postId, content: '', visibility: 'public' },
              });
              if (selectedTag) loadTagPosts(selectedTag, false);
            } catch (err: any) {
              Alert.alert('Gagal', err?.message || 'Tidak bisa membagikan postingan.');
            }
          },
        },
      ]);
    },
    [selectedTag, loadTagPosts]
  );

  const handleOpenPost = useCallback((id: string) => router.push(`/post/${id}`), [router]);
  const handleOpenProfile = useCallback((uname: string) => router.push(`/user/${uname}`), [router]);

  const renderTrendRow = useCallback(
    ({ item }: { item: DailyTrendItem }) => {
      const metaParts: string[] = [`${item.posts_today} postingan hari ini`];
      if (item.interactions_today > 0) metaParts.push(`${item.interactions_today} interaksi`);
      if (item.participants_today > 1) metaParts.push(`${item.participants_today} pengguna`);
      if (item.last_activity_ago) metaParts.push(item.last_activity_ago);

      return (
        <Pressable
          onPress={() => setSelectedTag(item.tag)}
          android_ripple={{ color: palette.ripple }}
          accessibilityRole="button"
          accessibilityLabel={`Buka topik #${item.tag}`}
          style={({ pressed }) => [
            styles.row,
            {
              borderBottomColor: palette.border,
              backgroundColor: pressed ? palette.elevated : palette.surface,
            },
          ]}
        >
          <View style={styles.rowBody}>
            <View style={styles.tagLine}>
              <Text style={[styles.tagText, { color: palette.text }]} numberOfLines={1}>
                #{item.tag}
              </Text>
              {item.trend_direction === 'up' && (
                <View style={styles.dirChip}>
                  <TrendingUp size={13} color={palette.mint} strokeWidth={2.2} />
                  <Text style={[styles.dirText, { color: palette.mint }]}>{item.trend_label}</Text>
                </View>
              )}
              {item.trend_direction === 'down' && (
                <View style={styles.dirChip}>
                  <TrendingDown size={13} color={palette.muted} strokeWidth={2} />
                  <Text style={[styles.dirText, { color: palette.muted }]}>{item.trend_label}</Text>
                </View>
              )}
              {item.trend_direction === 'new' && (
                <Text style={[styles.dirText, { color: palette.violet }]}>{item.trend_label}</Text>
              )}
              {item.trend_direction === 'steady' && item.posts_yesterday > 0 && (
                <Text style={[styles.dirText, { color: palette.muted }]}>{item.trend_label}</Text>
              )}
            </View>
            <Text style={[styles.metaText, { color: palette.muted }]} numberOfLines={1}>
              {metaParts.join(' · ')}
            </Text>
          </View>
          <ChevronRight size={18} color={palette.muted} />
        </Pressable>
      );
    },
    [palette]
  );

  // Selected hashtag posts view
  if (selectedTag) {
    return (
      <View style={[styles.container, { backgroundColor: palette.bg }]}>
        <View style={[styles.tagHeader, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
          <Pressable
            onPress={() => setSelectedTag(null)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Kembali ke Daily Trend"
            style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <ArrowLeft size={19} color={palette.text} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.tagHeaderTitle, { color: palette.text }]} numberOfLines={1}>
              #{selectedTag}
            </Text>
            <Text style={{ color: palette.muted, fontSize: 12.5 }}>
              {tagCount > 0 ? `${tagCount} postingan menggunakan tagar ini` : 'Postingan terkait'}
            </Text>
          </View>
        </View>

        {tagError && (
          <View style={[styles.errorBar, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
            <Text style={{ color: palette.danger, fontSize: 13, flex: 1 }}>{tagError}</Text>
            <Pressable onPress={() => loadTagPosts(selectedTag, true)} hitSlop={8}>
              <Text style={{ color: palette.violet, fontSize: 13, fontWeight: '700' }}>Coba lagi</Text>
            </Pressable>
          </View>
        )}

        <FlatList<PostItem>
          data={tagPosts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 32, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={tagRefreshing}
              onRefresh={() => {
                setTagRefreshing(true);
                loadTagPosts(selectedTag, false);
              }}
              tintColor={palette.violet}
            />
          }
          renderItem={({ item }) => (
            <PostCard
              post={item}
              palette={palette}
              onReact={handleReact}
              onBookmark={handleBookmark}
              onRepost={handleRepost}
              onOpen={handleOpenPost}
              onOpenProfile={handleOpenProfile}
            />
          )}
          ListEmptyComponent={
            tagLoading ? (
              <View style={styles.centerState}>
                <ActivityIndicator color={palette.violet} />
              </View>
            ) : (
              <View style={styles.centerState}>
                <Text style={[styles.emptyTitle, { color: palette.text }]}>
                  Belum ada postingan publik untuk #{selectedTag}.
                </Text>
              </View>
            )
          }
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <View style={[styles.header, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Daily Trend</Text>
        <Text style={[styles.subtitle, { color: palette.muted }]}>
          Topik yang sedang ramai dibicarakan hari ini.
        </Text>
        <Text style={[styles.periodText, { color: palette.muted }]}>
          {periodLabel}
          {updatedAt ? ` · Diperbarui ${updatedAt}` : ''}
        </Text>

        <View style={[styles.searchBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          <Search size={16} color={palette.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Cari topik atau hashtag hari ini..."
            placeholderTextColor={palette.muted}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.searchInput, { color: palette.text }]}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Hapus pencarian">
              <X size={16} color={palette.muted} />
            </Pressable>
          )}
        </View>
      </View>

      {errorMsg && (
        <View style={[styles.errorBar, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
          <Text style={{ color: palette.danger, fontSize: 13, flex: 1 }}>{errorMsg}</Text>
          <Pressable onPress={() => loadTrends(query, true)} hitSlop={8}>
            <Text style={{ color: palette.violet, fontSize: 13, fontWeight: '700' }}>Coba lagi</Text>
          </Pressable>
        </View>
      )}

      <FlatList<DailyTrendItem>
        data={items}
        keyExtractor={(item) => item.id || item.tag}
        renderItem={renderTrendRow}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 28 }}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadTrends(query, false);
            }}
            tintColor={palette.violet}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={palette.violet} />
            </View>
          ) : (
            <View style={styles.centerState}>
              {query.trim() ? (
                <>
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    Tidak ada topik hari ini yang cocok dengan &quot;#{query.trim().replace(/^#+/, '')}&quot;.
                  </Text>
                  <Pressable
                    onPress={() => setQuery('')}
                    style={[styles.resetBtn, { borderColor: palette.border, backgroundColor: palette.surface }]}
                  >
                    <Text style={{ color: palette.text, fontSize: 13, fontWeight: '600' }}>Reset pencarian</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    Belum ada topik yang sedang tren hari ini.
                  </Text>
                  <Text style={[styles.emptyDesc, { color: palette.muted }]}>
                    Hashtag dari postingan publik hari ini akan muncul secara otomatis di sini.
                  </Text>
                </>
              )}
            </View>
          )
        }
        ListFooterComponent={
          items.length > 0 ? (
            <Text style={[styles.footerNote, { color: palette.muted }]}>
              Tren dihitung dari aktivitas publik hari ini. Ketuk topik untuk melihat postingan terkait.
            </Text>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { fontSize: 13.5, marginTop: 3, lineHeight: 19 },
  periodText: { fontSize: 12, marginTop: 6, fontVariant: ['tabular-nums'] },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 62,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBody: { flex: 1, minWidth: 0 },
  tagLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  tagText: { fontSize: 15.5, fontWeight: '700' },
  dirChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dirText: { fontSize: 12, fontWeight: '600' },
  metaText: { fontSize: 12.5, marginTop: 3, fontVariant: ['tabular-nums'] },
  tagHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagHeaderTitle: { fontSize: 17, fontWeight: '800' },
  errorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 48,
  },
  emptyTitle: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  emptyDesc: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  resetBtn: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  footerNote: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    lineHeight: 18,
  },
});
