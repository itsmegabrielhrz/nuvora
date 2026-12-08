import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Bell,
  Check,
  CheckCheck,
  Heart,
  Layers,
  MessageCircle,
  Users,
  X,
} from 'lucide-react-native';
import { apiRequest, getCachedApiResponse } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { NotificationItem } from '@/types/models';

type NotifFilter = 'all' | 'unread' | 'interactions' | 'friends' | 'communities' | 'system';

interface CategoryCounts {
  all: number;
  unread: number;
  interactions: number;
  friends: number;
  communities: number;
  system: number;
}

const ALL_TABS: Array<{ key: NotifFilter; label: string; always?: boolean }> = [
  { key: 'all', label: 'Semua', always: true },
  { key: 'unread', label: 'Belum Dibaca', always: true },
  { key: 'interactions', label: 'Interaksi' },
  { key: 'friends', label: 'Pertemanan' },
  { key: 'communities', label: 'Komunitas' },
  { key: 'system', label: 'Sistem' },
];

function formatRelativeFallback(raw?: string | null): string {
  if (!raw) return '';
  const ts = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  if (!Number.isFinite(ts)) return '';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return 'Baru saja';
  if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
  if (diff < 604800) return `${Math.floor(diff / 86400)} hari lalu`;
  return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function categoryLabel(cat: string): string {
  if (cat === 'reaction' || cat === 'comment' || cat === 'reply' || cat === 'mention') return 'Interaksi';
  if (cat === 'friend_request' || cat === 'friend_accept' || cat === 'follow') return 'Pertemanan';
  if (cat === 'community') return 'Komunitas';
  return 'Sistem';
}

export default function AlertsTabScreen() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const unreadMessages = useAppStore((s) => s.unreadMessages);
  const setUnreadCounts = useAppStore((s) => s.setUnreadCounts);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [filter, setFilter] = useState<NotifFilter>('all');
  const cached = getCachedApiResponse<{
    notifications?: NotificationItem[];
    unread?: number;
    has_more?: boolean;
    next_offset?: number;
    category_counts?: CategoryCounts;
  }>('/notifications?filter=all&limit=25&offset=0');

  const [items, setItems] = useState<NotificationItem[]>(() => cached?.notifications || []);
  const [counts, setCounts] = useState<CategoryCounts>(
    () =>
      cached?.category_counts || {
        all: 0,
        unread: 0,
        interactions: 0,
        friends: 0,
        communities: 0,
        system: 0,
      }
  );
  const [hasMore, setHasMore] = useState(Boolean(cached?.has_more));
  const [nextOffset, setNextOffset] = useState<number>(cached?.next_offset || 0);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const filterRef = useRef<NotifFilter>(filter);
  filterRef.current = filter;

  const loadPage = useCallback(
    async (targetFilter: NotifFilter, offset = 0, mode: 'initial' | 'refresh' | 'more' | 'silent' = 'initial') => {
      if (!userId) return;
      if (mode === 'initial') setLoading(true);
      else if (mode === 'refresh') setRefreshing(true);
      else if (mode === 'more') setLoadingMore(true);

      try {
        setErrorMsg(null);
        const res = await apiRequest<{
          notifications: NotificationItem[];
          has_more?: boolean;
          next_offset?: number;
          unread?: number;
          category_counts?: CategoryCounts;
        }>(`/notifications?filter=${encodeURIComponent(targetFilter)}&limit=25&offset=${offset}`, {
          fresh: true,
        });
        // Guard against stale filter race
        if (filterRef.current !== targetFilter) return;

        const incoming = res.notifications || [];
        if (offset === 0) {
          setItems(incoming);
        } else {
          setItems((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            const appended = incoming.filter((x) => !seen.has(x.id));
            return [...prev, ...appended];
          });
        }
        setHasMore(Boolean(res.has_more));
        setNextOffset(res.next_offset ?? offset + incoming.length);
        if (res.category_counts) setCounts(res.category_counts);
        if (typeof res.unread === 'number') {
          setUnreadCounts(res.unread, unreadMessages);
        }
      } catch (err: any) {
        if (mode !== 'silent') {
          setErrorMsg(err?.message || 'Tidak dapat memuat notifikasi. Periksa koneksi lalu coba lagi.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [userId, setUnreadCounts, unreadMessages]
  );

  useEffect(() => {
    loadPage(filter, 0, 'initial');
  }, [filter, loadPage]);

  // Silent refresh on refocus preserves scroll position without flickering
  useFocusEffect(
    useCallback(() => {
      if (items.length > 0) {
        loadPage(filterRef.current, 0, 'silent');
      }
    }, [items.length, loadPage])
  );

  const visibleTabs = useMemo(() => {
    return ALL_TABS.filter((t) => t.always || t.key === filter || (counts[t.key] || 0) > 0);
  }, [counts, filter]);

  const markOneRead = useCallback(
    async (notifId: string) => {
      setItems((prev) => {
        const next = prev.map((x) => (x.id === notifId ? { ...x, is_read: 1 } : x));
        return filterRef.current === 'unread' ? next.filter((x) => !x.is_read) : next;
      });
      try {
        const res = await apiRequest<{ ok?: boolean; unread?: number }>(`/notifications/${notifId}/read`, {
          method: 'POST',
        });
        if (typeof res.unread === 'number') {
          setUnreadCounts(res.unread, unreadMessages);
          setCounts((c) => ({ ...c, unread: res.unread as number }));
        }
      } catch {
        // Silent fallback on transient network hiccup
      }
    },
    [setUnreadCounts, unreadMessages]
  );

  const dismissOne = useCallback(
    async (notifId: string) => {
      setItems((prev) => prev.filter((x) => x.id !== notifId));
      try {
        const res = await apiRequest<{ ok?: boolean; unread?: number }>(`/notifications/${notifId}/dismiss`, {
          method: 'POST',
        });
        if (typeof res.unread === 'number') {
          setUnreadCounts(res.unread, unreadMessages);
          setCounts((c) => ({ ...c, unread: res.unread as number, all: Math.max(0, c.all - 1) }));
        }
      } catch {
        loadPage(filterRef.current, 0, 'silent');
      }
    },
    [loadPage, setUnreadCounts, unreadMessages]
  );

  const markAllRead = useCallback(async () => {
    if (markingAll || counts.unread === 0) return;
    setMarkingAll(true);
    try {
      await apiRequest('/notifications/read-all', { method: 'POST' });
      setUnreadCounts(0, unreadMessages);
      setCounts((c) => ({ ...c, unread: 0 }));
      setItems((prev) => (filterRef.current === 'unread' ? [] : prev.map((x) => ({ ...x, is_read: 1 }))));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menandai semua notifikasi.');
    } finally {
      setMarkingAll(false);
    }
  }, [counts.unread, markingAll, setUnreadCounts, unreadMessages]);

  const navigateTarget = useCallback(
    (n: NotificationItem) => {
      if (!n.is_read) {
        markOneRead(n.id);
      }
      const link = (n.link_url || '').split('#')[0];
      const postMatch = link.match(/^\/post\/([a-f0-9-]{36})/i);
      if (postMatch) {
        router.push(`/post/${postMatch[1]}`);
        return;
      }
      const msgMatch = link.match(/^\/messages\/([a-f0-9-]{36})/i);
      if (msgMatch) {
        router.push(`/chat/${msgMatch[1]}`);
        return;
      }
      const userMatch = link.match(/^\/u\/([a-zA-Z0-9_]+)/);
      if (userMatch) {
        router.push(`/user/${userMatch[1]}`);
        return;
      }
      const groupMatch = link.match(/^\/c\/([a-zA-Z0-9\-_]+)/);
      if (groupMatch) {
        router.push(`/group/${groupMatch[1]}` as any);
        return;
      }
      const pageMatch = link.match(/^\/p\/([a-zA-Z0-9\-_]+)/);
      if (pageMatch) {
        router.push(`/page/${pageMatch[1]}` as any);
        return;
      }
      if (link.startsWith('/friends')) {
        router.push('/friends');
        return;
      }
      if (link.startsWith('/reels')) {
        router.push('/(tabs)/reels');
        return;
      }
      if (link.startsWith('/groups')) {
        router.push('/(tabs)/communities');
        return;
      }
      if (link.startsWith('/missions')) {
        router.push('/missions' as any);
        return;
      }
      if (link.startsWith('/subscription') || link.startsWith('/monetize')) {
        router.push('/subscription');
        return;
      }
      if (link.startsWith('/pages')) {
        router.push('/pages' as any);
        return;
      }
      const hashtagMatch = link.match(/^\/hashtag\/([a-zA-Z0-9_]+)/i);
      if (hashtagMatch) {
        router.push({ pathname: '/daily-trend' as any, params: { tag: hashtagMatch[1] } });
        return;
      }
      if (link.startsWith('/daily-trend')) {
        router.push('/daily-trend' as any);
        return;
      }
      if (n.actor_username) {
        router.push(`/user/${n.actor_username}`);
      }
    },
    [markOneRead, router]
  );

  const renderCategoryIcon = (cat: string) => {
    if (cat === 'reaction') return <Heart size={16} color={palette.violet} />;
    if (cat === 'comment' || cat === 'reply' || cat === 'mention') return <MessageCircle size={16} color={palette.violet} />;
    if (cat === 'friend_request' || cat === 'friend_accept' || cat === 'follow') return <Users size={16} color={palette.mint} />;
    if (cat === 'community') return <Layers size={16} color={palette.violet} />;
    return <Bell size={16} color={palette.muted} />;
  };

  const renderItem = useCallback(
    ({ item }: { item: NotificationItem }) => {
      const isUnread = !Number(item.is_read);
      const timeLabel = item.time_ago || formatRelativeFallback(item.created_at);
      return (
        <Pressable
          onPress={() => navigateTarget(item)}
          android_ripple={{ color: palette.ripple }}
          style={[
            styles.row,
            {
              backgroundColor: isUnread ? palette.violetSoft : palette.bg,
              borderBottomColor: palette.border,
            },
          ]}
        >
          {item.actor_name ? (
            <Avatar uri={item.actor_avatar || null} name={item.actor_name} size={40} />
          ) : (
            <View style={[styles.sysIcon, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              {renderCategoryIcon(item.category)}
            </View>
          )}

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={{
                color: palette.text,
                fontSize: 14,
                lineHeight: 20,
                fontWeight: isUnread ? '600' : '400',
              }}
            >
              {item.message}
            </Text>
            {Boolean(item.context_excerpt) && (
              <Text style={{ color: palette.muted, fontSize: 12.5, marginTop: 3 }} numberOfLines={1}>
                &ldquo;{item.context_excerpt}&rdquo;
              </Text>
            )}
            <Text style={{ color: palette.muted, fontSize: 12, marginTop: 4 }}>
              {timeLabel} · {categoryLabel(item.category)}
            </Text>
          </View>

          <View style={styles.rowActions}>
            {isUnread && <View style={[styles.unreadDot, { backgroundColor: palette.violet }]} />}
            {isUnread && (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  markOneRead(item.id);
                }}
                hitSlop={8}
                accessibilityLabel="Tandai dibaca"
                style={styles.iconAction}
              >
                <Check size={15} color={palette.muted} />
              </Pressable>
            )}
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                dismissOne(item.id);
              }}
              hitSlop={8}
              accessibilityLabel="Hapus notifikasi"
              style={styles.iconAction}
            >
              <X size={15} color={palette.muted} />
            </Pressable>
          </View>
        </Pressable>
      );
    },
    [dismissOne, markOneRead, navigateTarget, palette]
  );

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      {/* Clean Top Controls: Unread summary + Mark all + Category Pills */}
      <View style={[styles.headerBox, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <View style={styles.headerTopRow}>
          <Text style={{ color: palette.muted, fontSize: 12.5, fontWeight: '600' }}>
            {counts.unread > 0 ? `${counts.unread > 99 ? '99+' : counts.unread} belum dibaca` : 'Semua sudah dibaca'}
          </Text>
          {counts.unread > 0 && (
            <Pressable
              onPress={markAllRead}
              disabled={markingAll}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5, opacity: markingAll ? 0.5 : 1 }}
            >
              <CheckCheck size={15} color={palette.violet} />
              <Text style={{ color: palette.violet, fontSize: 12.5, fontWeight: '700' }}>
                {markingAll ? 'Menyimpan...' : 'Tandai semua dibaca'}
              </Text>
            </Pressable>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingTop: 10 }}>
          {visibleTabs.map((t) => {
            const active = filter === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setFilter(t.key)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.violet : palette.elevated,
                    borderColor: active ? palette.violet : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12.5, fontWeight: active ? '700' : '600' }}>
                  {t.label}
                  {t.key === 'unread' && counts.unread > 0 ? ` (${counts.unread > 99 ? '99+' : counts.unread})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {errorMsg && (
        <View style={[styles.errorBanner, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
          <Text style={{ color: palette.danger, fontSize: 13, flex: 1 }}>{errorMsg}</Text>
          <Pressable onPress={() => loadPage(filter, 0, 'initial')}>
            <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 13 }}>Coba lagi</Text>
          </Pressable>
        </View>
      )}

      <FlatList<NotificationItem>
        data={items}
        keyExtractor={(n) => n.id}
        renderItem={renderItem}
        contentInsetAdjustmentBehavior="automatic"
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        onScrollBeginDrag={notifyScrollActive}
        onMomentumScrollBegin={notifyScrollActive}
        onScrollEndDrag={() => notifyScrollIdle(200)}
        onMomentumScrollEnd={() => notifyScrollIdle(180)}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadPage(filter, 0, 'refresh')}
            tintColor={palette.violet}
          />
        }
        onEndReachedThreshold={0.35}
        onEndReached={() => {
          if (hasMore && !loadingMore && !loading) {
            loadPage(filter, nextOffset, 'more');
          }
        }}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator color={palette.violet} style={{ paddingVertical: 16 }} />
          ) : (
            <View style={{ height: 24 }} />
          )
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={palette.violet} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.emptyBox}>
              <Bell size={28} color={palette.muted} />
              <Text style={{ color: palette.muted, fontSize: 14, marginTop: 10 }}>
                {filter === 'unread' ? 'Semua notifikasi sudah dibaca.' : 'Belum ada notifikasi.'}
              </Text>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerBox: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterChip: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  sysIcon: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingTop: 2 },
  unreadDot: { width: 7, height: 7, borderRadius: 4, marginRight: 4 },
  iconAction: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 24 },
});
