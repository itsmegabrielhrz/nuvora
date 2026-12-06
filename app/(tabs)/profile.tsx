import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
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
import {
  AtSign,
  BadgeCheck,
  Cake,
  Calendar,
  Camera,
  Film,
  Globe,
  Heart,
  Image as ImageIcon,
  MapPin,
  Pencil,
  Plus,
  Rss,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react-native';
import { apiRequest, getCachedApiResponse, resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { MentionPicker } from '@/components/MentionPicker';
import { PostCard } from '@/components/PostCard';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function ProfileScreen() {
  const user = useAppStore((s) => s.user);
  const theme = useAppStore((s) => s.theme);
  const triggerOpenStory = useAppStore((s) => s.triggerOpenStory);
  const setPickerActive = useAppStore((s) => s.setPickerActive);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const username = user?.username ?? null;
  const cachedProf = username ? getCachedApiResponse<any>(`/profile/${encodeURIComponent(username)}`) : null;
  const [tab, setTab] = useState<'all' | 'photos' | 'reels'>('all');
  const [posts, setPosts] = useState<PostItem[]>(() => cachedProf?.posts || []);
  const [photos, setPhotos] = useState<Array<{ id: string; post_id: string; url: string }>>(() => cachedProf?.photos || []);
  const [reels, setReels] = useState<any[]>(() => cachedProf?.reels || []);
  const [friends, setFriends] = useState<any[]>(() => cachedProf?.friends || []);
  const [highlights, setHighlights] = useState<any[]>(() => cachedProf?.highlights || cachedProf?.story_highlights || cachedProf?.stories || []);
  const [communities, setCommunities] = useState<any[]>(() => cachedProf?.communities || []);
  const [profileDetail, setProfileDetail] = useState<any>(() => cachedProf?.profile || null);
  const [moodText, setMoodText] = useState<string>(() => cachedProf?.latest_mood?.note || cachedProf?.latest_mood?.mood_label || 'Sedang memikirkan...');
  const [loading, setLoading] = useState(!cachedProf);
  const [viewerImg, setViewerImg] = useState<string | null>(null);

  // Profile Post Composer Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [postText, setPostText] = useState('');
  const [postVis, setPostVis] = useState<'public' | 'friends' | 'private'>('public');
  const [postMedia, setPostMedia] = useState<{ uri: string; name: string; type: string; kind: 'image' | 'video' } | null>(null);
  const [posting, setPosting] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Sorotan (Story Highlights) Modal & Multi-Slide Viewer
  const [highlightModalOpen, setHighlightModalOpen] = useState(false);
  const [highlightTitle, setHighlightTitle] = useState('');
  const [highlightCover, setHighlightCover] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [savingHighlight, setSavingHighlight] = useState(false);
  const [activeHighlight, setActiveHighlight] = useState<any | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [addingSlide, setAddingSlide] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!username) return;
    const path = `/profile/${encodeURIComponent(username)}`;
    if (!getCachedApiResponse(path)) setLoading(true);
    try {
      const res = await apiRequest<any>(path, { fresh: true });
      setPosts(res.posts || []);
      setPhotos(res.photos || []);
      setReels(res.reels || []);
      setFriends(res.friends || []);
      setHighlights(res.highlights || res.story_highlights || res.stories || []);
      setCommunities(res.communities || []);
      setProfileDetail(res.profile || null);
      const md = res.latest_mood;
      if (md?.note) setMoodText(md.note);
      else if (md?.mood_label) setMoodText(md.mood_label);
      else setMoodText('Sedang memikirkan...');
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (!user) return null;

  const accent = user.accent_color || palette.violet;
  const preset = user.layout_preset || 'classic';
  const coverUri = resolveMediaUrl(user.cover_url);
  const xpPct = Math.min(100, Math.round((((user.total_xp || 0) % 150) / 150) * 100));
  const followersEnabled = Boolean(Number(user.allow_followers ?? profileDetail?.allow_followers ?? 0));
  const idMonths = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const dobRaw = profileDetail?.date_of_birth || user.date_of_birth;
  const dobMatch = typeof dobRaw === 'string' ? dobRaw.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
  const birthdateLabel = dobMatch && Number(dobMatch[2]) >= 1 && Number(dobMatch[2]) <= 12 ? `${Number(dobMatch[3])} ${idMonths[Number(dobMatch[2]) - 1]}` : null;
  const igHandle = String(profileDetail?.instagram_handle || user.instagram_handle || '').trim().replace(/^@+/, '');
  const parsedInterests: string[] = (() => {
    const raw = profileDetail?.interests_json || user.interests_json;
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
    try {
      const dec = JSON.parse(String(raw));
      return Array.isArray(dec) ? dec.map(String).filter(Boolean) : [];
    } catch {
      return [];
    }
  })();
  const likedNames = [
    ...communities.map((c: any) => c.name).filter(Boolean),
    ...parsedInterests,
  ].slice(0, 3);
  const friendPreviewNames =
    friends.length === 0
      ? ''
      : friends.length === 1
      ? friends[0].display_name
      : friends.length === 2
      ? `${friends[0].display_name} dan ${friends[1].display_name}`
      : `${friends[0].display_name}, ${friends[1].display_name} dan ${Math.max(1, (user.friends_count || friends.length) - 2)} lainnya`;

  const openAddStory = () => {
    triggerOpenStory();
    router.push('/(tabs)');
  };

  const pickPostMedia = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.9,
      });
      if (!res.canceled && res.assets[0]) {
        const a = res.assets[0];
        const isVid = a.type === 'video';
        const rawName = (a.fileName || a.uri.split('/').pop() || '').toLowerCase();
        const mime = (a.mimeType || '').toLowerCase();
        const isGif = !isVid && (mime === 'image/gif' || rawName.endsWith('.gif'));
        setPostMedia({
          uri: a.uri,
          name: a.fileName || (isVid ? 'post.mp4' : isGif ? 'post.gif' : 'post.jpg'),
          type: a.mimeType || (isVid ? 'video/mp4' : isGif ? 'image/gif' : 'image/jpeg'),
          kind: isVid ? 'video' : 'image',
        });
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const pickHighlightCover = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [9, 16],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]) {
        const a = res.assets[0];
        const rawName = (a.fileName || a.uri.split('/').pop() || '').toLowerCase();
        const mime = (a.mimeType || '').toLowerCase();
        const isPng = mime === 'image/png' || rawName.endsWith('.png');
        const isWebp = mime === 'image/webp' || rawName.endsWith('.webp');
        setHighlightCover({
          uri: a.uri,
          name: isPng ? 'highlight.png' : isWebp ? 'highlight.webp' : 'highlight.jpg',
          type: isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg',
        });
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const submitHighlight = async () => {
    const cleanTitle = highlightTitle.trim();
    if (!cleanTitle) {
      Alert.alert('Judul Kosong', 'Masukkan judul sorotan terlebih dahulu.');
      return;
    }
    if (!highlightCover) {
      Alert.alert('Sampul Kosong', 'Pilih foto sampul sorotan terlebih dahulu.');
      return;
    }
    setSavingHighlight(true);
    try {
      const fd = new FormData();
      fd.append('title', cleanTitle);
      fd.append('cover', highlightCover as any);
      const res = await uploadWithProgress<{ highlight?: any }>('/highlights', fd);
      if (res.highlight) {
        setHighlights((prev) => [res.highlight, ...prev]);
      } else {
        await loadProfile();
      }
      setHighlightTitle('');
      setHighlightCover(null);
      setHighlightModalOpen(false);
    } catch (err: any) {
      Alert.alert('Gagal Menyimpan', err?.message || 'Tidak dapat menambahkan sorotan.');
    } finally {
      setSavingHighlight(false);
    }
  };

  const addSlideToActiveHighlight = async () => {
    if (!activeHighlight?.id) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Izin Galeri', 'Izinkan akses galeri untuk menambahkan slide sorotan.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const a = picked.assets[0];
    setAddingSlide(true);
    try {
      const fd = new FormData();
      fd.append('media', {
        uri: a.uri,
        name: a.fileName || 'slide.jpg',
        type: a.mimeType || 'image/jpeg',
      } as any);
      const res = await uploadWithProgress<{ item?: any }>(`/highlights/${activeHighlight.id}/items`, fd);
      if (res.item) {
        const updatedItems = [...(activeHighlight.items || []), res.item];
        const updatedHl = { ...activeHighlight, items: updatedItems, items_count: updatedItems.length };
        setActiveHighlight(updatedHl);
        setActiveSlideIdx(updatedItems.length - 1);
        setHighlights((prev: any[]) => prev.map((x: any) => (x.id === updatedHl.id ? updatedHl : x)));
      }
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menambah slide sorotan.');
    } finally {
      setAddingSlide(false);
    }
  };

  const deleteHighlight = (hid: string) => {
    Alert.alert('Hapus Sorotan', 'Hapus sorotan ini dari profil Anda?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/highlights/${hid}/delete`, { method: 'POST' });
            setHighlights((prev) => prev.filter((x) => x.id !== hid));
          } catch (err: any) {
            Alert.alert('Gagal', err?.message || 'Tidak dapat menghapus sorotan.');
          }
        },
      },
    ]);
  };

  const submitProfilePost = async () => {
    if (!postText.trim() && !postMedia) {
      Alert.alert('Status Kosong', 'Tulis status atau pilih foto/video terlebih dahulu.');
      return;
    }
    setPosting(true);
    setUploadPct(0);
    try {
      if (postMedia) {
        const fd = new FormData();
        fd.append('content', postText.trim());
        fd.append('visibility', postVis);
        fd.append('media', {
          uri: postMedia.uri,
          name: postMedia.name,
          type: postMedia.type,
        } as any);
        await uploadWithProgress('/posts', fd, (pct) => setUploadPct(pct));
      } else {
        await apiRequest('/posts', {
          method: 'POST',
          body: { content: postText.trim(), visibility: postVis },
        });
      }
      setPostText('');
      setPostMedia(null);
      setPostVis('public');
      setComposerOpen(false);
      await loadProfile();
    } catch (err: any) {
      Alert.alert('Gagal Posting', err?.message || 'Tidak dapat membuat status.');
    } finally {
      setPosting(false);
      setUploadPct(0);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ paddingBottom: 42 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadProfile} tintColor={accent} />}
    >
      {/* Cover Photo (Hidden on Minimal, Extra Tall Hero on Showcase) */}
      {preset !== 'minimal' && (
        <View style={[styles.coverWrap, preset === 'showcase' && { height: 230 }]}>
          {coverUri ? (
            <Image source={{ uri: coverUri }} style={styles.coverImg} resizeMode="cover" />
          ) : (
            <View style={[styles.coverImg, { backgroundColor: accent }]} />
          )}
          {preset === 'creator' && (
            <View style={[styles.presetBadge, { backgroundColor: accent }]}>
              <Sparkles size={12} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>CREATOR</Text>
            </View>
          )}
          {preset === 'showcase' && (
            <View style={[styles.presetBadge, { backgroundColor: 'rgba(17,19,27,0.82)', borderWidth: 1, borderColor: accent }]}>
              <Text style={{ color: accent, fontWeight: '800', fontSize: 11 }}>SHOWCASE</Text>
            </View>
          )}
          <Pressable onPress={() => router.push('/identity-studio')} style={styles.coverCamBtn} accessibilityLabel="Change cover">
            <Camera size={17} color="#FFF" />
          </Pressable>
        </View>
      )}

      {/* Profile Sheet Card Styled with Accent Color & Layout Preset */}
      <View
        style={[
          styles.profileSheet,
          {
            backgroundColor: palette.surface,
            borderTopWidth: 3,
            borderTopColor: accent,
            marginTop: preset === 'minimal' ? 12 : -18,
            paddingTop: preset === 'minimal' ? 18 : 0,
            marginHorizontal: preset === 'minimal' ? 12 : 0,
            borderRadius: preset === 'minimal' ? 20 : 0,
          },
        ]}
      >
        {/* Floating Thought Bubble + Centered Avatar with Accent Ring */}
        <View style={[styles.avatarCenterWrap, preset === 'minimal' && { marginTop: 0 }]}>
          <Pressable
            onPress={() => router.push('/moodspace')}
            style={[
              styles.thoughtBubble,
              {
                backgroundColor: palette.elevated,
                borderColor: `${accent}88`,
                marginBottom: preset === 'minimal' ? 8 : -12,
              },
            ]}
          >
            <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600', textAlign: 'center' }} numberOfLines={2}>
              {moodText}
            </Text>
          </Pressable>

          <View
            style={[
              styles.avatarRing,
              {
                borderColor: accent,
                backgroundColor: palette.surface,
                shadowColor: preset === 'showcase' ? accent : '#000',
                shadowOpacity: preset === 'showcase' ? 0.55 : 0,
                shadowRadius: preset === 'showcase' ? 14 : 0,
                elevation: preset === 'showcase' ? 8 : 0,
              },
            ]}
          >
            <Avatar uri={user.avatar_url} name={user.display_name} size={preset === 'minimal' ? 88 : 112} />
            <Pressable
              onPress={() => router.push('/identity-studio')}
              style={[styles.avatarCamBtn, { backgroundColor: accent, borderColor: palette.surface }]}
              accessibilityLabel="Change profile photo"
            >
              <Camera size={16} color="#FFF" />
            </Pressable>
          </View>
        </View>

        {/* Centered Name + Verified + Friends Count */}
        <View style={styles.nameCenter}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <StyledName
              name={user.display_name}
              nameColor={user.name_color}
              nameGradient={user.name_gradient}
              nameFont={user.name_font}
              nameEffect={user.name_effect}
              fallbackColor={palette.text}
              fontSize={23}
              fontWeight="800"
            />
            {Boolean(user.is_verified) && <BadgeCheck size={20} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 14, marginTop: 3 }}>
            {followersEnabled ? `${user.followers_count} pengikut · ` : ''}
            {user.friends_count} teman · <Text style={{ color: accent }}>Lvl {user.level}</Text>
          </Text>
          {user.bio ? (
            <Text style={{ color: palette.text, fontSize: 13, textAlign: 'center', marginTop: 8, paddingHorizontal: 16 }}>
              {user.bio}
            </Text>
          ) : null}
        </View>

        {/* CREATOR PRESET: Creator Journey Stats & XP Bar */}
        {preset === 'creator' && (
          <View style={[styles.creatorBox, { backgroundColor: palette.elevated, borderColor: `${accent}66` }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ color: accent, fontWeight: '800', fontSize: 12 }}>Creator Journey · {user.total_xp} XP</Text>
              <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 12 }}>{xpPct}%</Text>
            </View>
            <View style={{ height: 8, borderRadius: 99, backgroundColor: palette.surface, overflow: 'hidden' }}>
              <View style={{ height: 8, width: `${xpPct}%`, backgroundColor: accent }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 10 }}>
              <Text style={{ color: palette.text, fontSize: 12 }}><Text style={{ fontWeight: '800' }}>{user.posts_count}</Text> Posts</Text>
              <Text style={{ color: palette.text, fontSize: 12 }}><Text style={{ fontWeight: '800' }}>{reels.length}</Text> Reels</Text>
              <Text style={{ color: palette.text, fontSize: 12 }}><Text style={{ fontWeight: '800' }}>{user.friends_count}</Text> Teman</Text>
            </View>
          </View>
        )}

        {/* Action Buttons styled with Profile Accent Color */}
        <View style={styles.actionRow}>
          <Pressable onPress={openAddStory} style={[styles.primaryBtn, { backgroundColor: accent }]}>
            <Plus size={17} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 14 }}>Tambahkan ke cerita</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/identity-studio')}
            style={[styles.secondaryBtn, { backgroundColor: palette.elevated }]}
          >
            <Pencil size={15} color={palette.text} />
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Edit profil</Text>
          </Pressable>
        </View>

        {/* Direct Profile Status Composer Strip */}
        <View style={[styles.profileComposer, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          <Avatar uri={user.avatar_url} name={user.display_name} size={36} />
          <Pressable
            onPress={() => setComposerOpen(true)}
            style={[styles.composerPill, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Text style={{ color: palette.muted, fontSize: 13 }} numberOfLines={1}>
              Buat status langsung dari profil Anda...
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setComposerOpen(true);
              setTimeout(pickPostMedia, 200);
            }}
            style={[styles.composerPhotoBtn, { backgroundColor: palette.violetSoft }]}
            accessibilityLabel="Pilih Foto atau Video"
          >
            <ImageIcon size={18} color={palette.violet} />
          </Pressable>
        </View>

        {/* SHOWCASE PRESET: Featured Gallery Strip right on top */}
        {preset === 'showcase' && photos.length > 0 && tab === 'all' && (
          <View style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text style={{ color: accent, fontWeight: '800', fontSize: 14 }}>Showcase Gallery</Text>
              <Pressable onPress={() => setTab('photos')}>
                <Text style={{ color: accent, fontWeight: '700', fontSize: 12 }}>Lihat semua</Text>
              </Pressable>
            </View>
            <View style={styles.photoGrid}>
              {photos.slice(0, 3).map((ph) => {
                const u = resolveMediaUrl(ph.url);
                if (!u) return null;
                return (
                  <Pressable key={ph.id} onPress={() => setViewerImg(u)} style={styles.photoCell}>
                    <Image source={{ uri: u }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  </Pressable>
                );
              })}
            </View>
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
                style={[styles.tabPill, active && { backgroundColor: `${accent}26`, borderWidth: 1, borderColor: accent }]}
              >
                <Text style={{ color: active ? accent : palette.muted, fontWeight: '800', fontSize: 14 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Sekilas + Friends + Sorotan (Facebook-style Profile Sections) */}
        {tab === 'all' && (
          <>
            <View style={[styles.friendsSection, { borderTopColor: palette.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Sekilas</Text>
                <Pressable onPress={() => router.push('/identity-studio')} hitSlop={8}>
                  <Text style={{ color: accent, fontWeight: '700', fontSize: 14 }}>Lihat semua</Text>
                </Pressable>
              </View>
              <View style={{ gap: 11 }}>
                {birthdateLabel && (
                  <View style={styles.introRow}>
                    <Cake size={19} color={palette.muted} />
                    <Text style={[styles.introText, { color: palette.text }]}>
                      Lahir <Text style={{ fontWeight: '700' }}>{birthdateLabel}</Text>
                    </Text>
                  </View>
                )}
                {friends.length > 0 && (
                  <Pressable onPress={() => router.push('/(tabs)/friends-tab')} style={{ gap: 6 }}>
                    <View style={styles.introRow}>
                      <Users size={19} color={palette.muted} />
                      <Text style={[styles.introText, { color: palette.text, fontWeight: '700' }]}>
                        {user.friends_count || friends.length} teman
                      </Text>
                    </View>
                    <View style={styles.miniMutualRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {friends.slice(0, 2).map((fr, idx) => (
                          <View
                            key={fr.user_id}
                            style={[styles.miniAvatarWrap, { borderColor: palette.surface, marginLeft: idx === 0 ? 0 : -7 }]}
                          >
                            <Avatar uri={fr.avatar_url} name={fr.display_name} size={22} />
                          </View>
                        ))}
                      </View>
                      <Text style={{ color: palette.muted, fontSize: 13, flex: 1 }} numberOfLines={1}>
                        {friendPreviewNames}
                      </Text>
                    </View>
                  </Pressable>
                )}
                {user.location ? (
                  <View style={styles.introRow}>
                    <MapPin size={19} color={palette.muted} />
                    <Text style={[styles.introText, { color: palette.text }]}>
                      Tinggal di <Text style={{ fontWeight: '700' }}>{user.location}</Text>
                    </Text>
                  </View>
                ) : null}
                {likedNames.length > 0 && (
                  <View style={styles.introRow}>
                    <Heart size={19} color={palette.muted} />
                    <Text style={[styles.introText, { color: palette.text }]} numberOfLines={2}>
                      Suka{' '}
                      <Text style={{ fontWeight: '700' }}>
                        {likedNames.length === 1
                          ? likedNames[0]
                          : `${likedNames.slice(0, -1).join(', ')} dan ${likedNames[likedNames.length - 1]}`}
                      </Text>
                    </Text>
                  </View>
                )}
                {followersEnabled && (
                  <View style={styles.introRow}>
                    <Rss size={19} color={palette.muted} />
                    <Text style={[styles.introText, { color: palette.text }]}>
                      Diikuti oleh <Text style={{ fontWeight: '700' }}>{user.followers_count} orang</Text>
                    </Text>
                  </View>
                )}
                {igHandle ? (
                  <Pressable
                    onPress={() => Linking.openURL(`https://instagram.com/${encodeURIComponent(igHandle)}`).catch(() => {})}
                    style={styles.introRow}
                  >
                    <AtSign size={19} color={palette.muted} />
                    <Text style={[styles.introText, { color: palette.text, fontWeight: '700' }]} numberOfLines={1}>
                      {igHandle}
                    </Text>
                  </Pressable>
                ) : null}
                {user.website ? (
                  <Pressable
                    onPress={() => {
                      const url = /^https?:\/\//i.test(user.website!) ? user.website! : `https://${user.website}`;
                      Linking.openURL(url).catch(() => {});
                    }}
                    style={styles.introRow}
                  >
                    <Globe size={19} color={palette.muted} />
                    <Text style={[styles.introText, { color: palette.text, fontWeight: '700' }]} numberOfLines={1}>
                      {user.website.replace(/^https?:\/\//i, '')}
                    </Text>
                  </Pressable>
                ) : null}
                {!birthdateLabel && !user.location && !igHandle && !user.website && friends.length === 0 && likedNames.length === 0 && (
                  <View style={styles.introRow}>
                    <Calendar size={19} color={palette.muted} />
                    <Text style={[styles.introText, { color: palette.muted }]}>@{user.username} di NUVORA</Text>
                  </View>
                )}
              </View>
            </View>

            <View style={[styles.friendsSection, { borderTopColor: palette.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Teman</Text>
                <Pressable onPress={() => router.push('/(tabs)/friends-tab')} hitSlop={8}>
                  <Text style={{ color: accent, fontWeight: '700', fontSize: 14 }}>Lihat semua</Text>
                </Pressable>
              </View>
              {friends.length === 0 ? (
                <Text style={{ color: palette.muted, fontSize: 13 }}>Belum ada teman. Cari teman di menu Explore!</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {friends.map((fr) => {
                    const mutual = Number(fr.mutual_count || fr.mutual_friends_count || 0);
                    const hasStory = Boolean(fr.has_active_story || fr.has_story || fr.active_story);
                    return (
                      <Pressable
                        key={fr.user_id}
                        onPress={() => router.push(`/user/${fr.username}`)}
                        style={styles.friendItem}
                      >
                        <View style={[styles.friendRing, { borderColor: hasStory ? '#1877F2' : accent }]}>
                          <Avatar uri={fr.avatar_url} name={fr.display_name} size={66} />
                        </View>
                        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12, marginTop: 6, textAlign: 'center' }} numberOfLines={2}>
                          {fr.display_name}
                        </Text>
                        {mutual > 0 && (
                          <Text style={{ color: palette.muted, fontSize: 11, marginTop: 2, textAlign: 'center' }} numberOfLines={2}>
                            {mutual} teman bersama
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <View style={[styles.friendsSection, { borderTopColor: palette.border }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Sorotan</Text>
                <Pressable onPress={() => setHighlightModalOpen(true)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Plus size={15} color={accent} />
                  <Text style={{ color: accent, fontWeight: '700', fontSize: 14 }}>Tambah</Text>
                </Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {highlights.map((hl, idx) => {
                  const imgUri = resolveMediaUrl(hl.cover_url || hl.media_url);
                  const title = hl.title || hl.caption || `Sorotan ${idx + 1}`;
                  return (
                    <Pressable
                      key={hl.id || String(idx)}
                      onPress={() => {
                        setActiveHighlight(hl);
                        setActiveSlideIdx(0);
                      }}
                      style={[styles.highlightCard, { backgroundColor: palette.elevated, borderColor: palette.border }]}
                    >
                      {imgUri ? (
                        <Image source={{ uri: imgUri }} style={styles.highlightImg} resizeMode="cover" />
                      ) : (
                        <View style={[styles.highlightImg, { backgroundColor: `${accent}55`, alignItems: 'center', justifyContent: 'center', padding: 10 }]}>
                          <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700', textAlign: 'center' }} numberOfLines={4}>
                            {title}
                          </Text>
                        </View>
                      )}
                      {hl.id && (
                        <Pressable
                          onPress={() => deleteHighlight(hl.id)}
                          hitSlop={6}
                          accessibilityLabel="Hapus sorotan"
                          style={styles.highlightDelBtn}
                        >
                          <X size={13} color="#FFF" />
                        </Pressable>
                      )}
                      <View style={styles.highlightScrim}>
                        <Text style={styles.highlightTitle} numberOfLines={1}>
                          {title}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => setHighlightModalOpen(true)}
                  accessibilityLabel="Tambah sorotan baru"
                  style={[styles.highlightCard, styles.highlightAddCard, { backgroundColor: palette.elevated, borderColor: palette.border }]}
                >
                  <View style={[styles.highlightAddIcon, { backgroundColor: `${accent}22` }]}>
                    <Plus size={22} color={accent} />
                  </View>
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700', marginTop: 8 }}>Baru</Text>
                </Pressable>
              </ScrollView>
            </View>
          </>
        )}
      </View>

      {/* Tab Content */}
      <View style={{ padding: 14 }}>
        {loading && posts.length === 0 ? (
          <ActivityIndicator color={accent} style={{ marginTop: 24 }} />
        ) : tab === 'photos' ? (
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
                    <Film size={32} color={accent} />
                  </View>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13, marginTop: 8 }} numberOfLines={1}>
                    {rl.caption || 'NUVORA Reel'}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 11, marginTop: 2 }}>
                    {rl.likes_count} likes · {rl.comments_count} comments
                  </Text>
                </Pressable>
              ))}
            </View>
          )
        ) : posts.length === 0 ? (
          <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 20 }}>Belum ada postingan.</Text>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              palette={palette}
              allowPin
              onReact={async (pid, type) => {
                const res = await apiRequest(`/posts/${pid}/react`, { method: 'POST', body: { type } });
                setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, user_reaction: res.reaction.active, reactions_count: res.reaction.count } : x)));
              }}
              onBookmark={async (pid) => {
                const res = await apiRequest(`/posts/${pid}/bookmark`, { method: 'POST' });
                setPosts((prev) => prev.map((x) => (x.id === pid ? { ...x, is_bookmarked: res.bookmarked ? 1 : 0 } : x)));
              }}
              onOpen={(pid) => router.push(`/post/${pid}`)}
              onOpenProfile={(uname) => router.push(`/user/${uname}`)}
              onRemoved={(pid) => setPosts((prev) => prev.filter((x) => x.id !== pid))}
            />
          ))
        )}
      </View>

      {/* Direct Profile Status Composer Modal */}
      <Modal visible={composerOpen} animationType="slide" transparent onRequestClose={() => !posting && setComposerOpen(false)}>
        <View style={styles.composerBackdrop}>
          <View style={[styles.composerSheet, { backgroundColor: palette.surface }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Buat Status di Profil</Text>
              <Pressable onPress={() => !posting && setComposerOpen(false)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>
            <TextInput
              value={postText}
              onChangeText={setPostText}
              multiline
              blurOnSubmit={false}
              placeholder={`Apa yang sedang Anda pikirkan, ${user.display_name}?`}
              placeholderTextColor={palette.muted}
              style={[styles.composerInput, { backgroundColor: palette.elevated, color: palette.text }]}
            />
            <MentionPicker
              text={postText}
              palette={palette}
              allowHighlight
              onSelect={setPostText}
            />
            {postMedia && (
              <View style={[styles.mediaPreviewBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                {postMedia.kind === 'image' ? (
                  <Image source={{ uri: postMedia.uri }} style={{ width: 54, height: 54, borderRadius: 10 }} resizeMode="cover" />
                ) : (
                  <View style={{ width: 54, height: 54, borderRadius: 10, backgroundColor: '#0A0C14', alignItems: 'center', justifyContent: 'center' }}>
                    <Film size={22} color={palette.violet} />
                  </View>
                )}
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {postMedia.name}
                </Text>
                <Pressable onPress={() => setPostMedia(null)} style={{ padding: 6 }}>
                  <X size={18} color={palette.muted} />
                </Pressable>
              </View>
            )}
            {posting && postMedia && (
              <View style={{ marginTop: 10 }}>
                <Text style={{ color: palette.mint, fontSize: 12, fontWeight: '700', marginBottom: 4 }}>
                  Mengunggah media... {uploadPct}%
                </Text>
                <View style={{ height: 6, borderRadius: 99, backgroundColor: palette.elevated, overflow: 'hidden' }}>
                  <View style={{ height: 6, width: `${uploadPct}%`, backgroundColor: palette.mint }} />
                </View>
              </View>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {([
                  ['public', 'Publik'],
                  ['friends', 'Teman'],
                  ['private', 'Privat'],
                ] as const).map(([v, lbl]) => (
                  <Pressable
                    key={v}
                    onPress={() => setPostVis(v)}
                    style={[
                      styles.visChip,
                      {
                        backgroundColor: postVis === v ? palette.violetSoft : palette.elevated,
                        borderColor: postVis === v ? palette.violet : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: postVis === v ? palette.violet : palette.muted, fontSize: 11, fontWeight: '700' }}>
                      {lbl}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                onPress={pickPostMedia}
                disabled={posting}
                style={[styles.visChip, { backgroundColor: palette.elevated, borderColor: palette.border, flexDirection: 'row', alignItems: 'center', gap: 5 }]}
              >
                <ImageIcon size={14} color={palette.mint} />
                <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Media</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={submitProfilePost}
              disabled={posting || (!postText.trim() && !postMedia)}
              style={[styles.postSubmitBtn, { backgroundColor: accent, opacity: posting || (!postText.trim() && !postMedia) ? 0.55 : 1 }]}
            >
              {posting ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <>
                  <Send size={16} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>Terbitkan Status</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Tambah Sorotan Modal */}
      <Modal visible={highlightModalOpen} animationType="slide" transparent onRequestClose={() => !savingHighlight && setHighlightModalOpen(false)}>
        <View style={styles.composerBackdrop}>
          <View style={[styles.composerSheet, { backgroundColor: palette.surface }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Tambah Sorotan</Text>
              <Pressable onPress={() => !savingHighlight && setHighlightModalOpen(false)} hitSlop={8}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700', marginBottom: 6 }}>Judul Sorotan</Text>
            <TextInput
              value={highlightTitle}
              onChangeText={setHighlightTitle}
              maxLength={80}
              placeholder="Mis. Liburan, Game, Momen"
              placeholderTextColor={palette.muted}
              style={{ borderRadius: 12, padding: 12, fontSize: 15, backgroundColor: palette.elevated, color: palette.text, marginBottom: 12 }}
            />
            <Pressable
              onPress={pickHighlightCover}
              disabled={savingHighlight}
              style={[styles.mediaPreviewBox, { backgroundColor: palette.elevated, borderColor: palette.border, marginTop: 0 }]}
            >
              {highlightCover ? (
                <Image source={{ uri: highlightCover.uri }} style={{ width: 48, height: 64, borderRadius: 8 }} resizeMode="cover" />
              ) : (
                <View style={{ width: 48, height: 64, borderRadius: 8, backgroundColor: `${accent}22`, alignItems: 'center', justifyContent: 'center' }}>
                  <ImageIcon size={20} color={accent} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>
                  {highlightCover ? 'Ganti Foto Sampul' : 'Pilih Foto Sampul Sorotan'}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 11, marginTop: 2 }}>
                  Rasio vertikal 9:16 direkomendasikan
                </Text>
              </View>
            </Pressable>
            <Pressable
              onPress={submitHighlight}
              disabled={savingHighlight || !highlightTitle.trim() || !highlightCover}
              style={[styles.postSubmitBtn, { backgroundColor: accent, opacity: savingHighlight || !highlightTitle.trim() || !highlightCover ? 0.55 : 1 }]}
            >
              {savingHighlight ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>Simpan Sorotan</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Multi-Slide Story Highlight Viewer Modal */}
      <Modal visible={Boolean(activeHighlight)} animationType="fade" transparent onRequestClose={() => setActiveHighlight(null)}>
        {activeHighlight && (() => {
          const slides: any[] =
            Array.isArray(activeHighlight.items) && activeHighlight.items.length > 0
              ? activeHighlight.items
              : [{ id: 'cover', media_url: activeHighlight.cover_url || activeHighlight.media_url, caption: activeHighlight.title }];
          const safeIdx = Math.min(activeSlideIdx, Math.max(0, slides.length - 1));
          const curSlide = slides[safeIdx];
          const slideUri = resolveMediaUrl(curSlide?.media_url || activeHighlight.cover_url);
          return (
            <View style={{ flex: 1, backgroundColor: '#05070E', paddingTop: 44, paddingBottom: 24, paddingHorizontal: 14 }}>
              {/* Progress bars */}
              <View style={{ flexDirection: 'row', gap: 4, marginBottom: 12 }}>
                {slides.map((sl: any, i: number) => (
                  <View
                    key={sl.id || String(i)}
                    style={{
                      flex: 1,
                      height: 3,
                      borderRadius: 99,
                      backgroundColor: i <= safeIdx ? '#48D9C1' : 'rgba(255,255,255,0.25)',
                    }}
                  />
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>
                  {activeHighlight.title} ({safeIdx + 1}/{slides.length})
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pressable
                    onPress={addSlideToActiveHighlight}
                    disabled={addingSlide}
                    style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(128,103,235,0.35)' }}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
                      {addingSlide ? 'Mengunggah...' : '+ Slide'}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => setActiveHighlight(null)} hitSlop={8}>
                    <X size={24} color="#FFF" />
                  </Pressable>
                </View>
              </View>

              <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: '#111424', justifyContent: 'center', alignItems: 'center' }}>
                {slideUri ? (
                  <Image source={{ uri: slideUri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
                ) : (
                  <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '700', padding: 20, textAlign: 'center' }}>
                    {curSlide?.caption || activeHighlight.title}
                  </Text>
                )}
                {/* Left / Right tap zones */}
                <Pressable
                  onPress={() => setActiveSlideIdx((i: number) => Math.max(0, i - 1))}
                  style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '32%' }}
                />
                <Pressable
                  onPress={() => {
                    if (safeIdx + 1 >= slides.length) {
                      setActiveHighlight(null);
                    } else {
                      setActiveSlideIdx(safeIdx + 1);
                    }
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
  coverWrap: { height: 175, width: '100%', position: 'relative', backgroundColor: '#191C28' },
  coverImg: { width: '100%', height: '100%' },
  presetBadge: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  coverCamBtn: { position: 'absolute', right: 14, bottom: 26, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(17,19,27,0.75)', alignItems: 'center', justifyContent: 'center' },
  profileSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -18, paddingHorizontal: 16, paddingBottom: 16 },
  avatarCenterWrap: { alignItems: 'center', marginTop: -74 },
  thoughtBubble: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, marginBottom: -12, zIndex: 5, maxWidth: 200, elevation: 4 },
  avatarRing: { borderWidth: 4, borderRadius: 999, padding: 2, position: 'relative' },
  avatarCamBtn: { position: 'absolute', right: 0, bottom: 2, width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  nameCenter: { alignItems: 'center', marginTop: 10 },
  displayName: { fontSize: 23, fontWeight: '800' },
  creatorBox: { marginTop: 12, padding: 12, borderRadius: 14, borderWidth: 1 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  primaryBtn: { flex: 1.35, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10 },
  secondaryBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10 },
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 16, paddingBottom: 4 },
  tabPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99 },
  friendsSection: { marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.18)' },
  introRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  introText: { fontSize: 14, flex: 1, lineHeight: 20 },
  miniMutualRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 31 },
  miniAvatarWrap: { borderRadius: 99, borderWidth: 2, overflow: 'hidden' },
  friendItem: { width: 82, alignItems: 'center', marginRight: 12 },
  friendRing: { padding: 2, borderRadius: 99, borderWidth: 2.5 },
  highlightCard: { width: 112, height: 186, borderRadius: 14, overflow: 'hidden', borderWidth: 1, marginRight: 10, position: 'relative' },
  highlightImg: { width: '100%', height: '100%' },
  highlightDelBtn: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.62)', alignItems: 'center', justifyContent: 'center', zIndex: 4 },
  highlightAddCard: { alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed' },
  highlightAddIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  highlightScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingVertical: 8, backgroundColor: 'rgba(0,0,0,0.52)' },
  highlightTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  photoCell: { width: '31.8%', aspectRatio: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: '#191C28' },
  reelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reelTile: { width: '48.2%', borderRadius: Radius.md, borderWidth: 1, padding: 10 },
  reelThumb: { height: 130, borderRadius: 10, backgroundColor: '#0A0C14', alignItems: 'center', justifyContent: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  profileComposer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 10, borderRadius: 14, borderWidth: 1 },
  composerPill: { flex: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 99, borderWidth: 1 },
  composerPhotoBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  composerBackdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  composerSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 28 },
  composerInput: { borderRadius: 14, padding: 12, minHeight: 110, fontSize: 15, textAlignVertical: 'top' },
  mediaPreviewBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, padding: 8, borderRadius: 12, borderWidth: 1 },
  visChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, borderWidth: 1 },
  postSubmitBtn: { marginTop: 14, borderRadius: 99, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
