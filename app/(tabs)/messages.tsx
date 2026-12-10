import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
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
import { useFocusEffect, useRouter } from 'expo-router';
import { BadgeCheck, BellOff, Pin, Plus, Search, Sparkles, Trash2, Users, X } from 'lucide-react-native';
import { apiRequest, getCachedApiResponse } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { StyledName } from '@/components/StyledName';
import { isListScrolling, notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Radius, ThemePalette, useNuvoraTheme } from '@/theme/tokens';
import { ConversationItem } from '@/types/models';

type InboxFilter = 'all' | 'unread' | 'friends' | 'groups' | 'requests' | 'archived';

const ConversationRow = React.memo(function ConversationRow({
  item,
  filter,
  palette,
  onOpen,
  onDelete,
  onRespond,
}: {
  item: ConversationItem;
  filter: InboxFilter;
  palette: ThemePalette;
  onOpen: (id: string) => void;
  onDelete: (conv: ConversationItem) => void;
  onRespond: (convId: string, decision: 'accept' | 'decline') => void;
}) {
  const peerVerified = item.type !== 'group' && (item.peer?.is_verified === true || Number(item.peer?.is_verified) === 1);
  return (
    <View style={[styles.row, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Pressable
        onPress={() => onOpen(item.id)}
        onLongPress={() => onDelete(item)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}
      >
        <View style={{ position: 'relative' }}>
          <Avatar uri={item.type === 'group' ? item.avatar_url : item.peer?.avatar_url} name={item.display_title} size={44} />
          {Boolean(item.peer?.is_online) && <View style={[styles.onlineDot, { borderColor: palette.surface }]} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <StyledName
              name={item.display_title}
              nameColor={item.peer?.name_color}
              nameGradient={item.peer?.name_gradient}
              nameFont={item.peer?.name_font}
              nameEffect={item.peer?.name_effect}
              fallbackColor={palette.text}
              fontSize={15}
              fontWeight="700"
            />
            {peerVerified && <BadgeCheck size={14} color={palette.mint} />}
            {Boolean(item.is_pinned) && <Pin size={12} color={palette.violet} />}
            {Boolean(item.is_muted) && <BellOff size={12} color={palette.muted} />}
          </View>
          <Text style={{ color: palette.muted, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
            {item.last_body || 'Tap untuk mulai mengobrol'}
          </Text>
          {filter === 'requests' && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Pressable onPress={() => onRespond(item.id, 'accept')} style={[styles.reqBtn, { backgroundColor: palette.violet }]}>
                <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>Terima</Text>
              </Pressable>
              <Pressable onPress={() => onRespond(item.id, 'decline')} style={[styles.reqBtn, { backgroundColor: palette.dangerSoft }]}>
                <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>Tolak</Text>
              </Pressable>
            </View>
          )}
        </View>
        {item.unread_count > 0 && (
          <View style={[styles.badge, { backgroundColor: palette.violet }]}>
            <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{item.unread_count}</Text>
          </View>
        )}
      </Pressable>
      <Pressable onPress={() => onDelete(item)} style={{ padding: 8 }} accessibilityLabel="Hapus chat">
        <Trash2 size={17} color={palette.danger} />
      </Pressable>
    </View>
  );
});

function convFingerprint(list: ConversationItem[]): string {
  return list.map((c) => `${c.id}|${c.last_body || ''}|${c.unread_count || 0}|${c.is_pinned || 0}|${c.peer?.is_online || 0}`).join(';');
}

export default function MessagesScreen() {
  const theme = useAppStore((s) => s.theme);
  const refreshMe = useAppStore((s) => s.refreshMe);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const initCached = getCachedApiResponse<{ conversations?: ConversationItem[]; requests_count?: number }>('/messages?filter=all&q=');
  const [items, setItems] = useState<ConversationItem[]>(() => initCached?.conversations || []);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [searchQ, setSearchQ] = useState('');
  const [reqCount, setReqCount] = useState(() => initCached?.requests_count || 0);
  const [loading, setLoading] = useState(!initCached);
  const lastFpRef = useRef<string>(convFingerprint(initCached?.conversations || []));

  // Create Group Modal
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  const load = useCallback(
    async (f: InboxFilter = filter, q: string = searchQ, silent = false) => {
      const path = `/messages?filter=${encodeURIComponent(f)}&q=${encodeURIComponent(q.trim())}`;
      if (!silent) {
        const cached = getCachedApiResponse<{ conversations?: ConversationItem[]; requests_count?: number }>(path);
        if (cached) {
          const list = cached.conversations || [];
          lastFpRef.current = convFingerprint(list);
          setItems(list);
          setReqCount(cached.requests_count || 0);
          setLoading(false);
        } else {
          setLoading(true);
        }
      }
      try {
        const res = await apiRequest<{ conversations: ConversationItem[]; requests_count?: number }>(path, { fresh: true });
        const nextList = res.conversations || [];
        const nextFp = convFingerprint(nextList);
        // Skip React reconciliation entirely when silent poll returned unchanged conversations
        if (!silent || nextFp !== lastFpRef.current) {
          lastFpRef.current = nextFp;
          setItems(nextList);
        }
        setReqCount((prev) => (prev === (res.requests_count || 0) ? prev : res.requests_count || 0));
      } catch {
        // Quietly ignore transient poll error
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [filter, searchQ]
  );

  useEffect(() => {
    load(filter, searchQ, false);
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      load(filter, searchQ, true);
      const timer = setInterval(() => {
        if (AppState.currentState === 'active' && !isListScrolling()) {
          load(filter, searchQ, true);
        }
      }, 4500);
      return () => clearInterval(timer);
    }, [filter, load, searchQ])
  );

  const handleCreateGroup = useCallback(async () => {
    if (!groupTitle.trim() || creatingGroup) return;
    setCreatingGroup(true);
    try {
      const res = await apiRequest<{ conversation_id: string }>('/messages/group', {
        method: 'POST',
        body: { title: groupTitle.trim(), description: groupDesc.trim(), member_ids: [] },
      });
      setGroupTitle('');
      setGroupDesc('');
      setGroupOpen(false);
      router.push(`/chat/${res.conversation_id}`);
    } catch (err: any) {
      Alert.alert('Gagal Buat Grup', err?.message || 'Tidak dapat membuat grup.');
    } finally {
      setCreatingGroup(false);
    }
  }, [creatingGroup, groupDesc, groupTitle, router]);

  const openChat = useCallback(
    (convId: string) => {
      router.push(`/chat/${convId}`);
    },
    [router]
  );

  const respondRequest = useCallback(
    async (convId: string, decision: 'accept' | 'decline') => {
      try {
        await apiRequest(`/messages/${convId}/request`, { method: 'POST', body: { decision } });
        load(filter, searchQ);
      } catch (err: any) {
        Alert.alert('Error', err?.message);
      }
    },
    [filter, load, searchQ]
  );

  const deleteSingleChat = useCallback(
    (conv: ConversationItem) => {
      Alert.alert('Hapus Chat', `Hapus percakapan dengan ${conv.display_title}?`, [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(`/messages/${conv.id}/delete-chat`, { method: 'POST' });
              setItems((prev) => {
                const next = prev.filter((c) => c.id !== conv.id);
                lastFpRef.current = convFingerprint(next);
                return next;
              });
              refreshMe().catch(() => {});
            } catch (err: any) {
              Alert.alert('Error', err?.message || 'Gagal menghapus chat.');
            }
          },
        },
      ]);
    },
    [refreshMe]
  );

  const deleteAllChats = useCallback(() => {
    if (items.length === 0) return;
    Alert.alert('Hapus Semua Chat', 'Hapus SEMUA percakapan dari daftar pesan Anda?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus Semua',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest('/messages/delete-all', { method: 'POST' });
            lastFpRef.current = '';
            setItems([]);
            refreshMe().catch(() => {});
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Gagal menghapus semua chat.');
          }
        },
      },
    ]);
  }, [items.length, refreshMe]);

  const filters = useMemo<Array<{ key: InboxFilter; label: string }>>(
    () => [
      { key: 'all', label: 'Semua' },
      { key: 'unread', label: 'Belum Dibaca' },
      { key: 'friends', label: 'Teman' },
      { key: 'groups', label: 'Grup' },
      { key: 'requests', label: reqCount > 0 ? `Permintaan (${reqCount})` : 'Permintaan' },
      { key: 'archived', label: 'Arsip' },
    ],
    [reqCount]
  );

  const showCurhatPin =
    (filter === 'all' || filter === 'unread' || filter === 'friends') &&
    (!searchQ.trim() || /teman|cerita|curhat|bot|gemini|ai/i.test(searchQ.trim()));

  const keyExtractor = useCallback((c: ConversationItem) => c.id, []);
  const handleScrollEndDrag = useCallback(() => notifyScrollIdle(220), []);
  const handleMomentumEnd = useCallback(() => notifyScrollIdle(180), []);
  const handleRefresh = useCallback(() => load(filter, searchQ), [filter, load, searchQ]);

  const renderItem = useCallback(
    ({ item }: { item: ConversationItem }) => (
      <ConversationRow
        item={item}
        filter={filter}
        palette={palette}
        onOpen={openChat}
        onDelete={deleteSingleChat}
        onRespond={respondRequest}
      />
    ),
    [deleteSingleChat, filter, openChat, palette, respondRequest]
  );

  const listHeader = useMemo(
    () =>
      showCurhatPin ? (
        <Pressable
          onPress={() => router.push('/curhat' as any)}
          accessibilityRole="button"
          accessibilityLabel="Buka Bot Curhat Teman Cerita"
          style={({ pressed }) => [
            styles.row,
            styles.curhatPinRow,
            {
              backgroundColor: palette.surface,
              borderColor: palette.violet + '55',
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <View style={{ position: 'relative' }}>
            <View style={[styles.curhatAvatar, { backgroundColor: palette.violetSoft, borderColor: palette.violet + '66' }]}>
              <Sparkles size={20} color={palette.violet} />
            </View>
            <View style={[styles.onlineDot, { borderColor: palette.surface }]} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>Teman Cerita</Text>
              <View style={[styles.curhatPill, { backgroundColor: palette.violetSoft, borderColor: palette.violet + '55' }]}>
                <Text style={{ color: palette.violet, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 }}>BOT CURHAT</Text>
              </View>
              <Pin size={12} color={palette.violet} />
            </View>
            <Text style={{ color: palette.muted, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
              Ruang curhat hangat &amp; suportif · Gemini AI
            </Text>
          </View>
        </Pressable>
      ) : null,
    [palette, router, showCurhatPin]
  );

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View style={[styles.headWrap, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[styles.searchBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
            <Search size={15} color={palette.muted} />
            <TextInput
              value={searchQ}
              onChangeText={setSearchQ}
              onSubmitEditing={handleRefresh}
              placeholder="Cari percakapan..."
              placeholderTextColor={palette.muted}
              style={{ flex: 1, color: palette.text, fontSize: 13 }}
            />
          </View>
          <Pressable onPress={() => setGroupOpen(true)} style={[styles.newGrpBtn, { backgroundColor: palette.violet }]}>
            <Plus size={15} color="#FFF" />
            <Users size={15} color="#FFF" />
          </Pressable>
          {items.length > 0 && (
            <Pressable onPress={deleteAllChats} style={[styles.newGrpBtn, { backgroundColor: palette.dangerSoft }]}>
              <Trash2 size={15} color={palette.danger} />
            </Pressable>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 10 }}>
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? palette.violetSoft : palette.elevated,
                    borderColor: active ? palette.violet : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.violet : palette.muted, fontWeight: '700', fontSize: 12 }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList<ConversationItem>
        data={items}
        keyExtractor={keyExtractor}
        contentContainerStyle={{ padding: 14, paddingBottom: 36 }}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={40}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={notifyScrollActive}
        onMomentumScrollBegin={notifyScrollActive}
        onScrollEndDrag={handleScrollEndDrag}
        onMomentumScrollEnd={handleMomentumEnd}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={handleRefresh} tintColor={palette.violet} />}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={palette.violet} style={{ marginTop: 32 }} />
          ) : (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 36 }}>
              {filter === 'requests'
                ? 'Tidak ada permintaan pesan.'
                : filter === 'archived'
                  ? 'Belum ada percakapan diarsipkan.'
                  : 'Belum ada percakapan. Cari teman di Explore atau buat Grup baru!'}
            </Text>
          )
        }
        renderItem={renderItem}
      />

      {/* Conditionally mount Create Group Modal only when open (zero wasted Android Dialog hierarchy) */}
      {groupOpen && (
        <Modal visible animationType="slide" transparent onRequestClose={() => setGroupOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setGroupOpen(false)}>
            <Pressable style={[styles.sheet, { backgroundColor: palette.surface }]} onPress={() => {}}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Buat Grup NUVORA</Text>
                <Pressable onPress={() => setGroupOpen(false)}>
                  <X size={20} color={palette.muted} />
                </Pressable>
              </View>
              <TextInput
                value={groupTitle}
                onChangeText={setGroupTitle}
                placeholder="Nama Grup (mis. Komunitas Kreator)"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
              />
              <TextInput
                value={groupDesc}
                onChangeText={setGroupDesc}
                placeholder="Deskripsi singkat (opsional)"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border, marginTop: 10 }]}
              />
              <Pressable
                onPress={handleCreateGroup}
                disabled={creatingGroup || !groupTitle.trim()}
                style={[styles.createBtn, { backgroundColor: palette.violet, opacity: creatingGroup || !groupTitle.trim() ? 0.55 : 1 }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '800' }}>{creatingGroup ? 'Membuat...' : 'Buat Grup'}</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headWrap: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, height: 38, borderRadius: 99, borderWidth: 1 },
  newGrpBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, height: 38, paddingHorizontal: 11, borderRadius: 99 },
  filterPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: Radius.lg, borderWidth: 1, marginBottom: 10 },
  curhatPinRow: { gap: 12 },
  curhatAvatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  curhatPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, borderWidth: 1 },
  onlineDot: { position: 'absolute', right: 0, bottom: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: '#22C55E', borderWidth: 2 },
  reqBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 99 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.72)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  createBtn: { marginTop: 14, borderRadius: 99, paddingVertical: 13, alignItems: 'center' },
});
