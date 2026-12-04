import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, Film, MessageCircle, UserPlus, X } from 'lucide-react-native';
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
  const moodText = data.latest_mood?.note || data.latest_mood?.mood_label || '';

  const addFriend = async () => {
    try {
      await apiRequest('/friends/request', { method: 'POST', body: { user_id: p.user_id } });
      Alert.alert('Friend Request', 'Permintaan pertemanan terkirim!');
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
              fallbackColor={palette.text}
              fontSize={22}
              fontWeight="800"
            />
            {Boolean(p.is_verified) && <BadgeCheck size={19} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 13, marginTop: 3 }}>
            {p.friends_count} teman · @{p.username}
          </Text>
          {p.bio ? <Text style={{ color: palette.text, marginTop: 8, textAlign: 'center' }}>{p.bio}</Text> : null}
        </View>

        {!data.is_own && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            {data.is_friend ? (
              <View style={[styles.btn, { flex: 1, backgroundColor: palette.mintSoft }]}>
                <Text style={{ color: palette.mint, fontWeight: '700' }}>Teman</Text>
              </View>
            ) : data.friendship?.status === 'pending' ? (
              <View style={[styles.btn, { flex: 1, backgroundColor: palette.elevated }]}>
                <Text style={{ color: palette.muted, fontWeight: '700' }}>Menunggu Konfirmasi</Text>
              </View>
            ) : data.friend_requests_closed ? (
              <View style={[styles.btn, { flex: 1, backgroundColor: palette.elevated }]}>
                <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 12 }}>Permintaan Pertemanan Ditutup</Text>
              </View>
            ) : (
              <Pressable onPress={addFriend} style={[styles.btn, { flex: 1, backgroundColor: accent, flexDirection: 'row', gap: 6 }]}>
                <UserPlus size={16} color="#FFF" />
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Tambah Teman</Text>
              </Pressable>
            )}
            <Pressable onPress={startChat} style={[styles.btn, { backgroundColor: palette.elevated, paddingHorizontal: 18, flexDirection: 'row', gap: 6 }]}>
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
                style={[styles.tabPill, active && { backgroundColor: palette.violetSoft }]}
              >
                <Text style={{ color: active ? palette.violet : palette.muted, fontWeight: '800', fontSize: 14 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'all' && friends.length > 0 && (
          <View style={styles.friendsSection}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Teman ({p.friends_count})</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {friends.map((fr) => (
                <Pressable key={fr.user_id} onPress={() => router.push(`/user/${fr.username}`)} style={styles.friendItem}>
                  <View style={[styles.friendRing, { borderColor: palette.violet }]}>
                    <Avatar uri={fr.avatar_url} name={fr.display_name} size={58} />
                  </View>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12, marginTop: 5, textAlign: 'center' }} numberOfLines={1}>
                    {fr.display_name}
                  </Text>
                </Pressable>
              ))}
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
  coverWrap: { height: 170, width: '100%', backgroundColor: '#191C28' },
  coverImg: { width: '100%', height: '100%' },
  profileSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -18, paddingHorizontal: 16, paddingBottom: 16 },
  avatarCenterWrap: { alignItems: 'center', marginTop: -66 },
  thoughtBubble: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, borderWidth: 1, marginBottom: -10, zIndex: 5, maxWidth: 200 },
  avatarRing: { borderWidth: 4, borderRadius: 999, padding: 2 },
  btn: { paddingVertical: 11, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tabPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99 },
  friendsSection: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.18)' },
  friendItem: { width: 74, alignItems: 'center', marginRight: 12 },
  friendRing: { padding: 2, borderRadius: 99, borderWidth: 2 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  photoCell: { width: '31.8%', aspectRatio: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: '#191C28' },
  reelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reelTile: { width: '48.2%', borderRadius: Radius.md, borderWidth: 1, padding: 10 },
  reelThumb: { height: 125, borderRadius: 10, backgroundColor: '#0A0C14', alignItems: 'center', justifyContent: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});
