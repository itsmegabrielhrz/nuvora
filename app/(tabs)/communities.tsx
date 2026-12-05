import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Plus, Search, Settings, Users, X } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { CommunityItem } from '@/types/models';

export default function CommunitiesScreen() {
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [items, setItems] = useState<CommunityItem[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('Umum');
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async (q = searchQ) => {
    setLoading(true);
    try {
      const res = await apiRequest<{ communities: CommunityItem[] }>(`/communities?q=${encodeURIComponent(q.trim())}`);
      setItems(res.communities || []);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Gagal memuat daftar grup.');
    } finally {
      setLoading(false);
    }
  }, [searchQ]);

  useEffect(() => {
    load('');
  }, []);

  const toggleJoin = async (id: string) => {
    try {
      await apiRequest(`/communities/${id}/join`, { method: 'POST' });
      load(searchQ);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const createCommunity = async () => {
    if (name.trim().length < 3 || creating) {
      Alert.alert('Nama Grup Pendek', 'Nama grup minimal 3 karakter.');
      return;
    }
    setCreating(true);
    try {
      const res = await apiRequest<{ community: { id: string; slug: string } }>('/communities', {
        method: 'POST',
        body: {
          name: name.trim(),
          description: desc.trim(),
          category: category.trim() || 'Umum',
          privacy,
        },
      });
      setName('');
      setDesc('');
      setPrivacy('public');
      setModalOpen(false);
      await load('');
      if (res.community?.slug) {
        router.push(`/group/${res.community.slug}`);
      }
    } catch (err: any) {
      Alert.alert('Gagal Buat Grup', err?.message || 'Tidak dapat membuat grup.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View style={[styles.searchBarWrap, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <View style={[styles.searchBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          <Search size={15} color={palette.muted} />
          <TextInput
            value={searchQ}
            onChangeText={setSearchQ}
            onSubmitEditing={() => load(searchQ)}
            placeholder="Cari grup NUVORA..."
            placeholderTextColor={palette.muted}
            style={{ flex: 1, color: palette.text, fontSize: 13 }}
          />
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 96 }}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        keyboardShouldPersistTaps="handled"
        onScrollBeginDrag={notifyScrollActive}
        onMomentumScrollBegin={notifyScrollActive}
        onScrollEndDrag={() => notifyScrollIdle(220)}
        onMomentumScrollEnd={() => notifyScrollIdle(180)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(searchQ)} tintColor={palette.violet} />}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={palette.violet} style={{ marginTop: 32 }} />
          ) : (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 32 }}>
              Belum ada grup. Tekan tombol + untuk membuat grup pertama Anda!
            </Text>
          )
        }
        renderItem={({ item }) => {
          const isStaff =
            item.my_status === 'active' &&
            (item.my_role === 'owner' || item.my_role === 'admin' || item.my_role === 'moderator');
          const coverUri = resolveMediaUrl((item as any).cover_url);
          const avatarUri = resolveMediaUrl((item as any).avatar_url);
          return (
            <Pressable
              onPress={() => router.push(`/group/${item.slug}`)}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={[styles.coverStrip, { backgroundColor: palette.violet }]}>
                {coverUri ? <Image source={{ uri: coverUri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
                <View style={[styles.badge, { backgroundColor: 'rgba(17,19,27,0.75)', position: 'absolute', top: 8, right: 10 }]}>
                  <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>
                    {item.privacy === 'private' ? 'PRIVAT' : 'PUBLIK'}
                  </Text>
                </View>
              </View>

              <View style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -30, marginBottom: 8 }}>
                  <View style={{ borderWidth: 3, borderColor: palette.surface, borderRadius: 14, overflow: 'hidden', backgroundColor: palette.surface }}>
                    <Avatar uri={avatarUri} name={item.name} size={46} />
                  </View>
                  <View style={{ flex: 1, paddingTop: 14 }}>
                    <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
                      <Users size={12} color={palette.muted} />
                      <Text style={{ color: palette.muted, fontSize: 11.5 }}>
                        {item.members_count} anggota · {item.category}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={{ color: palette.muted, fontSize: 13, marginBottom: 12 }} numberOfLines={2}>
                  {item.description || 'Grup Komunitas NUVORA'}
                </Text>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    onPress={() => router.push(`/group/${item.slug}`)}
                    style={[styles.btn, { flex: 1, alignItems: 'center', backgroundColor: palette.elevated }]}
                  >
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Buka Grup</Text>
                  </Pressable>

                  {isStaff ? (
                    <Pressable
                      onPress={() => router.push(`/group/${item.slug}?tab=manage`)}
                      style={[styles.btn, { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: palette.violet }]}
                    >
                      <Settings size={13} color="#FFF" />
                      <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Kelola</Text>
                    </Pressable>
                  ) : item.my_status !== 'active' ? (
                    <Pressable
                      onPress={() => toggleJoin(item.id)}
                      style={[styles.btn, { backgroundColor: palette.violet }]}
                    >
                      <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                        {item.my_status === 'pending' ? 'Menunggu' : 'Gabung'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        }}
      />

      <Pressable onPress={() => setModalOpen(true)} style={[styles.fab, { backgroundColor: palette.violet }]}>
        <Plus size={24} color="#FFF" />
      </Pressable>

      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: palette.surface }]}>
            <View style={styles.row}>
              <Text style={[styles.title, { color: palette.text }]}>Buat Grup Baru</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Nama Grup (min 3 karakter)"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 14 }]}
            />
            <TextInput
              value={category}
              onChangeText={setCategory}
              placeholder="Kategori (mis. Gaming, Teknologi, Desain)"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 10 }]}
            />
            <TextInput
              value={desc}
              onChangeText={setDesc}
              multiline
              blurOnSubmit={false}
              placeholder="Deskripsi tentang grup ini..."
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, marginTop: 10, minHeight: 80, textAlignVertical: 'top' }]}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {([
                ['public', 'Publik'],
                ['private', 'Privat (Butuh Persetujuan)'],
              ] as const).map(([pk, pl]) => (
                <Pressable
                  key={pk}
                  onPress={() => setPrivacy(pk)}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 12,
                    alignItems: 'center',
                    backgroundColor: privacy === pk ? palette.violetSoft : palette.elevated,
                    borderWidth: 1,
                    borderColor: privacy === pk ? palette.violet : palette.border,
                  }}
                >
                  <Text style={{ color: privacy === pk ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{pl}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={createCommunity}
              disabled={creating}
              style={[styles.submitBtn, { backgroundColor: palette.violet, opacity: creating ? 0.65 : 1 }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '700' }}>{creating ? 'Membuat Grup...' : 'Buat Grup'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  searchBarWrap: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, height: 38, borderRadius: 99, borderWidth: 1 },
  card: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden', marginBottom: 14 },
  coverStrip: { height: 76, width: '100%', position: 'relative' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '800' },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: Radius.pill },
  btn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill },
  fab: { position: 'absolute', right: 20, bottom: 20, width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', elevation: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 30 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  submitBtn: { marginTop: 16, borderRadius: Radius.pill, paddingVertical: 13, alignItems: 'center' },
});
