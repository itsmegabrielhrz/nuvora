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
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import {
  BadgeCheck,
  BarChart3,
  Calendar,
  Clock,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Send,
  Share2,
  ShoppingBag,
  Star,
  ThumbsUp,
  Users,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import {
  BrandPageCatalogItem,
  BrandPageEvent,
  BrandPageItem,
  BrandPageReview,
  PostItem,
} from '@/types/models';

type PageDetailTab = 'posts' | 'about' | 'events' | 'catalog' | 'reviews' | 'insights';

export default function BrandPageDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);

  const [page, setPage] = useState<BrandPageItem | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [events, setEvents] = useState<BrandPageEvent[]>([]);
  const [catalog, setCatalog] = useState<BrandPageCatalogItem[]>([]);
  const [reviews, setReviews] = useState<BrandPageReview[]>([]);
  const [similarPages, setSimilarPages] = useState<BrandPageItem[]>([]);
  const [insights, setInsights] = useState<Record<string, any> | null>(null);
  const [tab, setTab] = useState<PageDetailTab>('posts');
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
          insights?: Record<string, any> | null;
        }>(`/pages/${encodeURIComponent(slug)}`, { fresh: isRefresh });
        setPage(res.page);
        setPosts(res.posts || []);
        setEvents(res.events || []);
        setCatalog(res.catalog || []);
        setReviews(res.reviews || []);
        setSimilarPages(res.similar_pages || []);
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
      const res = await apiRequest<{ my_rsvp: 'going' | 'interested' | null; going_count: number; interested_count: number }>(
        `/pages/events/${eventId}/rsvp`,
        { method: 'POST', body: { status } }
      );
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === eventId
            ? {
                ...ev,
                my_rsvp: res.my_rsvp,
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
  const allowMsg = page.allow_messages !== 0 && page.allow_messages !== false;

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
                  style={[styles.actionBtn, { backgroundColor: palette.violetSoft }]}
                >
                  <MessageCircle size={14} color={palette.violet} />
                  <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 12.5 }}>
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
              {Boolean(page.business_address) && (
                <View style={styles.infoRow}>
                  <MapPin size={16} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 13.5, flex: 1 }}>{page.business_address}</Text>
                </View>
              )}
              {Boolean(page.operating_hours) && (
                <View style={styles.infoRow}>
                  <Clock size={16} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 13.5, flex: 1 }}>{page.operating_hours}</Text>
                </View>
              )}
              {!page.website && !page.contact_email && !page.contact_phone && !page.business_address && !page.operating_hours && (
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
                  {Boolean(ci.external_url) && (
                    <Pressable
                      onPress={() => ci.external_url && Linking.openURL(ci.external_url).catch(() => {})}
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
                {Boolean(rv.owner_reply) && (
                  <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: palette.elevated, borderLeftWidth: 3, borderLeftColor: palette.violet }}>
                    <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 11.5, marginBottom: 2 }}>Balasan {page.name}</Text>
                    <Text style={{ color: palette.text, fontSize: 13 }}>{rv.owner_reply}</Text>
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
  singleInput: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13.5, marginBottom: 8 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  rsvpBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1, alignItems: 'center' },
  statBox: { width: '48%', borderRadius: 16, borderWidth: 1, padding: 14 },
});
