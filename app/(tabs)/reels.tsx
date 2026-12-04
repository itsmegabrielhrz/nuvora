import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Audio, ResizeMode, Video } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { Film, Heart, MessageCircle, Plus, Send, Share2, X } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { SwipeTabView } from '@/components/SwipeTabView';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

const SCREEN_H = Dimensions.get('window').height - 84;

export default function ReelsScreen() {
  const { user, theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [reels, setReels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

  // Upload Reel Modal with Preview & Progress Bar
  const [uploadOpen, setUploadOpen] = useState(false);
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Reel Comments Modal
  const [commentReelId, setCommentReelId] = useState<string | null>(null);
  const [reelComments, setReelComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState('');

  const loadReels = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ reels: any[] }>('/reels');
      setReels(res.reels || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    Audio.setAudioModeAsync({ playsInSilentModeIOS: true }).catch(() => {});
    loadReels();
  }, [loadReels]);

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems && viewableItems.length > 0 && typeof viewableItems[0].index === 'number') {
      setActiveIndex(viewableItems[0].index);
    }
  }).current;

  const pickVideo = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]) {
      setVideoUri(res.assets[0].uri);
    }
  };

  const publishReel = async () => {
    if (!videoUri) {
      Alert.alert('Choose Video', 'Please select a video first.');
      return;
    }
    setUploading(true);
    setUploadPct(0);
    try {
      const fd = new FormData();
      fd.append('caption', caption.trim());
      fd.append('visibility', 'public');
      fd.append('video', { uri: videoUri, name: 'reel.mp4', type: 'video/mp4' } as any);
      await uploadWithProgress('/reels', fd, setUploadPct);
      setVideoUri(null);
      setCaption('');
      setUploadPct(0);
      setUploadOpen(false);
      loadReels();
      Alert.alert('Reel Published', 'Your reel is now live!');
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Unable to upload reel.');
    } finally {
      setUploading(false);
    }
  };

  const toggleLike = async (id: string) => {
    try {
      const res = await apiRequest<{ like: { liked: boolean; count: number } }>(`/reels/${id}/like`, { method: 'POST' });
      setReels((prev) => prev.map((r) => (r.id === id ? { ...r, is_liked: res.like.liked ? 1 : 0, likes_count: res.like.count } : r)));
    } catch {}
  };

  const openComments = async (id: string) => {
    setCommentReelId(id);
    try {
      const res = await apiRequest<{ comments: any[] }>(`/reels/${id}/comments`);
      setReelComments(res.comments || []);
    } catch {
      setReelComments([]);
    }
  };

  const postComment = async () => {
    if (!commentReelId || !commentText.trim()) return;
    try {
      const res = await apiRequest<{ comment: any }>(`/reels/${commentReelId}/comments`, {
        method: 'POST',
        body: { content: commentText.trim() },
      });
      setReelComments((prev) => [...prev, res.comment]);
      setReels((prev) => prev.map((r) => (r.id === commentReelId ? { ...r, comments_count: res.comment.count } : r)));
      setCommentText('');
    } catch {}
  };

  return (
    <SwipeTabView currentIndex={1}>
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {/* Top Overlay Header */}
      <View style={styles.topHeader}>
        <Text style={styles.topTitle}>NUVORA Reels</Text>
        <Pressable onPress={() => setUploadOpen(true)} style={[styles.uploadPill, { backgroundColor: palette.violet }]}>
          <Plus size={16} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Upload</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.violet} />
        </View>
      ) : reels.length === 0 ? (
        <View style={styles.center}>
          <Film size={44} color={palette.violet} />
          <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 12 }}>No Reels Yet</Text>
          <Text style={{ color: '#A7AABC', marginTop: 6, textAlign: 'center', paddingHorizontal: 32 }}>
            Be the first to share a vertical video reel on NUVORA!
          </Text>
          <Pressable onPress={() => setUploadOpen(true)} style={[styles.uploadPill, { backgroundColor: palette.violet, marginTop: 16 }]}>
            <Text style={{ color: '#FFF', fontWeight: '700' }}>Upload First Reel</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={reels}
          keyExtractor={(item) => item.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToAlignment="start"
          decelerationRate="fast"
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          renderItem={({ item, index }) => {
            const vidUrl = resolveMediaUrl(item.video_url);
            return (
            <View style={{ height: SCREEN_H, width: '100%', backgroundColor: '#000' }}>
              {vidUrl ? (
                <Video
                  source={{ uri: vidUrl }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode={ResizeMode.CONTAIN}
                  isLooping
                  shouldPlay={index === activeIndex}
                  isMuted={false}
                  useNativeControls
                />
              ) : (
                <View style={styles.center}>
                  <Text style={{ color: '#A7AABC' }}>Video unavailable</Text>
                </View>
              )}
              <View style={styles.overlayBottom}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Pressable onPress={() => router.push(`/user/${item.username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar uri={item.avatar_url} name={item.display_name} size={36} />
                    <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>@{item.username}</Text>
                  </Pressable>
                  {item.caption ? <Text style={{ color: '#FFF', marginTop: 8, fontSize: 14 }}>{item.caption}</Text> : null}
                </View>

                <View style={styles.sideActions}>
                  <Pressable onPress={() => toggleLike(item.id)} style={styles.sideBtn}>
                    <Heart size={26} color={item.is_liked ? '#EF4444' : '#FFF'} fill={item.is_liked ? '#EF4444' : 'none'} />
                    <Text style={styles.sideCount}>{item.likes_count}</Text>
                  </Pressable>
                  <Pressable onPress={() => openComments(item.id)} style={styles.sideBtn}>
                    <MessageCircle size={26} color="#FFF" />
                    <Text style={styles.sideCount}>{item.comments_count}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => Share.share({ message: `Watch this NUVORA Reel: https://mierunai.dev/reels?id=${item.id}` })}
                    style={styles.sideBtn}
                  >
                    <Share2 size={24} color="#FFF" />
                    <Text style={styles.sideCount}>Share</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );}}
        />
      )}

      {/* Upload Reel Modal with Video Preview & Live Progress Bar */}
      <Modal visible={uploadOpen} animationType="slide" transparent>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: palette.surface }]}>
            <View style={styles.sheetHeader}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17 }}>Upload Reel</Text>
              <Pressable onPress={() => setUploadOpen(false)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>

            {videoUri ? (
              <View style={{ height: 230, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000', marginBottom: 12 }}>
                <Video source={{ uri: videoUri }} style={{ width: '100%', height: '100%' }} useNativeControls resizeMode={ResizeMode.CONTAIN} />
              </View>
            ) : (
              <Pressable onPress={pickVideo} style={[styles.pickBox, { borderColor: palette.violet, backgroundColor: palette.elevated }]}>
                <Film size={28} color={palette.violet} />
                <Text style={{ color: palette.text, fontWeight: '700', marginTop: 8 }}>Pilih Video dari Galeri</Text>
              </Pressable>
            )}

            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Write a caption for your reel..."
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
            />

            {uploading && (
              <View style={{ marginTop: 12 }}>
                <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 6 }}>Uploading reel... {uploadPct}%</Text>
                <View style={{ height: 8, borderRadius: 99, backgroundColor: palette.elevated, overflow: 'hidden' }}>
                  <View style={{ height: 8, width: `${uploadPct}%`, backgroundColor: palette.mint }} />
                </View>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Pressable onPress={pickVideo} style={[styles.btn, { flex: 1, backgroundColor: palette.elevated }]}>
                <Text style={{ color: palette.text, fontWeight: '700' }}>{videoUri ? 'Change Video' : 'Pick Video'}</Text>
              </Pressable>
              <Pressable onPress={publishReel} disabled={uploading || !videoUri} style={[styles.btn, { flex: 1, backgroundColor: palette.violet, opacity: uploading || !videoUri ? 0.5 : 1 }]}>
                <Text style={{ color: '#FFF', fontWeight: '700' }}>{uploading ? `${uploadPct}%` : 'Publish Reel'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Comments Modal */}
      <Modal visible={Boolean(commentReelId)} animationType="slide" transparent>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: palette.surface, maxHeight: '70%' }]}>
            <View style={styles.sheetHeader}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Comments</Text>
              <Pressable onPress={() => setCommentReelId(null)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>
            <FlatList
              data={reelComments}
              keyExtractor={(c) => c.id}
              style={{ maxHeight: 260 }}
              ListEmptyComponent={<Text style={{ color: palette.muted, textAlign: 'center', padding: 20 }}>No comments yet.</Text>}
              renderItem={({ item }) => (
                <View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.border }}>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>{item.display_name}</Text>
                  <Text style={{ color: palette.text, marginTop: 2 }}>{item.content}</Text>
                </View>
              )}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Add a comment..."
                placeholderTextColor={palette.muted}
                style={[styles.input, { flex: 1, backgroundColor: palette.elevated, color: palette.text }]}
              />
              <Pressable onPress={postComment} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: palette.violet, alignItems: 'center', justifyContent: 'center' }}>
                <Send size={18} color="#FFF" />
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
    </SwipeTabView>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    position: 'absolute',
    top: 44,
    left: 16,
    right: 16,
    zIndex: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topTitle: { color: '#FFF', fontSize: 19, fontWeight: '800' },
  uploadPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  overlayBottom: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 58,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  sideActions: { gap: 16, alignItems: 'center' },
  sideBtn: { alignItems: 'center' },
  sideCount: { color: '#FFF', fontSize: 12, fontWeight: '700', marginTop: 3 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  pickBox: { height: 140, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  btn: { borderRadius: Radius.pill, paddingVertical: 12, alignItems: 'center' },
});
