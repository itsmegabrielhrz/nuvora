import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { BadgeCheck, Camera, Film, Pencil, Plus, X } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { PostItem } from '@/types/models';

export default function ProfileScreen() {
  const { user, theme, refreshMe, triggerOpenStory } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [tab, setTab] = useState<'all' | 'photos' | 'reels'>('all');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [photos, setPhotos] = useState<Array<{ id: string; post_id: string; url: string }>>([]);
  const [reels, setReels] = useState<any[]>([]);
  const [friends, setFriends] = useState<any[]>([]);
  const [moodText, setMoodText] = useState<string>('Sedang memikirkan...');
  const [loading, setLoading] = useState(true);
  const [viewerImg, setViewerImg] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!user?.username) return;
    setLoading(true);
    try {
      const res = await apiRequest<any>(`/profile/${encodeURIComponent(user.username)}`);
      setPosts(res.posts || []);
      setPhotos(res.photos || []);
      setReels(res.reels || []);
      setFriends(res.friends || []);
      const md = res.latest_mood;
      if (md?.note) setMoodText(md.note);
      else if (md?.mood_label) setMoodText(md.mood_label);
      else setMoodText('Sedang memikirkan...');
      await refreshMe().catch(() => {});
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, [user?.username, refreshMe]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (!user) return null;

  const accent = user.accent_color || palette.violet;
  const coverUri = resolveMediaUrl(user.cover_url);

  const openAddStory = () => {
    triggerOpenStory();
    router.push('/(tabs)');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ paddingBottom: 42 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadProfile} tintColor={palette.violet} />}
    >
      {/* Cover Photo + Camera Button */}
      <View style={styles.coverWrap}>
        {coverUri ? (
          <Image source={{ uri: coverUri }} style={styles.coverImg} resizeMode="cover" />
        ) : (
          <View style={[styles.coverImg, { backgroundColor: accent }]} />
        )}
        <Pressable onPress={() => router.push('/identity-studio')} style={styles.coverCamBtn} accessibilityLabel="Change cover">
          <Camera size={17} color="#FFF" />
        </Pressable>
      </View>

      {/* Rounded Profile Sheet Card (Matches Image 1) */}
      <View style={[styles.profileSheet, { backgroundColor: palette.surface }]}>
        {/* Floating Mood / Thought Bubble + Centered Circular Avatar */}
        <View style={styles.avatarCenterWrap}>
          <Pressable
            onPress={() => router.push('/moodspace')}
            style={[styles.thoughtBubble, { backgroundColor: palette.elevated, borderColor: palette.border }]}
          >
            <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600', textAlign: 'center' }} numberOfLines={2}>
              {moodText}
            </Text>
          </Pressable>

          <View style={[styles.avatarRing, { borderColor: palette.surface, backgroundColor: palette.surface }]}>
            <Avatar uri={user.avatar_url} name={user.display_name} size={112} />
            <Pressable
              onPress={() => router.push('/identity-studio')}
              style={[styles.avatarCamBtn, { backgroundColor: palette.elevated, borderColor: palette.surface }]}
              accessibilityLabel="Change profile photo"
            >
              <Camera size={16} color={palette.text} />
            </Pressable>
          </View>
        </View>

        {/* Centered Name + Verified + Friends Count */}
        <View style={styles.nameCenter}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.displayName, { color: palette.text }]}>{user.display_name}</Text>
            {Boolean(user.is_verified) && <BadgeCheck size={20} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 14, marginTop: 3 }}>
            {user.friends_count} teman
          </Text>
          {user.bio ? (
            <Text style={{ color: palette.text, fontSize: 13, textAlign: 'center', marginTop: 8, paddingHorizontal: 16 }}>
              {user.bio}
            </Text>
          ) : null}
        </View>

        {/* Action Buttons: + Tambahkan ke cerita | Edit profil */}
        <View style={styles.actionRow}>
          <Pressable onPress={openAddStory} style={[styles.primaryBtn, { backgroundColor: '#1877F2' }]}>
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

        {/* Friends Strip (Like Image 1) */}
        {tab === 'all' && (
          <View style={styles.friendsSection}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Teman</Text>
              <Pressable onPress={() => router.push('/(tabs)/friends-tab')}>
                <Text style={{ color: '#3B82F6', fontWeight: '700', fontSize: 13 }}>Lihat semua</Text>
              </Pressable>
            </View>
            {friends.length === 0 ? (
              <Text style={{ color: palette.muted, fontSize: 13 }}>Belum ada teman. Cari teman di menu Explore!</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {friends.map((fr) => (
                  <Pressable
                    key={fr.user_id}
                    onPress={() => router.push(`/user/${fr.username}`)}
                    style={styles.friendItem}
                  >
                    <View style={[styles.friendRing, { borderColor: palette.violet }]}>
                      <Avatar uri={fr.avatar_url} name={fr.display_name} size={62} />
                    </View>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12, marginTop: 6, textAlign: 'center' }} numberOfLines={2}>
                      {fr.display_name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        )}
      </View>

      {/* Tab Content */}
      <View style={{ padding: 14 }}>
        {loading && posts.length === 0 ? (
          <ActivityIndicator color={palette.violet} style={{ marginTop: 24 }} />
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
                    <Film size={32} color={palette.violet} />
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

      {/* Photo Lightbox */}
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
  coverCamBtn: { position: 'absolute', right: 14, bottom: 26, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(17,19,27,0.75)', alignItems: 'center', justifyContent: 'center' },
  profileSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -18, paddingHorizontal: 16, paddingBottom: 16 },
  avatarCenterWrap: { alignItems: 'center', marginTop: -74 },
  thoughtBubble: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, marginBottom: -12, zIndex: 5, maxWidth: 200, elevation: 4 },
  avatarRing: { borderWidth: 4, borderRadius: 999, padding: 2, position: 'relative' },
  avatarCamBtn: { position: 'absolute', right: 0, bottom: 2, width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  nameCenter: { alignItems: 'center', marginTop: 10 },
  displayName: { fontSize: 23, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  primaryBtn: { flex: 1.35, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10 },
  secondaryBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 10 },
  tabRow: { flexDirection: 'row', gap: 8, marginTop: 16, paddingBottom: 4 },
  tabPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99 },
  friendsSection: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.18)' },
  friendItem: { width: 78, alignItems: 'center', marginRight: 12 },
  friendRing: { padding: 2, borderRadius: 99, borderWidth: 2 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  photoCell: { width: '31.8%', aspectRatio: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: '#191C28' },
  reelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reelTile: { width: '48.2%', borderRadius: Radius.md, borderWidth: 1, padding: 10 },
  reelThumb: { height: 130, borderRadius: 10, backgroundColor: '#0A0C14', alignItems: 'center', justifyContent: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});
