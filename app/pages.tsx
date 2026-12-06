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
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { BadgeCheck, Briefcase, ExternalLink, Plus, Search, Settings, Star, Users, X } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Elevation, Radius, useNuvoraTheme } from '@/theme/tokens';
import { BrandPageItem } from '@/types/models';

const DEFAULT_PAGE_CATEGORIES = [
  'Semua',
  'Creator',
  'Brand & Bisnis',
  'Teknologi',
  'Gaming & Esports',
  'Musik & Seni',
  'Edukasi',
  'Hiburan',
  'Kuliner',
  'Komunitas',
  'Media & Berita',
  'Kesehatan & Gaya Hidup',
];

type PageTabKey = 'discover' | 'trending' | 'popular' | 'new' | 'following' | 'managed';

export default function BrandPagesScreen() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [tab, setTab] = useState<PageTabKey>('discover');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Semua');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [categories, setCategories] = useState<string[]>(DEFAULT_PAGE_CATEGORIES);
  const [pages, setPages] = useState<BrandPageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create Page modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newCategory, setNewCategory] = useState('Creator');
  const [newBio, setNewBio] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newCtaLabel, setNewCtaLabel] = useState('');
  const [newCtaUrl, setNewCtaUrl] = useState('');
  const [newAvatar, setNewAvatar] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [creating, setCreating] = useState(false);

  const loadPages = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const params = new URLSearchParams();
        params.set('tab', tab);
        if (query.trim()) params.set('q', query.trim());
        if (category && category !== 'Semua') params.set('category', category);
        if (verifiedOnly) params.set('verified', '1');
        const res = await apiRequest<{ pages?: BrandPageItem[]; categories?: string[] }>(`/pages?${params.toString()}`, { fresh: isRefresh });
        setPages(res.pages || []);
        if (Array.isArray(res.categories) && res.categories.length > 0) {
          setCategories(['Semua', ...res.categories]);
        }
      } catch (err: any) {
        if (isRefresh) Alert.alert('Gagal', err?.message || 'Tidak dapat memuat daftar halaman.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tab, query, category, verifiedOnly]
  );

  useEffect(() => {
    setLoading(true);
    loadPages(false);
  }, [loadPages]);

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Izin Galeri', 'Izinkan akses galeri untuk memilih avatar halaman.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setNewAvatar({
        uri: a.uri,
        name: a.fileName || 'page_avatar.jpg',
        type: a.mimeType || 'image/jpeg',
      });
    }
  };

  const submitCreate = async () => {
    if (newName.trim().length < 2) {
      Alert.alert('Nama Halaman', 'Masukkan nama halaman minimal 2 karakter.');
      return;
    }
    setCreating(true);
    try {
      const fd = new FormData();
      fd.append('name', newName.trim());
      if (newSlug.trim()) fd.append('slug', newSlug.trim().toLowerCase().replace(/[^a-z0-9\-_]/g, ''));
      fd.append('category', newCategory);
      fd.append('bio', newBio.trim());
      if (newContactEmail.trim()) fd.append('contact_email', newContactEmail.trim());
      if (newCtaLabel.trim()) fd.append('cta_label', newCtaLabel.trim());
      if (newCtaUrl.trim()) fd.append('cta_url', newCtaUrl.trim());
      if (newAvatar) fd.append('avatar', newAvatar as any);

      const res = await uploadWithProgress<{ page?: BrandPageItem }>('/pages', fd);
      setCreateOpen(false);
      setNewName('');
      setNewSlug('');
      setNewBio('');
      setNewContactEmail('');
      setNewCtaLabel('');
      setNewCtaUrl('');
      setNewAvatar(null);
      if (res.page?.slug) {
        router.push(`/page/${res.page.slug}` as any);
      } else {
        loadPages(true);
      }
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat membuat halaman.');
    } finally {
      setCreating(false);
    }
  };

  const renderItem = ({ item }: { item: BrandPageItem }) => {
    const coverUri = resolveMediaUrl(item.cover_url);
    const canManage = Boolean(item.can_manage || tab === 'managed' || (userId && item.owner_id === userId));
    return (
      <Pressable
        onPress={() => router.push(`/page/${item.slug}` as any)}
        android_ripple={{ color: palette.ripple }}
        style={({ pressed }) => [
          styles.card,
          palette.mode === 'light' && Elevation.card,
          { backgroundColor: palette.surface, borderColor: palette.border, opacity: pressed ? 0.92 : 1 },
        ]}
      >
        <View style={[styles.coverBox, { backgroundColor: palette.violetSoft }]}>
          {coverUri ? (
            <Image source={{ uri: coverUri }} fadeDuration={0} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          ) : null}
          <View style={styles.catBadge}>
            <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{item.category}</Text>
          </View>
        </View>
        <View style={{ padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar uri={item.avatar_url} name={item.name} size={46} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>
                  {item.name}
                </Text>
                {Boolean(item.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
              </View>
              <Text style={{ color: palette.muted, fontSize: 12 }} numberOfLines={1}>
                /p/{item.slug}
              </Text>
            </View>
            {canManage ? (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  router.push(`/page/${item.slug}?tab=manage` as any);
                }}
                style={[styles.ctaPill, { backgroundColor: palette.violet }]}
              >
                <Settings size={12} color="#FFF" />
                <Text style={{ color: '#FFF', fontSize: 11.5, fontWeight: '800' }}>Kelola</Text>
              </Pressable>
            ) : Boolean(item.cta_label && item.cta_url) ? (
              <View style={[styles.ctaPill, { backgroundColor: palette.violetSoft }]}>
                <ExternalLink size={12} color={palette.violet} />
                <Text style={{ color: palette.violet, fontSize: 11, fontWeight: '700' }}>{item.cta_label}</Text>
              </View>
            ) : null}
          </View>
          {Boolean(item.bio) && (
            <Text style={{ color: palette.muted, fontSize: 13, marginTop: 8, lineHeight: 18 }} numberOfLines={2}>
              {item.bio}
            </Text>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Users size={13} color={palette.muted} />
              <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '600' }}>
                {item.followers_count} pengikut
              </Text>
            </View>
            <Text style={{ color: palette.muted, fontSize: 12 }}>{item.posts_count} post</Text>
            {Number(item.reviews_count || 0) > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Star size={13} color="#F59E0B" />
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
                  {item.avg_rating} ({item.reviews_count})
                </Text>
              </View>
            )}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <View style={[styles.topControls, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <View style={[styles.searchBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
            <Search size={16} color={palette.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Cari halaman kreator atau bisnis..."
              placeholderTextColor={palette.muted}
              style={{ flex: 1, color: palette.text, fontSize: 14, paddingVertical: 8 }}
              returnKeyType="search"
              onSubmitEditing={() => loadPages(true)}
            />
          </View>
          <Pressable
            onPress={() => setCreateOpen(true)}
            android_ripple={{ color: palette.ripple }}
            accessibilityLabel="Buat halaman baru"
            style={[styles.createBtn, { backgroundColor: palette.violet }]}
          >
            <Plus size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>Buat</Text>
          </Pressable>
        </View>

        {/* Discovery & management tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, marginBottom: 10 }}>
          {(
            [
              ['discover', 'Jelajah'],
              ['trending', 'Trending'],
              ['popular', 'Populer'],
              ['new', 'Terbaru'],
              ['following', 'Diikuti'],
              ['managed', 'Halaman Saya'],
            ] as Array<[PageTabKey, string]>
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                onPress={() => setTab(key)}
                style={[
                  styles.segBtn,
                  {
                    backgroundColor: active ? palette.violetSoft : palette.elevated,
                    borderColor: active ? palette.violet : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setVerifiedOnly((v) => !v)}
            style={[
              styles.segBtn,
              {
                backgroundColor: verifiedOnly ? palette.mintSoft : palette.elevated,
                borderColor: verifiedOnly ? palette.mint : palette.border,
                flexDirection: 'row',
                gap: 4,
              },
            ]}
          >
            <BadgeCheck size={13} color={verifiedOnly ? palette.mint : palette.muted} />
            <Text style={{ color: verifiedOnly ? palette.mint : palette.text, fontWeight: '700', fontSize: 12 }}>
              Terverifikasi
            </Text>
          </Pressable>
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {categories.map((cat: string) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: active ? palette.mintSoft : palette.elevated,
                    borderColor: active ? palette.mint : palette.border,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.mint : palette.muted, fontSize: 11.5, fontWeight: '700' }}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && pages.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator color={palette.violet} />
        </View>
      ) : (
        <FlatList<BrandPageItem>
          data={pages}
          keyExtractor={(item: BrandPageItem) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 14, paddingBottom: 36 }}
          initialNumToRender={6}
          maxToRenderPerBatch={5}
          updateCellsBatchingPeriod={50}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={notifyScrollActive}
          onMomentumScrollBegin={notifyScrollActive}
          onScrollEndDrag={() => notifyScrollIdle(220)}
          onMomentumScrollEnd={() => notifyScrollIdle(180)}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadPages(true)} tintColor={palette.violet} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingVertical: 48 }}>
              <Briefcase size={34} color={palette.muted} />
              <Text style={{ color: palette.text, fontWeight: '800', marginTop: 10 }}>Belum Ada Halaman</Text>
              <Text style={{ color: palette.muted, fontSize: 13, marginTop: 4, textAlign: 'center' }}>
                Buat Halaman Kreator, Studio, atau Brand pertama Anda di NUVORA.
              </Text>
            </View>
          }
        />
      )}

      {/* Create Brand Page Modal */}
      <Modal visible={createOpen} animationType="slide" transparent onRequestClose={() => !creating && setCreateOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Buat Halaman Baru</Text>
              <Pressable onPress={() => !creating && setCreateOpen(false)} hitSlop={8}>
                <X size={20} color={palette.muted} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.label, { color: palette.text }]}>Nama Halaman</Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="Mis. KuroFrost Creative Studio"
                placeholderTextColor={palette.muted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
              />

              <Text style={[styles.label, { color: palette.text }]}>Username / URL Halaman (Opsional)</Text>
              <TextInput
                value={newSlug}
                onChangeText={setNewSlug}
                placeholder="mis. kurofrost-studio (jadi /p/kurofrost-studio)"
                placeholderTextColor={palette.muted}
                autoCapitalize="none"
                style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
              />

              <Text style={[styles.label, { color: palette.text }]}>Kategori</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 12 }}>
                {categories.filter((c: string) => c !== 'Semua').map((cat: string) => (
                  <Pressable
                    key={cat}
                    onPress={() => setNewCategory(cat)}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: newCategory === cat ? palette.violetSoft : palette.elevated,
                        borderColor: newCategory === cat ? palette.violet : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: newCategory === cat ? palette.violet : palette.text, fontSize: 12, fontWeight: '700' }}>
                      {cat}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={[styles.label, { color: palette.text }]}>Deskripsi Singkat</Text>
              <TextInput
                value={newBio}
                onChangeText={setNewBio}
                placeholder="Ceritakan tentang brand atau karya Anda..."
                placeholderTextColor={palette.muted}
                multiline
                numberOfLines={3}
                style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border, minHeight: 76, textAlignVertical: 'top' }]}
              />

              <Text style={[styles.label, { color: palette.text }]}>Email Kontak (Opsional)</Text>
              <TextInput
                value={newContactEmail}
                onChangeText={setNewContactEmail}
                placeholder="halo@brandanda.com"
                placeholderTextColor={palette.muted}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
              />

              <Text style={[styles.label, { color: palette.text }]}>Tombol CTA (Opsional)</Text>
              <TextInput
                value={newCtaLabel}
                onChangeText={setNewCtaLabel}
                placeholder="Label (mis. Kunjungi Toko)"
                placeholderTextColor={palette.muted}
                style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
              />
              <TextInput
                value={newCtaUrl}
                onChangeText={setNewCtaUrl}
                placeholder="https://..."
                placeholderTextColor={palette.muted}
                autoCapitalize="none"
                style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
              />

              <Pressable
                onPress={pickAvatar}
                style={[styles.pickBtn, { backgroundColor: palette.elevated, borderColor: palette.border }]}
              >
                {newAvatar ? (
                  <Image source={{ uri: newAvatar.uri }} style={{ width: 36, height: 36, borderRadius: 18 }} />
                ) : (
                  <Briefcase size={18} color={palette.violet} />
                )}
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>
                  {newAvatar ? 'Ganti Avatar Halaman' : 'Pilih Avatar Halaman (Opsional)'}
                </Text>
              </Pressable>

              <Pressable
                onPress={submitCreate}
                disabled={creating}
                style={[styles.submitBtn, { backgroundColor: palette.violet, opacity: creating ? 0.65 : 1 }]}
              >
                {creating ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>Terbitkan Halaman</Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  topControls: { padding: 12, borderBottomWidth: 1 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: Radius.pill, borderWidth: 1 },
  createBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, minHeight: 42, borderRadius: Radius.pill },
  segBtn: { paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  catChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1 },
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden', marginBottom: 14 },
  coverBox: { height: 94, position: 'relative' },
  catBadge: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(15,23,42,0.75)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  ctaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 18, maxHeight: '88%' },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 12 },
  pickBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 14 },
  submitBtn: { minHeight: 48, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
});
