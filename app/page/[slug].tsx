import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  BadgeCheck,
  BarChart3,
  Calendar,
  Camera,
  Clock,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  ThumbsUp,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import {
  BrandPageAdmin,
  BrandPageCatalogItem,
  BrandPageEvent,
  BrandPageItem,
  BrandPageReview,
  PostItem,
} from '@/types/models';

type PageDetailTab = 'posts' | 'about' | 'events' | 'catalog' | 'reviews' | 'insights' | 'manage';
const TEAM_ROLES = ['admin', 'editor', 'moderator', 'analyst', 'advertiser', 'support'] as const;

export default function BrandPageDetailScreen() {
  const { slug, tab: initialTabParam } = useLocalSearchParams<{ slug: string; tab?: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const currentUserId = useAppStore((s) => s.user?.id ?? null);
  const palette = useNuvoraTheme(theme);

  const [page, setPage] = useState<BrandPageItem | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [events, setEvents] = useState<BrandPageEvent[]>([]);
  const [catalog, setCatalog] = useState<BrandPageCatalogItem[]>([]);
  const [reviews, setReviews] = useState<BrandPageReview[]>([]);
  const [similarPages, setSimilarPages] = useState<BrandPageItem[]>([]);
  const [admins, setAdmins] = useState<BrandPageAdmin[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [insights, setInsights] = useState<Record<string, any> | null>(null);
  const [tab, setTab] = useState<PageDetailTab>(
    initialTabParam === 'manage' ? 'manage' : 'posts'
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [postText, setPostText] = useState('');
  const [posting, setPosting] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);

  // Review composer
  const [rating, setRating] = useState(5);
  const [recommend, setRecommend] = useState(true);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Quick create Event (manager)
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  // Quick create Catalog item (manager)
  const [itemTitle, setItemTitle] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemType, setItemType] = useState<'product' | 'service'>('product');
  const [savingItem, setSavingItem] = useState(false);

  // Kelola Halaman (Manage Settings / Team / Verify / Delete)
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editHours, setEditHours] = useState('');
  const [editCtaLabel, setEditCtaLabel] = useState('');
  const [editCtaUrl, setEditCtaUrl] = useState('');
  const [editVisibility, setEditVisibility] = useState<'public' | 'unlisted' | 'unpublished'>('public');
  const [editMessaging, setEditMessaging] = useState(true);
  const [editReviews, setEditReviews] = useState(true);
  const [editWelcomeMsg, setEditWelcomeMsg] = useState('');
  const [pickedAvatar, setPickedAvatar] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [pickedCover, setPickedCover] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Team management
  const [teamUsername, setTeamUsername] = useState('');
  const [teamRole, setTeamRole] = useState<string>('editor');
  const [addingTeam, setAddingTeam] = useState(false);

  // Verification request
  const [verifyTier, setVerifyTier] = useState<'creator' | 'business' | 'organization'>('creator');
  const [verifyNote, setVerifyNote] = useState('');
  const [submittingVerify, setSubmittingVerify] = useState(false);

  const hydrateManageForm = useCallback((pg: BrandPageItem) => {
    setEditName(pg.name || '');
    setEditSlug(pg.slug || '');
    setEditCategory(pg.category || 'Creator');
    setEditBio(pg.bio || '');
    setEditWebsite(pg.website || '');
    setEditEmail(pg.contact_email || '');
    setEditPhone(pg.contact_phone || '');
    setEditAddress(pg.address || '');
    setEditHours(pg.operating_hours || '');
    setEditCtaLabel(pg.cta_label || '');
    setEditCtaUrl(pg.cta_url || '');
    setEditVisibility((pg.visibility as any) || 'public');
    setEditMessaging(pg.messaging_enabled !== 0 && pg.messaging_enabled !== false);
    setEditReviews(pg.reviews_enabled !== 0 && pg.reviews_enabled !== false);
    setEditWelcomeMsg(pg.welcome_message || '');
    setPickedAvatar(null);
    setPickedCover(null);
  }, []);

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (!slug) return;
      if (isRefresh) setRefreshing(true);
      try {
        const res = await apiRequest<{
          page: BrandPageItem;
          posts: PostItem[];
          events?: BrandPageEvent[];
          catalog?: BrandPageCatalogItem[];
          reviews: BrandPageReview[];
          similar_pages?: BrandPageItem[];
          admins?: BrandPageAdmin[];
          categories?: string[];
          insights?: Record<string, any> | null;
        }>(`/pages/${encodeURIComponent(slug)}`, { fresh: isRefresh || initialTabParam === 'manage' });
        setPage(res.page);
        setPosts(res.posts || []);
        setEvents(res.events || []);
        setCatalog(res.catalog || []);
        setReviews(res.reviews || []);
        setSimilarPages(res.similar_pages || []);
        setAdmins(res.admins || []);
        if (Array.isArray(res.categories)) setCategories(res.categories);
        setInsights(res.insights || null);
        hydrateManageForm(res.page);
        navigation.setOptions({ title: res.page.name });
      } catch (err: any) {
        Alert.alert('Tidak Ditemukan', err?.message || 'Halaman tidak tersedia.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [slug, navigation, hydrateManageForm, initialTabParam]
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

  const openPageChat = async () => {
    if (!page || openingChat) return;
    setOpeningChat(true);
    try {
      const res = await apiRequest<{ conversation_id?: string }>(`/pages/${page.id}/message`, { method: 'POST' });
      if (res.conversation_id) {
        router.push(`/chat/${res.conversation_id}` as any);
      }
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat membuka percakapan halaman.');
    } finally {
      setOpeningChat(false);
    }
  };

  const sharePage = async () => {
    if (!page) return;
    try {
      await Share.share({
        message: `Lihat halaman ${page.name} di NUVORA: https://mierunai.dev/p/${page.slug}`,
      });
    } catch {}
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
        body: { rating, recommend, review_text: reviewText.trim() },
      });
      setReviewText('');
      loadDetail(true);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat mengirim ulasan.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const toggleRsvp = async (eventId: string, status: 'going' | 'interested') => {
    try {
      const res = await apiRequest<{ my_status?: 'going' | 'interested' | null; my_rsvp?: 'going' | 'interested' | null; going_count: number; interested_count: number }>(
        `/pages/events/${eventId}/rsvp`,
        { method: 'POST', body: { status } }
      );
      const nextStatus = res.my_status !== undefined ? res.my_status : (res.my_rsvp ?? null);
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === eventId
            ? {
                ...ev,
                my_rsvp: nextStatus,
                going_count: res.going_count,
                interested_count: res.interested_count,
              }
            : ev
        )
      );
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat memperbarui RSVP.');
    }
  };

  const createQuickEvent = async () => {
    if (!page || !eventTitle.trim()) {
      Alert.alert('Acara', 'Masukkan judul acara.');
      return;
    }
    setSavingEvent(true);
    try {
      await apiRequest(`/pages/${page.id}/events`, {
        method: 'POST',
        body: {
          title: eventTitle.trim(),
          starts_at: eventDate.trim() || new Date(Date.now() + 86400000).toISOString().slice(0, 16).replace('T', ' '),
          location: eventLocation.trim(),
        },
      });
      setEventTitle('');
      setEventDate('');
      setEventLocation('');
      loadDetail(true);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat membuat acara.');
    } finally {
      setSavingEvent(false);
    }
  };

  const createQuickCatalogItem = async () => {
    if (!page || !itemTitle.trim()) {
      Alert.alert('Katalog', 'Masukkan nama produk atau layanan.');
      return;
    }
    setSavingItem(true);
    try {
      await apiRequest(`/pages/${page.id}/catalog`, {
        method: 'POST',
        body: {
          title: itemTitle.trim(),
          item_type: itemType,
          price_idr: parseInt(itemPrice.replace(/[^0-9]/g, ''), 10) || 0,
        },
      });
      setItemTitle('');
      setItemPrice('');
      loadDetail(true);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menambah item katalog.');
    } finally {
      setSavingItem(false);
    }
  };

  const pickImage = async (kind: 'avatar' | 'cover') => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Izin Galeri', 'Izinkan akses galeri untuk memilih gambar.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      allowsEditing: true,
      aspect: kind === 'avatar' ? [1, 1] : [16, 9],
    });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      const file = {
        uri: a.uri,
        name: a.fileName || `page_${kind}.jpg`,
        type: a.mimeType || 'image/jpeg',
      };
      if (kind === 'avatar') setPickedAvatar(file);
      else setPickedCover(file);
    }
  };

  const savePageSettings = async () => {
    if (!page) return;
    if (editName.trim().length < 2) {
      Alert.alert('Nama Halaman', 'Nama halaman minimal 2 karakter.');
      return;
    }
    setSavingSettings(true);
    try {
      let res: { ok?: boolean; slug?: string };
      if (pickedAvatar || pickedCover) {
        const fd = new FormData();
        fd.append('name', editName.trim());
        fd.append('slug', editSlug.trim().toLowerCase().replace(/[^a-z0-9\-_]/g, ''));
        fd.append('category', editCategory.trim());
        fd.append('bio', editBio.trim());
        fd.append('website', editWebsite.trim());
        fd.append('contact_email', editEmail.trim());
        fd.append('contact_phone', editPhone.trim());
        fd.append('address', editAddress.trim());
        fd.append('operating_hours', editHours.trim());
        fd.append('cta_label', editCtaLabel.trim());
        fd.append('cta_url', editCtaUrl.trim());
        fd.append('visibility', editVisibility);
        fd.append('messaging_enabled', editMessaging ? '1' : '0');
        fd.append('reviews_enabled', editReviews ? '1' : '0');
        fd.append('welcome_message', editWelcomeMsg.trim());
        if (pickedAvatar) fd.append('avatar', pickedAvatar as any);
        if (pickedCover) fd.append('cover', pickedCover as any);
        res = await uploadWithProgress<{ ok?: boolean; slug?: string }>(`/pages/${page.id}/settings`, fd);
      } else {
        res = await apiRequest<{ ok?: boolean; slug?: string }>(`/pages/${page.id}/settings`, {
          method: 'POST',
          body: {
            name: editName.trim(),
            slug: editSlug.trim().toLowerCase().replace(/[^a-z0-9\-_]/g, ''),
            category: editCategory.trim(),
            bio: editBio.trim(),
            website: editWebsite.trim(),
            contact_email: editEmail.trim(),
            contact_phone: editPhone.trim(),
            address: editAddress.trim(),
            operating_hours: editHours.trim(),
            cta_label: editCtaLabel.trim(),
            cta_url: editCtaUrl.trim(),
            visibility: editVisibility,
            messaging_enabled: editMessaging ? 1 : 0,
            reviews_enabled: editReviews ? 1 : 0,
            welcome_message: editWelcomeMsg.trim(),
          },
        });
      }
      Alert.alert('Tersimpan', 'Pengaturan halaman berhasil diperbarui.');
      if (res.slug && res.slug !== page.slug) {
        router.replace(`/page/${res.slug}?tab=manage` as any);
      } else {
        loadDetail(true);
      }
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menyimpan pengaturan halaman.');
    } finally {
      setSavingSettings(false);
    }
  };

  const addTeamMember = async () => {
    if (!page || !teamUsername.trim()) {
      Alert.alert('Tim Halaman', 'Masukkan username anggota tim.');
      return;
    }
    setAddingTeam(true);
    try {
      await apiRequest(`/pages/${page.id}/team/add`, {
        method: 'POST',
        body: { username: teamUsername.trim().replace(/^@/, ''), role: teamRole },
      });
      setTeamUsername('');
      Alert.alert('Berhasil', 'Anggota tim ditambahkan ke halaman.');
      loadDetail(true);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menambah anggota tim.');
    } finally {
      setAddingTeam(false);
    }
  };

  const removeTeamMember = (member: BrandPageAdmin) => {
    if (!page) return;
    Alert.alert('Hapus Anggota Tim', `Hapus @${member.username} (${member.role}) dari tim halaman?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/pages/${page.id}/team/remove`, {
              method: 'POST',
              body: { user_id: member.user_id },
            });
            loadDetail(true);
          } catch (err: any) {
            Alert.alert('Gagal', err?.message || 'Tidak dapat menghapus anggota tim.');
          }
        },
      },
    ]);
  };

  const submitVerify = async () => {
    if (!page) return;
    setSubmittingVerify(true);
    try {
      await apiRequest(`/pages/${page.id}/verify-request`, {
        method: 'POST',
        body: { tier: verifyTier, note: verifyNote.trim() },
      });
      setVerifyNote('');
      Alert.alert('Terkirim', 'Permohonan verifikasi halaman telah dikirim ke Admin NUVORA.');
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat mengirim permohonan verifikasi.');
    } finally {
      setSubmittingVerify(false);
    }
  };

  const confirmDeletePage = () => {
    if (!page) return;
    Alert.alert(
      'Hapus Halaman Permanen',
      `Yakin ingin menghapus halaman "${page.name}"? Semua postingan, acara, katalog, dan ulasan halaman ini akan dihapus permanen.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Halaman',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest(`/pages/${page.id}/delete`, { method: 'POST' });
              Alert.alert('Dihapus', 'Halaman berhasil dihapus.');
              router.replace('/pages' as any);
            } catch (err: any) {
              Alert.alert('Gagal', err?.message || 'Tidak dapat menghapus halaman.');
            }
          },
        },
      ]
    );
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
  const allowMsg = page.messaging_enabled !== 0 && page.messaging_enabled !== false;
  const isOwner = Boolean(currentUserId && page.owner_id === currentUserId) || page.my_role === 'owner';
  const canEditSettings = isOwner || page.my_role === 'admin';

  const tabs: Array<[PageDetailTab, string]> = [
    ['posts', 'Postingan'],
    ['about', 'Tentang'],
    ['events', `Acara (${events.length})`],
    ['catalog', `Produk (${catalog.length})`],
    ['reviews', `Ulasan (${reviews.length})`],
  ];
  if (insights) {
    tabs.push(['insights', 'Insight']);
  }
  if (page.can_manage) {
    tabs.push(['manage', 'Kelola']);
  }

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
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', flex: 1, marginLeft: 10 }}>
              {Boolean(page.can_manage) && (
                <Pressable
                  onPress={() => setTab('manage')}
                  style={[styles.actionBtn, { backgroundColor: tab === 'manage' ? palette.violet : palette.violetSoft }]}
                >
                  <Settings size={14} color={tab === 'manage' ? '#FFF' : palette.violet} />
                  <Text style={{ color: tab === 'manage' ? '#FFF' : palette.violet, fontWeight: '800', fontSize: 12.5 }}>
                    Kelola
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={toggleFollow}
                style={[styles.actionBtn, { backgroundColor: page.is_following ? palette.elevated : palette.violet }]}
              >
                <Text style={{ color: page.is_following ? palette.text : '#FFF', fontWeight: '800', fontSize: 12.5 }}>
                  {page.is_following ? 'Mengikuti' : 'Ikuti'}
                </Text>
              </Pressable>
              {allowMsg && (
                <Pressable
                  onPress={openPageChat}
                  disabled={openingChat}
                  style={[styles.actionBtn, { backgroundColor: palette.elevated }]}
                >
                  <MessageCircle size={14} color={palette.text} />
                  <Text style={{ color: palette.text, fontWeight: '800', fontSize: 12.5 }}>
                    {openingChat ? '...' : 'Pesan'}
                  </Text>
                </Pressable>
              )}
              <Pressable onPress={sharePage} style={[styles.iconBtn, { backgroundColor: palette.elevated }]}>
                <Share2 size={15} color={palette.text} />
              </Pressable>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 20 }}>{page.name}</Text>
            {Boolean(page.is_verified) && <BadgeCheck size={18} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontSize: 13, marginTop: 2 }}>
            {page.category} · /p/{page.slug} · {page.followers_count} pengikut · {page.posts_count} post
          </Text>
          {Boolean(page.bio) && (
            <Text style={{ color: palette.text, fontSize: 14, marginTop: 8, lineHeight: 20 }}>{page.bio}</Text>
          )}
          {Boolean(page.cta_label && page.cta_url) && (
            <Pressable
              onPress={() => page.cta_url && Linking.openURL(page.cta_url).catch(() => {})}
              style={[styles.actionBtn, { backgroundColor: palette.mintSoft, alignSelf: 'flex-start', marginTop: 10 }]}
            >
              <ExternalLink size={14} color={palette.mint} />
              <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 13 }}>{page.cta_label}</Text>
            </Pressable>
          )}

          {/* Horizontal Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, marginTop: 14 }}>
            {tabs.map(([key, label]) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  style={[styles.tabBtn, { backgroundColor: active ? palette.violetSoft : palette.elevated }]}
                >
                  <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '700', fontSize: 12.5 }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>

      <View style={{ padding: 14 }}>
        {/* POSTS TAB */}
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

        {/* ABOUT TAB */}
        {tab === 'about' && (
          <>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Informasi Halaman</Text>
              {Boolean(page.bio) && (
                <Text style={{ color: palette.text, fontSize: 13.5, lineHeight: 20, marginBottom: 12 }}>{page.bio}</Text>
              )}
              {Boolean(page.website) && (
                <Pressable onPress={() => page.website && Linking.openURL(page.website).catch(() => {})} style={styles.infoRow}>
                  <Globe size={16} color={palette.violet} />
                  <Text style={{ color: palette.violet, fontSize: 13.5, flex: 1 }}>{page.website}</Text>
                </Pressable>
              )}
              {Boolean(page.contact_email) && (
                <View style={styles.infoRow}>
                  <Mail size={16} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 13.5, flex: 1 }}>{page.contact_email}</Text>
                </View>
              )}
              {Boolean(page.contact_phone) && (
                <View style={styles.infoRow}>
                  <Phone size={16} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 13.5, flex: 1 }}>{page.contact_phone}</Text>
                </View>
              )}
              {Boolean(page.address) && (
                <View style={styles.infoRow}>
                  <MapPin size={16} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 13.5, flex: 1 }}>{page.address}</Text>
                </View>
              )}
              {Boolean(page.operating_hours) && (
                <View style={styles.infoRow}>
                  <Clock size={16} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 13.5, flex: 1 }}>{page.operating_hours}</Text>
                </View>
              )}
              {!page.website && !page.contact_email && !page.contact_phone && !page.address && !page.operating_hours && (
                <Text style={{ color: palette.muted, fontSize: 13 }}>Belum ada detail kontak tambahan.</Text>
              )}
            </View>

            {similarPages.length > 0 && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Halaman Serupa</Text>
                {similarPages.map((sp) => (
                  <Pressable
                    key={sp.id}
                    onPress={() => router.push(`/page/${sp.slug}` as any)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}
                  >
                    <Avatar uri={sp.avatar_url} name={sp.name} size={38} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>{sp.name}</Text>
                        {Boolean(sp.is_verified) && <BadgeCheck size={14} color={palette.mint} />}
                      </View>
                      <Text style={{ color: palette.muted, fontSize: 12 }}>{sp.followers_count} pengikut</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}

        {/* EVENTS TAB */}
        {tab === 'events' && (
          <>
            {Boolean(page.can_manage) && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '800', marginBottom: 8 }}>Buat Acara Baru</Text>
                <TextInput
                  value={eventTitle}
                  onChangeText={setEventTitle}
                  placeholder="Judul acara..."
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />
                <TextInput
                  value={eventDate}
                  onChangeText={setEventDate}
                  placeholder="Tanggal & jam (YYYY-MM-DD HH:MM)"
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />
                <TextInput
                  value={eventLocation}
                  onChangeText={setEventLocation}
                  placeholder="Lokasi atau link online (opsional)"
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />
                <Pressable
                  onPress={createQuickEvent}
                  disabled={savingEvent}
                  style={[styles.actionBtn, { backgroundColor: palette.violet, alignSelf: 'flex-end' }]}
                >
                  <Plus size={14} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>
                    {savingEvent ? 'Menyimpan...' : 'Buat Acara'}
                  </Text>
                </Pressable>
              </View>
            )}
            {events.length === 0 ? (
              <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 24 }}>Belum ada acara dijadwalkan.</Text>
            ) : (
              events.map((ev) => (
                <View key={ev.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Calendar size={15} color={palette.violet} />
                    <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 12 }}>{ev.starts_at}</Text>
                  </View>
                  <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>{ev.title}</Text>
                  {Boolean(ev.location) && (
                    <Text style={{ color: palette.muted, fontSize: 12.5, marginTop: 4 }}>{ev.location}</Text>
                  )}
                  {Boolean(ev.description) && (
                    <Text style={{ color: palette.text, fontSize: 13, marginTop: 6 }}>{ev.description}</Text>
                  )}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <Pressable
                      onPress={() => toggleRsvp(ev.id, 'going')}
                      style={[
                        styles.rsvpBtn,
                        {
                          backgroundColor: ev.my_rsvp === 'going' ? palette.violet : palette.elevated,
                          borderColor: ev.my_rsvp === 'going' ? palette.violet : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: ev.my_rsvp === 'going' ? '#FFF' : palette.text, fontWeight: '700', fontSize: 12 }}>
                        Hadir ({ev.going_count})
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => toggleRsvp(ev.id, 'interested')}
                      style={[
                        styles.rsvpBtn,
                        {
                          backgroundColor: ev.my_rsvp === 'interested' ? palette.mintSoft : palette.elevated,
                          borderColor: ev.my_rsvp === 'interested' ? palette.mint : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: ev.my_rsvp === 'interested' ? palette.mint : palette.text, fontWeight: '700', fontSize: 12 }}>
                        Tertarik ({ev.interested_count})
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {/* CATALOG TAB */}
        {tab === 'catalog' && (
          <>
            {Boolean(page.can_manage) && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '800', marginBottom: 8 }}>Tambah Produk / Layanan</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  {(['product', 'service'] as const).map((t) => (
                    <Pressable
                      key={t}
                      onPress={() => setItemType(t)}
                      style={[
                        styles.rsvpBtn,
                        {
                          backgroundColor: itemType === t ? palette.violetSoft : palette.elevated,
                          borderColor: itemType === t ? palette.violet : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: itemType === t ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>
                        {t === 'product' ? 'Produk' : 'Layanan'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={itemTitle}
                  onChangeText={setItemTitle}
                  placeholder="Nama produk atau layanan..."
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />
                <TextInput
                  value={itemPrice}
                  onChangeText={setItemPrice}
                  placeholder="Harga (IDR, mis. 50000)"
                  placeholderTextColor={palette.muted}
                  keyboardType="numeric"
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />
                <Pressable
                  onPress={createQuickCatalogItem}
                  disabled={savingItem}
                  style={[styles.actionBtn, { backgroundColor: palette.violet, alignSelf: 'flex-end' }]}
                >
                  <Plus size={14} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>
                    {savingItem ? 'Menyimpan...' : 'Tambah'}
                  </Text>
                </Pressable>
              </View>
            )}
            {catalog.length === 0 ? (
              <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 24 }}>Belum ada produk atau layanan.</Text>
            ) : (
              catalog.map((ci) => (
                <View key={ci.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ShoppingBag size={14} color={palette.violet} />
                      <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 11.5 }}>
                        {ci.item_type === 'service' ? 'LAYANAN' : 'PRODUK'}
                      </Text>
                    </View>
                    <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 13.5 }}>
                      {ci.price_label || (ci.price_idr > 0 ? `Rp ${Number(ci.price_idr).toLocaleString('id-ID')}` : 'Hubungi Kami')}
                    </Text>
                  </View>
                  <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15.5 }}>{ci.title}</Text>
                  {Boolean(ci.description) && (
                    <Text style={{ color: palette.muted, fontSize: 13, marginTop: 4 }}>{ci.description}</Text>
                  )}
                  {Boolean(ci.cta_url) && (
                    <Pressable
                      onPress={() => ci.cta_url && Linking.openURL(ci.cta_url).catch(() => {})}
                      style={[styles.actionBtn, { backgroundColor: palette.elevated, alignSelf: 'flex-start', marginTop: 10 }]}
                    >
                      <ExternalLink size={13} color={palette.text} />
                      <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Lihat Detail</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </>
        )}

        {/* REVIEWS TAB */}
        {tab === 'reviews' && (
          <>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '800', marginBottom: 8 }}>Beri Rating &amp; Rekomendasi</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map((star: number) => (
                    <Pressable key={star} onPress={() => setRating(star)} hitSlop={6}>
                      <Star size={24} color={star <= rating ? '#F59E0B' : palette.muted} fill={star <= rating ? '#F59E0B' : 'transparent'} />
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  onPress={() => setRecommend((r) => !r)}
                  style={[
                    styles.rsvpBtn,
                    {
                      backgroundColor: recommend ? palette.mintSoft : palette.elevated,
                      borderColor: recommend ? palette.mint : palette.border,
                      flexDirection: 'row',
                      gap: 5,
                    },
                  ]}
                >
                  <ThumbsUp size={13} color={recommend ? palette.mint : palette.muted} />
                  <Text style={{ color: recommend ? palette.mint : palette.muted, fontWeight: '700', fontSize: 11.5 }}>
                    {recommend ? 'Direkomendasikan' : 'Tidak'}
                  </Text>
                </Pressable>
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
                    <View>
                      <Text style={{ color: palette.text, fontWeight: '700' }}>{rv.display_name}</Text>
                      {Boolean(rv.recommend) && (
                        <Text style={{ color: palette.mint, fontSize: 11, fontWeight: '700' }}>Merekomendasikan</Text>
                      )}
                    </View>
                  </View>
                  <Text style={{ color: '#F59E0B', fontWeight: '800' }}>{rv.rating} / 5</Text>
                </View>
                {Boolean(rv.review_text) && <Text style={{ color: palette.text, fontSize: 13.5 }}>{rv.review_text}</Text>}
                {Boolean(rv.reply_text) && (
                  <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: palette.elevated, borderLeftWidth: 3, borderLeftColor: palette.violet }}>
                    <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 11.5, marginBottom: 2 }}>Balasan {page.name}</Text>
                    <Text style={{ color: palette.text, fontSize: 13 }}>{rv.reply_text}</Text>
                  </View>
                )}
              </View>
            ))}
          </>
        )}

        {/* INSIGHTS TAB */}
        {tab === 'insights' && insights && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {[
              ['Kunjungan', String(insights.views ?? 0), BarChart3],
              ['Pengikut', String(insights.followers ?? 0), Users],
              ['Postingan', String(insights.posts ?? 0), Send],
              ['Engagement', String(insights.engagement ?? 0), ThumbsUp],
              ['Rating', `${insights.rating ?? 0} / 5`, Star],
              ['Rekomendasi', `${insights.recommend_pct ?? 0}%`, BadgeCheck],
            ].map(([lbl, val, IconCmp]: any) => (
              <View key={lbl} style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <IconCmp size={18} color={palette.violet} />
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 20, marginTop: 8 }}>{val}</Text>
                <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>{lbl}</Text>
              </View>
            ))}
          </View>
        )}

        {/* MANAGE / KELOLA HALAMAN TAB */}
        {tab === 'manage' && Boolean(page.can_manage) && (
          <>
            {/* 1. Edit Info & Media */}
            {canEditSettings ? (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16, marginBottom: 12 }}>
                  Pengaturan &amp; Identitas Halaman
                </Text>

                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  <Pressable
                    onPress={() => pickImage('avatar')}
                    style={[styles.mediaPickBtn, { backgroundColor: palette.elevated, borderColor: palette.border }]}
                  >
                    <Camera size={15} color={palette.violet} />
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>
                      {pickedAvatar ? 'Foto Profil Siap' : 'Ganti Foto Profil'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => pickImage('cover')}
                    style={[styles.mediaPickBtn, { backgroundColor: palette.elevated, borderColor: palette.border }]}
                  >
                    <Camera size={15} color={palette.mint} />
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>
                      {pickedCover ? 'Sampul Siap' : 'Ganti Foto Sampul'}
                    </Text>
                  </Pressable>
                </View>

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Nama Halaman</Text>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Custom URL (/p/slug)</Text>
                <TextInput
                  value={editSlug}
                  onChangeText={setEditSlug}
                  autoCapitalize="none"
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                {categories.length > 0 && (
                  <>
                    <Text style={[styles.fieldLabel, { color: palette.muted }]}>Kategori</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
                      {categories.map((cat) => {
                        const active = editCategory === cat;
                        return (
                          <Pressable
                            key={cat}
                            onPress={() => setEditCategory(cat)}
                            style={[
                              styles.rsvpBtn,
                              {
                                backgroundColor: active ? palette.violetSoft : palette.elevated,
                                borderColor: active ? palette.violet : palette.border,
                              },
                            ]}
                          >
                            <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{cat}</Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </>
                )}

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Deskripsi / Bio</Text>
                <TextInput
                  value={editBio}
                  onChangeText={setEditBio}
                  multiline
                  style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border, marginBottom: 10 }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Website</Text>
                <TextInput
                  value={editWebsite}
                  onChangeText={setEditWebsite}
                  autoCapitalize="none"
                  placeholder="https://..."
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Email Kontak</Text>
                <TextInput
                  value={editEmail}
                  onChangeText={setEditEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Nomor Telepon</Text>
                <TextInput
                  value={editPhone}
                  onChangeText={setEditPhone}
                  keyboardType="phone-pad"
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Alamat Bisnis</Text>
                <TextInput
                  value={editAddress}
                  onChangeText={setEditAddress}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Jam Operasional</Text>
                <TextInput
                  value={editHours}
                  onChangeText={setEditHours}
                  placeholder="Senin–Jumat 09:00–17:00"
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Tombol CTA (Label &amp; URL)</Text>
                <TextInput
                  value={editCtaLabel}
                  onChangeText={setEditCtaLabel}
                  placeholder="Mis. Kunjungi Toko"
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />
                <TextInput
                  value={editCtaUrl}
                  onChangeText={setEditCtaUrl}
                  autoCapitalize="none"
                  placeholder="https://..."
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />

                <Text style={[styles.fieldLabel, { color: palette.muted }]}>Visibilitas Halaman</Text>
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                  {(
                    [
                      ['public', 'Publik'],
                      ['unlisted', 'Tidak Terdaftar'],
                      ['unpublished', 'Unpublished'],
                    ] as Array<['public' | 'unlisted' | 'unpublished', string]>
                  ).map(([val, lbl]) => (
                    <Pressable
                      key={val}
                      onPress={() => setEditVisibility(val)}
                      style={[
                        styles.rsvpBtn,
                        {
                          flex: 1,
                          backgroundColor: editVisibility === val ? palette.violetSoft : palette.elevated,
                          borderColor: editVisibility === val ? palette.violet : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: editVisibility === val ? palette.violet : palette.text, fontWeight: '700', fontSize: 11.5 }}>
                        {lbl}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.switchRow}>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13.5, flex: 1 }}>Aktifkan Pesan Halaman</Text>
                  <Switch value={editMessaging} onValueChange={setEditMessaging} trackColor={{ true: palette.violet }} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13.5, flex: 1 }}>Aktifkan Ulasan Pengunjung</Text>
                  <Switch value={editReviews} onValueChange={setEditReviews} trackColor={{ true: palette.violet }} />
                </View>

                <Text style={[styles.fieldLabel, { color: palette.muted, marginTop: 6 }]}>Pesan Sambutan Otomatis (Messenger)</Text>
                <TextInput
                  value={editWelcomeMsg}
                  onChangeText={setEditWelcomeMsg}
                  placeholder="Halo! Terima kasih telah menghubungi kami..."
                  placeholderTextColor={palette.muted}
                  multiline
                  style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border, marginBottom: 12 }]}
                />

                <Pressable
                  onPress={savePageSettings}
                  disabled={savingSettings}
                  style={[styles.primaryFullBtn, { backgroundColor: palette.violet, opacity: savingSettings ? 0.65 : 1 }]}
                >
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>
                    {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Halaman'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.muted, fontSize: 13 }}>
                  Peran Anda pada halaman ini adalah <Text style={{ color: palette.text, fontWeight: '800' }}>{page.my_role || 'staff'}</Text>. Pengaturan inti hanya dapat diubah oleh Owner/Admin.
                </Text>
              </View>
            )}

            {/* 2. Team & Roles */}
            {canEditSettings && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 }}>
                  <UserPlus size={17} color={palette.violet} />
                  <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }}>Tim &amp; Admin Halaman</Text>
                </View>

                {admins.map((adm) => (
                  <View
                    key={adm.user_id}
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <Avatar uri={adm.avatar_url} name={adm.display_name} size={34} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13.5 }}>{adm.display_name}</Text>
                        <Text style={{ color: palette.muted, fontSize: 11.5 }}>@{adm.username} · {adm.role}</Text>
                      </View>
                    </View>
                    {adm.role !== 'owner' && (
                      <Pressable onPress={() => removeTeamMember(adm)} hitSlop={8}>
                        <Trash2 size={16} color={palette.danger} />
                      </Pressable>
                    )}
                  </View>
                ))}

                <Text style={[styles.fieldLabel, { color: palette.muted, marginTop: 12 }]}>Tambah Anggota Tim (@username)</Text>
                <TextInput
                  value={teamUsername}
                  onChangeText={setTeamUsername}
                  autoCapitalize="none"
                  placeholder="username"
                  placeholderTextColor={palette.muted}
                  style={[styles.singleInput, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border }]}
                />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 10 }}>
                  {TEAM_ROLES.map((r) => (
                    <Pressable
                      key={r}
                      onPress={() => setTeamRole(r)}
                      style={[
                        styles.rsvpBtn,
                        {
                          backgroundColor: teamRole === r ? palette.violetSoft : palette.elevated,
                          borderColor: teamRole === r ? palette.violet : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: teamRole === r ? palette.violet : palette.text, fontWeight: '700', fontSize: 11.5 }}>
                        {r}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <Pressable
                  onPress={addTeamMember}
                  disabled={addingTeam}
                  style={[styles.actionBtn, { backgroundColor: palette.violet, alignSelf: 'flex-end' }]}
                >
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>
                    {addingTeam ? 'Menambah...' : 'Tambah ke Tim'}
                  </Text>
                </Pressable>
              </View>
            )}

            {/* 3. Verification Request */}
            {canEditSettings && !Boolean(page.is_verified) && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 }}>
                  <ShieldCheck size={17} color={palette.mint} />
                  <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }}>Ajukan Verifikasi Halaman</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
                  {(['creator', 'business', 'organization'] as const).map((tr) => (
                    <Pressable
                      key={tr}
                      onPress={() => setVerifyTier(tr)}
                      style={[
                        styles.rsvpBtn,
                        {
                          flex: 1,
                          backgroundColor: verifyTier === tr ? palette.mintSoft : palette.elevated,
                          borderColor: verifyTier === tr ? palette.mint : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: verifyTier === tr ? palette.mint : palette.text, fontWeight: '700', fontSize: 11.5 }}>
                        {tr}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={verifyNote}
                  onChangeText={setVerifyNote}
                  placeholder="Tautan bukti resmi atau catatan verifikasi..."
                  placeholderTextColor={palette.muted}
                  multiline
                  style={[styles.input, { color: palette.text, backgroundColor: palette.elevated, borderColor: palette.border, marginBottom: 10 }]}
                />
                <Pressable
                  onPress={submitVerify}
                  disabled={submittingVerify}
                  style={[styles.actionBtn, { backgroundColor: palette.mint, alignSelf: 'flex-end' }]}
                >
                  <Text style={{ color: '#0B1020', fontWeight: '800', fontSize: 13 }}>
                    {submittingVerify ? 'Mengirim...' : 'Kirim Permohonan'}
                  </Text>
                </Pressable>
              </View>
            )}

            {/* 4. Danger Zone: Delete Page (Owner only) */}
            {isOwner && (
              <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.danger }]}>
                <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 15, marginBottom: 6 }}>Zona Berbahaya</Text>
                <Text style={{ color: palette.muted, fontSize: 12.5, marginBottom: 12 }}>
                  Menghapus halaman tidak dapat dibatalkan dan akan menghapus seluruh data halaman ini.
                </Text>
                <Pressable
                  onPress={confirmDeletePage}
                  style={[styles.primaryFullBtn, { backgroundColor: palette.dangerSoft }]}
                >
                  <Trash2 size={15} color={palette.danger} />
                  <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 13.5 }}>Hapus Halaman Ini</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, minHeight: 36, borderRadius: Radius.pill },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabBtn: { paddingHorizontal: 14, alignItems: 'center', paddingVertical: 8, borderRadius: Radius.pill },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, marginBottom: 12 },
  input: { borderRadius: 12, borderWidth: 1, padding: 10, minHeight: 64, textAlignVertical: 'top', fontSize: 14 },
  singleInput: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13.5, marginBottom: 10 },
  fieldLabel: { fontSize: 11.5, fontWeight: '700', marginBottom: 4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  rsvpBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1, alignItems: 'center' },
  mediaPickBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  primaryFullBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: Radius.pill },
  statBox: { width: '48%', borderRadius: 16, borderWidth: 1, padding: 14 },
});
