import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  AtSign,
  BadgeCheck,
  Cake,
  Film,
  LayoutGrid,
  Link2,
  MapPin,
  MessageCircle,
  Search,
  Share2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function UserProfileScreen() {
  const params = useLocalSearchParams<{ username?: string | string[] }>();
  const uname = Array.isArray(params.username) ? params.username[0] : params.username;
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [data, setData] = useState<any>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [tab, setTab] = useState<'all' | 'photos' | 'reels'>('all');
  const [viewerImg, setViewerImg] = useState<string | null>(null);
  const [activeHl, setActiveHl] = useState<any | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [followingBusy, setFollowingBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!uname) {
      setErrorMsg('Invalid username.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest(`/profile/${encodeURIComponent(uname)}`);
      if (!res.profile) {
        setErrorMsg('Profile not found.');
      } else {
        setData(res);
        setPosts(res.posts || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load profile.');
    } finally {
      setLoading(false);
    }
  }, [uname]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={palette.violet} />
      </View>
    );
  }

  if (errorMsg || !data?.profile) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>
          {errorMsg || 'Profile could not be loaded.'}
        </Text>
        <Pressable onPress={load} style={{ marginTop: 14, backgroundColor: palette.violet, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999 }}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const p = data.profile;
  const accent = p.accent_color || palette.violet;
  const preset = p.layout_preset || 'classic';
  const coverUri = resolveMediaUrl(p.cover_url);
  const photos: any[] = data.photos || [];
  const reels: any[] = data.reels || [];
  const friends: any[] = data.friends || [];
  const highlights: any[] = data.highlights || [];
  const allowFollowers = Boolean(data.allow_followers ?? Number(p.allow_followers ?? 0));
  const isFollowing = Boolean(data.is_following);
  const moodText = data.latest_mood?.note || data.latest_mood?.mood_label || '';

  const formatBirthdayId = (dob?: string | null) => {
    if (!dob) return null;
    const parts = String(dob).split('-');
    if (parts.length !== 3) return null;
    const months = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const day = parseInt(parts[2], 10);
    const mon = parseInt(parts[1], 10);
    if (!day || !months[mon]) return null;
    return `${day} ${months[mon]}`;
  };
  const dobLabel = formatBirthdayId(p.date_of_birth);
  let interests: string[] = [];
  if (p.interests_json) {
    try {
      const parsed = JSON.parse(p.interests_json);
      if (Array.isArray(parsed)) interests = parsed.filter((x) => typeof x === 'string' && x.trim().length > 0);
    } catch {
      // ignore invalid JSON
    }
  }
  const hasIntro = Boolean(dobLabel || p.location || interests.length > 0 || p.instagram_handle || p.website || allowFollowers);

  const toggleFollow = async () => {
    if (followingBusy) return;
    setFollowingBusy(true);
    try {
      const res = await apiRequest<{ following: boolean; followers_count?: number }>('/follow', {
        method: 'POST',
        body: { user_id: p.user_id },
      });
      setData((prev: any) =>
        prev
          ? {
              ...prev,
              is_following: Boolean(res.following),
              profile: {
                ...prev.profile,
                followers_count:
                  typeof res.followers_count === 'number'
                    ? res.followers_count
                    : prev.profile.followers_count,
              },
            }
          : prev
      );
    } catch (err: any) {
      Alert.alert('Info', err?.message || 'Gagal memperbarui status ikuti.');
    } finally {
      setFollowingBusy(false);
    }
  };

  const shareProfile = () => {
    const url = `https://mierunai.dev/u/${p.username}`;
    Share.share({ message: `${p.display_name} (@${p.username}) — ${url}`, url }).catch(() => {});
  };

  const addFriend = async () => {
    try {
      await apiRequest('/friends/request', { method: 'POST', body: { user_id: p.user_id } });
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const startChat = async () => {
    try {
      const res = await apiRequest<{ conversation_id: string }>('/messages/start', { method: 'POST', body: { user_id: p.user_id } });
      router.push(`/chat/${res.conversation_id}`);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ paddingBottom: 42 }}>
      {/* Facebook-style Profile Top Bar */}
      <View style={[styles.topBar, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <Pressable onPress={() => router.back()} style={styles.topIconBtn} accessibilityLabel="Kembali">
          <ArrowLeft size={21} color={palette.text} />
        </Pressable>
        <Text style={{ flex: 1, color: palette.text, fontWeight: '800', fontSize: 17 }} numberOfLines={1}>
          {p.display_name}
        </Text>
        <Pressable onPress={() => router.push('/(tabs)/explore')} style={styles.topIconBtn} accessibilityLabel="Cari">
          <Search size={19} color={palette.text} />
        </Pressable>
        <Pressable onPress={shareProfile} style={styles.topIconBtn} accessibilityLabel="Bagikan profil">
          <Share2 size={19} color={palette.text} />
        </Pressable>
      </View>

      {preset !== 'minimal' && (
        <View style={[styles.coverWrap, preset === 'showcase' && { height: 225 }]}>
          {coverUri ? (
            <Image source={{ uri: coverUri }} style={styles.coverImg} resizeMode="cover" />
          ) : (
            <View style={[styles.coverImg, { backgroundColor: accent }]} />
          )}
        </View>
      )}

      <View
        style={[
          styles.profileSheet,
          {
            backgroundColor: palette.surface,
            borderTopWidth: 3,
            borderTopColor: accent,
            marginTop: preset === 'minimal' ? 12 : -18,
            paddingTop: preset === 'minimal' ? 18 : 0,
          },
        ]}
      >
        <View style={[styles.avatarCenterWrap, preset === 'minimal' && { marginTop: 0 }]}>
          {moodText ? (
            <View style={[styles.thoughtBubble, { backgroundColor: palette.elevated, borderColor: `${accent}88` }]}>
              <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600', textAlign: 'center' }} numberOfLines={2}>
                {moodText}
              </Text>
            </View>
          ) : null}
          <View style={[styles.avatarRing, { borderColor: accent, backgroundColor: palette.surface }]}>
            <Avatar uri={p.avatar_url} name={p.display_name} size={preset === 'minimal' ? 86 : 108} />
          </View>
        </View>

        <View style={{ alignItems: 'center', marginTop: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <StyledName
              name={p.display_name}
              nameColor={p.name_color}
              nameGradient={p.name_gradient}
              nameFont={p.name_font}
              nameEffect={p.name_effect}
              fallbackColor={palette.text}
              fontSize={22}
              fontWeight="800"
            />
            {Boolean(p.is_verified) && <BadgeCheck size={19} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 13, marginTop: 3 }}>
            {p.friends_count} teman{allowFollowers ? ` · ${p.followers_count || 0} pengikut` : ''} · @{p.username}
          </Text>
          {p.bio ? <Text style={{ color: palette.text, marginTop: 8, textAlign: 'center' }}>{p.bio}</Text> : null}
        </View>

        {!data.is_own && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            {allowFollowers && (
              <Pressable
                onPress={toggleFollow}
                disabled={followingBusy}
                style={[
                  styles.btn,
                  {
                    flex: 1,
                    minWidth: 120,
                    backgroundColor: isFollowing ? palette.elevated : accent,
                    flexDirection: 'row',
                    gap: 6,
                    opacity: followingBusy ? 0.65 : 1,
                  },
                ]}
              >
                {isFollowing ? <UserCheck size={16} color={palette.text} /> : <UserPlus size={16} color="#FFF" />}
                <Text style={{ color: isFollowing ? palette.text : '#FFF', fontWeight: '700' }}>
                  {isFollowing ? 'Batal Mengikuti' : 'Ikuti'}
                </Text>
              </Pressable>
            )}
            {data.is_friend ? (
              <View style={[styles.btn, { flex: 1, minWidth: 100, backgroundColor: palette.mintSoft, flexDirection: 'row', gap: 6 }]}>
                <UserCheck size={15} color={palette.mint} />
                <Text style={{ color: palette.mint, fontWeight: '700' }}>Teman</Text>
              </View>
            ) : data.friendship?.status === 'pending' ? (
              <View style={[styles.btn, { flex: 1, minWidth: 120, backgroundColor: palette.elevated }]}>
                <Text style={{ color: palette.muted, fontWeight: '700' }}>Menunggu Konfirmasi</Text>
              </View>
            ) : data.friend_requests_closed ? (
              !allowFollowers ? (
                <View style={[styles.btn, { flex: 1, backgroundColor: palette.elevated }]}>
                  <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 12 }}>Permintaan Pertemanan Ditutup</Text>
                </View>
              ) : null
            ) : (
              <Pressable
                onPress={addFriend}
                style={[
                  styles.btn,
                  {
                    flex: 1,
                    minWidth: 120,
                    backgroundColor: allowFollowers ? palette.elevated : accent,
                    flexDirection: 'row',
                    gap: 6,
                  },
                ]}
              >
                <UserPlus size={16} color={allowFollowers ? palette.text : '#FFF'} />
                <Text style={{ color: allowFollowers ? palette.text : '#FFF', fontWeight: '700' }}>Tambah Teman</Text>
              </Pressable>
            )}
            <Pressable onPress={startChat} style={[styles.btn, { backgroundColor: palette.elevated, paddingHorizontal: 16, flexDirection: 'row', gap: 6 }]}>
              <MessageCircle size={17} color={palette.text} />
              <Text style={{ color: palette.text, fontWeight: '700' }}>Pesan</Text>
            </Pressable>
          </View>
        )}

        {/* Tabs: Semua | Foto | Reels */}
        <View style={styles.tabRow}>
          {[
            ['all', 'Semua'],
            ['photos', 'Foto'],
            ['reels', 'Reels'],
          ].map(([k, label]) => {
            const active = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => setTab(k as any)}
                style={[styles.tabPill, active && { backgroundColor: `${accent}26` }]}
              >
                <Text style={{ color: active ? accent : palette.muted, fontWeight: '800', fontSize: 14 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Section 1: Sekilas (Facebook-style Intro) */}
        {tab === 'all' && hasIntro && (
          <View style={styles.fbSection}>
            <View style={styles.fbSectionHead}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Sekilas</Text>
              <Pressable onPress={() => setAboutOpen(true)}>
                <Text style={{ color: accent, fontWeight: '700', fontSize: 13 }}>Lihat semua</Text>
              </Pressable>
            </View>
            <View style={{ gap: 10 }}>
              {dobLabel && (
                <View style={styles.introRow}>
                  <Cake size={18} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 14, flex: 1 }}>
                    Lahir <Text style={{ fontWeight: '800' }}>{dobLabel}</Text>
                  </Text>
                </View>
              )}
              {p.location ? (
                <View style={styles.introRow}>
                  <MapPin size={18} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 14, flex: 1 }}>
                    Tinggal di <Text style={{ fontWeight: '800' }}>{p.location}</Text>
                  </Text>
                </View>
              ) : null}
              {interests.length > 0 && (
                <View style={styles.introRow}>
                  <LayoutGrid size={18} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 14, flex: 1 }}>
                    Suka <Text style={{ fontWeight: '800' }}>{interests.slice(0, 2).join(' dan ')}</Text>
                    {interests.length > 2 ? ` dan ${interests.length - 2} lainnya` : ''}
                  </Text>
                </View>
              )}
              {p.instagram_handle ? (
                <Pressable
                  onPress={() => Linking.openURL(`https://instagram.com/${encodeURIComponent(p.instagram_handle)}`).catch(() => {})}
                  style={styles.introRow}
                >
                  <AtSign size={18} color={palette.muted} />
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>{p.instagram_handle}</Text>
                </Pressable>
              ) : null}
              {p.website ? (
                <Pressable
                  onPress={() => {
                    const url = /^https?:\/\//i.test(p.website) ? p.website : `https://${p.website}`;
                    Linking.openURL(url).catch(() => {});
                  }}
                  style={styles.introRow}
                >
                  <Link2 size={18} color={palette.muted} />
                  <Text style={{ color: accent, fontWeight: '600', fontSize: 14 }} numberOfLines={1}>
                    {String(p.website).replace(/^https?:\/\//i, '')}
                  </Text>
                </Pressable>
              ) : null}
              {allowFollowers && (
                <View style={styles.introRow}>
                  <Users size={18} color={palette.muted} />
                  <Text style={{ color: palette.text, fontSize: 14, flex: 1 }}>
                    Diikuti oleh <Text style={{ fontWeight: '800' }}>{p.followers_count || 0} orang</Text>
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Section 2: Teman (with Story Ring & Mutual Friends Count) */}
        {tab === 'all' && friends.length > 0 && (
          <View style={styles.fbSection}>
            <View style={styles.fbSectionHead}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Teman</Text>
              <Pressable onPress={() => router.push('/(tabs)/friends-tab')}>
                <Text style={{ color: accent, fontWeight: '700', fontSize: 13 }}>Lihat semua</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {friends.map((fr) => (
                <Pressable key={fr.user_id} onPress={() => router.push(`/user/${fr.username}`)} style={styles.friendItem}>
                  <View style={[styles.friendRing, { borderColor: fr.has_active_story ? '#1877F2' : 'transparent' }]}>
                    <Avatar uri={fr.avatar_url} name={fr.display_name} size={62} />
                  </View>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12.5, marginTop: 6, textAlign: 'center' }} numberOfLines={2}>
                    {fr.display_name}
                  </Text>
                  {Number(fr.mutual_count || 0) > 0 && (
                    <Text style={{ color: palette.muted, fontSize: 11, marginTop: 2, textAlign: 'center' }} numberOfLines={2}>
                      {fr.mutual_count} teman bersama
                    </Text>
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Section 3: Sorotan (Story Highlights) */}
        {tab === 'all' && highlights.length > 0 && (
          <View style={styles.fbSection}>
            <View style={styles.fbSectionHead}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Sorotan</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {highlights.map((hl: any) => {
                const cu = resolveMediaUrl(hl.cover_url);
                if (!cu) return null;
                return (
                  <Pressable
                    key={hl.id}
                    onPress={() => {
                      setActiveHl(hl);
                      setActiveSlideIdx(0);
                    }}
                    style={[styles.highlightCard, { borderColor: palette.border }]}
                  >
                    <Image source={{ uri: cu }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                    <View style={styles.highlightScrim}>
                      <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }} numberOfLines={2}>
                        {hl.title}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
      </View>

      <View style={{ padding: 14 }}>
        {tab === 'photos' ? (
          photos.length === 0 ? (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 24 }}>Belum ada foto.</Text>
          ) : (
            <View style={styles.photoGrid}>
              {photos.map((ph) => {
                const u = resolveMediaUrl(ph.url);
                if (!u) return null;
                return (
                  <Pressable key={ph.id} onPress={() => setViewerImg(u)} style={styles.photoCell}>
                    <Image source={{ uri: u }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  </Pressable>
                );
              })}
            </View>
          )
        ) : tab === 'reels' ? (
          reels.length === 0 ? (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 24 }}>Belum ada video Reels.</Text>
          ) : (
            <View style={styles.reelGrid}>
              {reels.map((rl) => (
                <Pressable
                  key={rl.id}
                  onPress={() => router.push('/(tabs)/reels')}
                  style={[styles.reelTile, { backgroundColor: palette.surface, borderColor: palette.border }]}
                >
                  <View style={styles.reelThumb}>
                    <Film size={30} color={palette.violet} />
                  </View>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13, marginTop: 6 }} numberOfLines={1}>
                    {rl.caption || 'NUVORA Reel'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )
        ) : posts.length === 0 ? (
          <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 18 }}>Belum ada postingan.</Text>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              palette={palette}
              onReact={async (pid, type) => {
                const res = await apiRequest(`/posts/${pid}/react`, { method: 'POST', body: { type } });
                setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, user_reaction: res.reaction.active, reactions_count: res.reaction.count } : x)));
              }}
              onBookmark={async (pid) => {
                const res = await apiRequest(`/posts/${pid}/bookmark`, { method: 'POST' });
                setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, is_bookmarked: res.bookmarked ? 1 : 0 } : x)));
              }}
              onOpen={(pid) => router.push(`/post/${pid}`)}
              onOpenProfile={(u) => router.push(`/user/${u}`)}
              onRemoved={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
            />
          ))
        )}
      </View>

      <Modal visible={aboutOpen} animationType="slide" transparent onRequestClose={() => setAboutOpen(false)}>
        <Pressable style={styles.aboutBackdrop} onPress={() => setAboutOpen(false)}>
          <Pressable style={[styles.aboutSheet, { backgroundColor: palette.surface, borderColor: palette.border }]} onPress={() => {}}>
            <View style={styles.fbSectionHead}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Tentang {p.display_name}</Text>
              <Pressable onPress={() => setAboutOpen(false)} style={{ padding: 4 }}>
                <X size={20} color={palette.muted} />
              </Pressable>
            </View>
            <View style={{ gap: 10, marginTop: 6 }}>
              {p.bio ? <Text style={{ color: palette.text, fontSize: 14 }}>{p.bio}</Text> : null}
              {dobLabel ? <Text style={{ color: palette.muted, fontSize: 13 }}>Tanggal Lahir: <Text style={{ color: palette.text, fontWeight: '700' }}>{dobLabel}</Text></Text> : null}
              {p.location ? <Text style={{ color: palette.muted, fontSize: 13 }}>Lokasi: <Text style={{ color: palette.text, fontWeight: '700' }}>{p.location}</Text></Text> : null}
              {p.instagram_handle ? <Text style={{ color: palette.muted, fontSize: 13 }}>Instagram: <Text style={{ color: palette.text, fontWeight: '700' }}>@{p.instagram_handle}</Text></Text> : null}
              {p.website ? <Text style={{ color: palette.muted, fontSize: 13 }}>Website: <Text style={{ color: accent, fontWeight: '700' }}>{p.website}</Text></Text> : null}
              {interests.length > 0 ? <Text style={{ color: palette.muted, fontSize: 13 }}>Minat: <Text style={{ color: palette.text, fontWeight: '700' }}>{interests.join(', ')}</Text></Text> : null}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={Boolean(activeHl)} animationType="fade" transparent onRequestClose={() => setActiveHl(null)}>
        {activeHl && (() => {
          const slides: any[] =
            Array.isArray(activeHl.items) && activeHl.items.length > 0
              ? activeHl.items
              : [{ id: 'cover', media_url: activeHl.cover_url, caption: activeHl.title }];
          const safeIdx = Math.min(activeSlideIdx, Math.max(0, slides.length - 1));
          const curSlide = slides[safeIdx];
          const slideUri = resolveMediaUrl(curSlide?.media_url || activeHl.cover_url);
          return (
            <View style={{ flex: 1, backgroundColor: '#05070E', paddingTop: 44, paddingBottom: 24, paddingHorizontal: 14 }}>
              <View style={{ flexDirection: 'row', gap: 4, marginBottom: 12 }}>
                {slides.map((sl: any, i: number) => (
                  <View key={sl.id || String(i)} style={{ flex: 1, height: 3, borderRadius: 99, backgroundColor: i <= safeIdx ? '#48D9C1' : 'rgba(255,255,255,0.25)' }} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>
                  {activeHl.title} ({safeIdx + 1}/{slides.length})
                </Text>
                <Pressable onPress={() => setActiveHl(null)} hitSlop={8}>
                  <X size={24} color="#FFF" />
                </Pressable>
              </View>
              <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: '#111424', justifyContent: 'center', alignItems: 'center' }}>
                {slideUri ? (
                  <Image source={{ uri: slideUri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                ) : (
                  <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '700', padding: 20, textAlign: 'center' }}>
                    {curSlide?.caption || activeHl.title}
                  </Text>
                )}
                <Pressable onPress={() => setActiveSlideIdx((i: number) => Math.max(0, i - 1))} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '32%' }} />
                <Pressable
                  onPress={() => {
                    if (safeIdx + 1 >= slides.length) setActiveHl(null);
                    else setActiveSlideIdx(safeIdx + 1);
                  }}
                  style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '32%' }}
                />
                {Boolean(curSlide?.caption) && (
                  <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 14, backgroundColor: 'rgba(0,0,0,0.65)' }}>
                    <Text style={{ color: '#FFF', fontSize: 14 }}>{curSlide.caption}</Text>
                  </View>
                )}
              </View>
            </View>
          );
        })()}
      </Modal>

      <Modal visible={Boolean(viewerImg)} animationType="fade" transparent>
        <View style={styles.lightbox}>
          <Pressable onPress={() => setViewerImg(null)} style={styles.lightboxClose}>
            <X size={24} color="#FFF" />
          </Pressable>
          {viewerImg ? <Image source={{ uri: viewerImg }} style={{ width: '96%', height: '82%' }} resizeMode="contain" /> : null}
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1 },
  topIconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  coverWrap: { height: 170, width: '100%', backgroundColor: '#191C28' },
  coverImg: { width: '100%', height: '100%' },
  profileSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -18, paddingHorizontal: 16, paddingBottom: 16 },
  avatarCenterWrap: { alignItems: 'center', marginTop: -66 },
  thoughtBubble: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, borderWidth: 1, marginBottom: -10, zIndex: 5, maxWidth: 200 },
  avatarRing: { borderWidth: 4, borderRadius: 999, padding: 2 },
  btn: { paddingVertical: 11, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tabPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99 },
  fbSection: { marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.18)' },
  fbSectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  introRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  friendItem: { width: 82, alignItems: 'center', marginRight: 12 },
  friendRing: { padding: 2, borderRadius: 99, borderWidth: 2.5 },
  highlightCard: { width: 98, height: 156, borderRadius: 14, overflow: 'hidden', marginRight: 10, borderWidth: 1, backgroundColor: '#191C28' },
  highlightScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingVertical: 8, backgroundColor: 'rgba(0,0,0,0.52)' },
  aboutBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end', padding: 12 },
  aboutSheet: { borderRadius: 20, borderWidth: 1, padding: 18 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  photoCell: { width: '31.8%', aspectRatio: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: '#191C28' },
  reelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reelTile: { width: '48.2%', borderRadius: Radius.md, borderWidth: 1, padding: 10 },
  reelThumb: { height: 125, borderRadius: 10, backgroundColor: '#0A0C14', alignItems: 'center', justifyContent: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});
