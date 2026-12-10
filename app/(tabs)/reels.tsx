import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Audio, ResizeMode, Video } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import {
  Archive,
  BadgeCheck,
  Copy,
  Film,
  Globe,
  Heart,
  Image as ImageIcon,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Send,
  Share2,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl, uploadWithProgress } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { StyledName } from '@/components/StyledName';
import { SwipeTabView } from '@/components/SwipeTabView';
import { notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

interface PickedMedia {
  uri: string;
  name: string;
  type: string;
}

function buildImageMeta(asset: ImagePicker.ImagePickerAsset): PickedMedia {
  const uri = asset.uri;
  const rawName = (asset.fileName || uri.split('/').pop() || '').toLowerCase();
  const mime = (asset.mimeType || '').toLowerCase();
  if (mime === 'image/gif' || rawName.endsWith('.gif')) return { uri, name: 'comment.gif', type: 'image/gif' };
  if (mime === 'image/png' || rawName.endsWith('.png')) return { uri, name: 'comment.png', type: 'image/png' };
  if (mime === 'image/webp' || rawName.endsWith('.webp')) return { uri, name: 'comment.webp', type: 'image/webp' };
  return { uri, name: 'comment.jpg', type: 'image/jpeg' };
}

export default function ReelsScreen() {
  const user = useAppStore((s) => s.user);
  const theme = useAppStore((s) => s.theme);
  const setPickerActive = useAppStore((s) => s.setPickerActive);
  const triggerEmojiBurst = useAppStore((s) => s.triggerEmojiBurst);
  const userId = user?.id ?? null;
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  // Exact measured viewport height so ONLY 1 video fills the screen at any time (never shows 2 videos!)
  const [viewportH, setViewportH] = useState<number>(Math.round(Dimensions.get('window').height));

  const [reels, setReels] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isFocused, setIsFocused] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);

  // Explicit Video refs & stable viewabilityConfig ref (avoids FlatList re-subscription warning)
  const videoRefs = useRef<Record<string, Video | null>>({});
  const viewabilityConfigRef = useRef({ itemVisiblePercentThreshold: 80 }).current;

  // Double-tap heart pop state
  const lastTapRef = useRef<number>(0);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [heartReelId, setHeartReelId] = useState<string | null>(null);
  const heartScale = useRef(new Animated.Value(0)).current;

  // Upload Reel Modal with Preview & Progress Bar
  const [uploadOpen, setUploadOpen] = useState(false);
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Reel 3-dot Options Sheet, Visibility Picker & Edit Modal
  const [menuReel, setMenuReel] = useState<any | null>(null);
  const [visReel, setVisReel] = useState<any | null>(null);
  const [editReel, setEditReel] = useState<any | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editVis, setEditVis] = useState<'public' | 'friends' | 'private'>('public');
  const [savingEdit, setSavingEdit] = useState(false);

  // Reel Comments Modal (with commenter Avatar + Image/GIF upload + Lightbox)
  const [commentReelId, setCommentReelId] = useState<string | null>(null);
  const [reelComments, setReelComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentMedia, setCommentMedia] = useState<PickedMedia | null>(null);
  const [sendingComment, setSendingComment] = useState(false);
  const [viewerImg, setViewerImg] = useState<string | null>(null);

  const pauseAllVideos = useCallback(() => {
    Object.values(videoRefs.current).forEach((v) => {
      if (v) {
        v.pauseAsync().catch(() => {});
      }
    });
  }, []);

  // Strict focus lifecycle: stop audio whenever user switches tab, pushes screen, or leaves Reels
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => {
        setIsFocused(false);
        pauseAllVideos();
      };
    }, [pauseAllVideos])
  );

  // Strict AppState lifecycle: stop audio when app goes to background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      setAppActive(active);
      if (!active) pauseAllVideos();
    });
    return () => {
      sub.remove();
      pauseAllVideos();
    };
  }, [pauseAllVideos]);

  const loadReels = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ reels: any[] }>('/reels');
      setReels(res.reels || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    // Preserve staysActiveInBackground=true and never clobber active voice/video call audio mode
    if (!useAppStore.getState().activeCallId) {
      Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
      }).catch(() => {});
    }
    loadReels();
  }, [loadReels]);

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems && viewableItems.length > 0 && typeof viewableItems[0].index === 'number') {
      setActiveIndex(viewableItems[0].index);
      setPaused(false);
    }
  }).current;

  const pickVideo = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]) {
        setVideoUri(res.assets[0].uri);
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const pickCommentMedia = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });
      if (!res.canceled && res.assets[0]) {
        setCommentMedia(buildImageMeta(res.assets[0]));
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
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
      if (res.like.liked) triggerEmojiBurst('💖');
    } catch {}
  };

  const saveEditReel = async () => {
    if (!editReel) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/reels/${editReel.id}/edit`, {
        method: 'POST',
        body: { caption: editCaption.trim(), visibility: editVis },
      });
      setReels((prev) =>
        prev.map((r) => (r.id === editReel.id ? { ...r, caption: editCaption.trim(), visibility: editVis } : r))
      );
      setEditReel(null);
    } catch (err: any) {
      Alert.alert('Gagal Edit', err?.message || 'Tidak bisa mengedit reel.');
    } finally {
      setSavingEdit(false);
    }
  };

  const changeReelVisibility = async (reel: any, visibility: 'public' | 'friends' | 'private') => {
    setVisReel(null);
    try {
      await apiRequest(`/reels/${reel.id}/visibility`, {
        method: 'POST',
        body: { visibility },
      });
      setReels((prev) => prev.map((r) => (r.id === reel.id ? { ...r, visibility } : r)));
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak bisa mengubah visibilitas.');
    }
  };

  const archiveReel = (reel: any) => {
    setMenuReel(null);
    Alert.alert('Arsipkan Reel', 'Pindahkan video reel ini ke arsip?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Arsipkan',
        onPress: async () => {
          try {
            if (videoRefs.current[reel.id]) {
              await videoRefs.current[reel.id]?.pauseAsync().catch(() => {});
            }
            await apiRequest(`/reels/${reel.id}/archive`, { method: 'POST' });
            setReels((prev) => prev.filter((r) => r.id !== reel.id));
          } catch (err: any) {
            Alert.alert('Gagal', err?.message || 'Tidak bisa mengarsipkan reel.');
          }
        },
      },
    ]);
  };

  const deleteReel = (id: string) => {
    setMenuReel(null);
    Alert.alert('Hapus Video Reel', 'Hapus video reel ini secara permanen?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            if (videoRefs.current[id]) {
              await videoRefs.current[id]?.pauseAsync().catch(() => {});
            }
            await apiRequest(`/reels/${id}/delete`, { method: 'POST' });
            setReels((prev) => prev.filter((r) => r.id !== id));
          } catch (err: any) {
            Alert.alert('Gagal', err?.message || 'Tidak bisa menghapus reel.');
          }
        },
      },
    ]);
  };

  const popHeart = (id: string) => {
    setHeartReelId(id);
    heartScale.setValue(0.2);
    Animated.sequence([
      Animated.spring(heartScale, { toValue: 1.25, friction: 4, useNativeDriver: true }),
      Animated.timing(heartScale, { toValue: 0, duration: 280, delay: 240, useNativeDriver: true }),
    ]).start(() => setHeartReelId(null));
  };

  const togglePause = (reelId: string) => {
    setPaused((prev) => {
      const next = !prev;
      const vid = videoRefs.current[reelId];
      if (vid) {
        if (next) vid.pauseAsync().catch(() => {});
        else vid.playAsync().catch(() => {});
      }
      return next;
    });
  };

  const handleVideoTap = (item: any) => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      if (singleTapTimer.current) {
        clearTimeout(singleTapTimer.current);
        singleTapTimer.current = null;
      }
      lastTapRef.current = 0;
      popHeart(item.id);
      if (!item.is_liked) {
        toggleLike(item.id);
      }
    } else {
      lastTapRef.current = now;
      singleTapTimer.current = setTimeout(() => {
        togglePause(item.id);
      }, 260);
    }
  };

  const openComments = async (id: string) => {
    setCommentReelId(id);
    setCommentMedia(null);
    setCommentText('');
    try {
      const res = await apiRequest<{ comments: any[] }>(`/reels/${id}/comments`);
      setReelComments(res.comments || []);
    } catch {
      setReelComments([]);
    }
  };

  const postComment = async () => {
    if (!commentReelId || (!commentText.trim() && !commentMedia) || sendingComment) return;
    setSendingComment(true);
    try {
      let res: { comment: any };
      if (commentMedia) {
        const fd = new FormData();
        fd.append('content', commentText.trim());
        fd.append('media', commentMedia as any);
        res = await apiRequest<{ comment: any }>(`/reels/${commentReelId}/comments`, {
          method: 'POST',
          body: fd,
          isMultipart: true,
        });
      } else {
        res = await apiRequest<{ comment: any }>(`/reels/${commentReelId}/comments`, {
          method: 'POST',
          body: { content: commentText.trim() },
        });
      }
      setReelComments((prev) => [...prev, res.comment]);
      setReels((prev) => prev.map((r) => (r.id === commentReelId ? { ...r, comments_count: res.comment.count } : r)));
      setCommentText('');
      setCommentMedia(null);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Gagal mengirim komentar.');
    } finally {
      setSendingComment(false);
    }
  };

  const anyModalOpen = uploadOpen || Boolean(menuReel) || Boolean(editReel) || Boolean(visReel);
  const canPlayAudio = isFocused && appActive && !anyModalOpen;

  return (
    <SwipeTabView currentIndex={1}>
      <View
        style={{ flex: 1, backgroundColor: '#000', overflow: 'hidden' }}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 100 && h !== viewportH) {
            setViewportH(h);
          }
        }}
      >
        {/* Top Overlay Header */}
        <View style={styles.topHeader}>
          <Text style={styles.topTitle}>NUVORA Reels</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable onPress={() => setMuted((m) => !m)} style={styles.muteBtn} accessibilityLabel="Toggle mute">
              {muted ? <VolumeX size={18} color="#FFF" /> : <Volume2 size={18} color="#FFF" />}
            </Pressable>
            <Pressable onPress={() => setUploadOpen(true)} style={[styles.uploadPill, { backgroundColor: palette.violet }]}>
              <Plus size={16} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Upload</Text>
            </Pressable>
          </View>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={palette.violet} />
          </View>
        ) : reels.length === 0 ? (
          <View style={styles.center}>
            <Film size={44} color={palette.violet} />
            <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '700', marginTop: 12 }}>Belum Ada Reels</Text>
            <Text style={{ color: '#A7AABC', marginTop: 6, textAlign: 'center', paddingHorizontal: 32 }}>
              Jadilah yang pertama membagikan video pendek vertikal di NUVORA!
            </Text>
            <Pressable onPress={() => setUploadOpen(true)} style={[styles.uploadPill, { backgroundColor: palette.violet, marginTop: 16 }]}>
              <Text style={{ color: '#FFF', fontWeight: '700' }}>Upload Reel Pertama</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={reels}
            keyExtractor={(item: any) => item.id}
            pagingEnabled
            bounces={false}
            disableIntervalMomentum
            snapToInterval={viewportH}
            snapToAlignment="start"
            decelerationRate="fast"
            showsVerticalScrollIndicator={false}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            windowSize={3}
            removeClippedSubviews={Platform.OS === 'android'}
            scrollEventThrottle={16}
            onScrollBeginDrag={notifyScrollActive}
            onMomentumScrollBegin={notifyScrollActive}
            onScrollEndDrag={() => notifyScrollIdle(180)}
            onMomentumScrollEnd={() => notifyScrollIdle(140)}
            getItemLayout={(_, index) => ({ length: viewportH, offset: viewportH * index, index })}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfigRef}
            renderItem={({ item, index }) => {
              const vidUrl = resolveMediaUrl(item.video_url);
              const isActive = index === activeIndex;
              const isPlayingThis = canPlayAudio && isActive && !paused;
              // Mount active video + pre-buffer ONLY the next reel (max 2 ExoPlayers in RAM instead of 3!)
              const shouldMountVideo = index === activeIndex || index === activeIndex + 1;
              return (
                <Pressable
                  onPress={() => handleVideoTap(item)}
                  style={{ height: viewportH, width: '100%', backgroundColor: '#000', overflow: 'hidden' }}
                >
                  {vidUrl && shouldMountVideo ? (
                    <Video
                      ref={(r) => {
                        videoRefs.current[item.id] = r;
                      }}
                      source={{ uri: vidUrl }}
                      style={{ width: '100%', height: '100%' }}
                      resizeMode={ResizeMode.CONTAIN}
                      isLooping
                      shouldPlay={isPlayingThis}
                      isMuted={muted || !isPlayingThis}
                    />
                  ) : (
                    <View style={styles.center}>
                      {!vidUrl ? <Text style={{ color: '#A7AABC' }}>Video tidak tersedia</Text> : null}
                    </View>
                  )}

                  {/* Paused Play Indicator Overlay */}
                  {isActive && paused && (
                    <View style={styles.pauseOverlay} pointerEvents="none">
                      <View style={styles.pauseCircle}>
                        <Play size={38} color="#FFF" fill="#FFF" />
                      </View>
                    </View>
                  )}

                  {/* Double-Tap Heart Pop Animation */}
                  {heartReelId === item.id && (
                    <Animated.View style={[styles.heartPop, { transform: [{ scale: heartScale }] }]} pointerEvents="none">
                      <Heart size={96} color="#F33E58" fill="#F33E58" />
                    </Animated.View>
                  )}

                  <View style={styles.overlayBottom}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Pressable onPress={() => router.push(`/user/${item.username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Avatar uri={item.avatar_url} name={item.display_name} size={36} />
                        <View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <StyledName
                              name={item.display_name || item.username}
                              nameColor={item.name_color}
                              nameGradient={item.name_gradient}
                              nameFont={item.name_font}
                              nameEffect={item.name_effect}
                              fallbackColor="#FFFFFF"
                              fontSize={15}
                              fontWeight="800"
                            />
                            {Boolean(item.is_verified) && <BadgeCheck size={14} color={palette.mint} />}
                          </View>
                          <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 11 }}>
                            @{item.username} · {item.visibility || 'public'}
                          </Text>
                        </View>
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
                      <Pressable onPress={() => setMenuReel(item)} style={styles.sideBtn} accessibilityLabel="Opsi Reel">
                        <View style={styles.dotsCircle}>
                          <MoreHorizontal size={22} color="#FFF" />
                        </View>
                        <Text style={styles.sideCount}>Opsi</Text>
                      </Pressable>
                    </View>
                  </View>
                </Pressable>
              );
            }}
          />
        )}

        {/* Unified 3-Dot Reel Options Sheet */}
        <Modal visible={Boolean(menuReel)} animationType="slide" transparent onRequestClose={() => setMenuReel(null)}>
          <Pressable style={styles.backdrop} onPress={() => setMenuReel(null)}>
            <Pressable style={[styles.sheet, { backgroundColor: palette.surface }]} onPress={() => {}}>
              <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16, marginBottom: 10 }}>Opsi Video Reel</Text>

              {menuReel && user && String(menuReel.author_id) === String(user.id) && (
                <>
                  <Pressable
                    onPress={() => {
                      const target = menuReel;
                      setMenuReel(null);
                      setEditReel(target);
                      setEditCaption(target.caption || '');
                      setEditVis((target.visibility as any) || 'public');
                    }}
                    style={styles.optRow}
                  >
                    <Pencil size={20} color={palette.text} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optTitle, { color: palette.text }]}>Edit Reel</Text>
                      <Text style={{ color: palette.muted, fontSize: 12 }}>Ubah caption dan privasi video</Text>
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      const target = menuReel;
                      setMenuReel(null);
                      setVisReel(target);
                    }}
                    style={styles.optRow}
                  >
                    <Users size={20} color={palette.text} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optTitle, { color: palette.text }]}>Ubah Visibilitas</Text>
                      <Text style={{ color: palette.muted, fontSize: 12 }}>Saat ini: {menuReel.visibility || 'public'}</Text>
                    </View>
                  </Pressable>

                  <Pressable onPress={() => archiveReel(menuReel)} style={styles.optRow}>
                    <Archive size={20} color={palette.text} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optTitle, { color: palette.text }]}>Arsipkan Reel</Text>
                      <Text style={{ color: palette.muted, fontSize: 12 }}>Sembunyikan dari beranda tanpa menghapus permanen</Text>
                    </View>
                  </Pressable>
                </>
              )}

              {menuReel && user && (String(menuReel.author_id) === String(user.id) || Boolean(user.admin_role)) && (
                <Pressable onPress={() => deleteReel(menuReel.id)} style={styles.optRow}>
                  <Trash2 size={20} color={palette.danger} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optTitle, { color: palette.danger }]}>Hapus Reel</Text>
                    <Text style={{ color: palette.muted, fontSize: 12 }}>Hapus video reel secara permanen</Text>
                  </View>
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  const rid = menuReel?.id;
                  setMenuReel(null);
                  if (rid) Share.share({ message: `https://mierunai.dev/reels?id=${rid}` });
                }}
                style={styles.optRow}
              >
                <Copy size={20} color={palette.text} />
                <Text style={[styles.optTitle, { color: palette.text }]}>Salin / Bagikan Tautan</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>

        {/* Visibility Picker Modal */}
        <Modal visible={Boolean(visReel)} animationType="fade" transparent onRequestClose={() => setVisReel(null)}>
          <Pressable style={styles.backdrop} onPress={() => setVisReel(null)}>
            <Pressable style={[styles.sheet, { backgroundColor: palette.surface }]} onPress={() => {}}>
              <View style={styles.sheetHeader}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Ubah Visibilitas Reel</Text>
                <Pressable onPress={() => setVisReel(null)}>
                  <X size={20} color={palette.muted} />
                </Pressable>
              </View>
              {[
                { k: 'public' as const, label: 'Publik', desc: 'Semua pengguna dapat menonton reel ini', Icon: Globe },
                { k: 'friends' as const, label: 'Teman', desc: 'Hanya teman Anda yang dapat menonton', Icon: Users },
                { k: 'private' as const, label: 'Hanya Saya', desc: 'Hanya Anda yang dapat melihat reel ini', Icon: Lock },
              ].map(({ k, label, desc, Icon }) => {
                const active = (visReel?.visibility || 'public') === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => visReel && changeReelVisibility(visReel, k)}
                    style={[
                      styles.optRow,
                      {
                        borderRadius: 12,
                        backgroundColor: active ? palette.violetSoft : palette.elevated,
                        paddingHorizontal: 14,
                        marginBottom: 8,
                      },
                    ]}
                  >
                    <Icon size={20} color={active ? palette.violet : palette.text} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optTitle, { color: active ? palette.violet : palette.text }]}>{label}</Text>
                      <Text style={{ color: palette.muted, fontSize: 12 }}>{desc}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </Pressable>
          </Pressable>
        </Modal>

        {/* Edit Reel Modal */}
        <Modal visible={Boolean(editReel)} animationType="slide" transparent onRequestClose={() => setEditReel(null)}>
          <View style={styles.backdrop}>
            <View style={[styles.sheet, { backgroundColor: palette.surface }]}>
              <View style={styles.sheetHeader}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Edit Video Reel</Text>
                <Pressable onPress={() => setEditReel(null)}>
                  <X size={22} color={palette.muted} />
                </Pressable>
              </View>
              <TextInput
                value={editCaption}
                onChangeText={setEditCaption}
                multiline
                blurOnSubmit={false}
                placeholder="Tulis caption reel..."
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 84, textAlignVertical: 'top' }]}
              />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                {(['public', 'friends', 'private'] as const).map((v) => (
                  <Pressable
                    key={v}
                    onPress={() => setEditVis(v)}
                    style={[
                      styles.visChip,
                      {
                        backgroundColor: editVis === v ? palette.violetSoft : palette.elevated,
                        borderColor: editVis === v ? palette.violet : palette.border,
                      },
                    ]}
                  >
                    <Text style={{ color: editVis === v ? palette.violet : palette.muted, fontWeight: '700', fontSize: 12 }}>
                      {v.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                onPress={saveEditReel}
                disabled={savingEdit}
                style={[styles.btn, { backgroundColor: palette.violet, marginTop: 16, opacity: savingEdit ? 0.6 : 1 }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>{savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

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
                multiline
                blurOnSubmit={false}
                placeholder="Tulis caption untuk reel..."
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 68, maxHeight: 120, textAlignVertical: 'top' }]}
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

        {/* Comments Modal (with Profile Avatar + Image/GIF Upload) */}
        <Modal visible={Boolean(commentReelId)} animationType="slide" transparent onRequestClose={() => setCommentReelId(null)}>
          <View style={styles.backdrop}>
            <View style={[styles.sheet, { backgroundColor: palette.surface, maxHeight: '76%' }]}>
              <View style={styles.sheetHeader}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Komentar ({reelComments.length})</Text>
                <Pressable onPress={() => setCommentReelId(null)}>
                  <X size={22} color={palette.muted} />
                </Pressable>
              </View>
              <FlatList
                data={reelComments}
                keyExtractor={(c) => c.id}
                style={{ maxHeight: 320 }}
                ListEmptyComponent={<Text style={{ color: palette.muted, textAlign: 'center', padding: 20 }}>Belum ada komentar.</Text>}
                renderItem={({ item }) => {
                  const mediaUrl = resolveMediaUrl(item.media_url);
                  return (
                    <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: palette.border }}>
                      <Pressable
                        onPress={() => {
                          setCommentReelId(null);
                          if (item.username) router.push(`/user/${item.username}`);
                        }}
                      >
                        <Avatar uri={item.avatar_url} name={item.display_name || item.username || 'N'} size={34} />
                      </Pressable>
                      <View style={{ flex: 1 }}>
                        <Pressable
                          onPress={() => {
                            setCommentReelId(null);
                            if (item.username) router.push(`/user/${item.username}`);
                          }}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <StyledName
                            name={item.display_name || item.username || 'User'}
                            nameColor={item.name_color}
                            nameGradient={item.name_gradient}
                            nameFont={item.name_font}
                            fallbackColor={palette.text}
                            fontSize={13}
                            fontWeight="700"
                          />
                          {Boolean(item.is_verified) && <BadgeCheck size={14} color={palette.mint} />}
                        </Pressable>
                        {item.content ? <Text style={{ color: palette.text, marginTop: 2 }}>{item.content}</Text> : null}
                        {mediaUrl ? (
                          <Pressable onPress={() => setViewerImg(mediaUrl)} style={{ marginTop: 6 }}>
                            <Image source={{ uri: mediaUrl }} style={styles.commentMediaImg} resizeMode="cover" />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                }}
              />

              {commentMedia && (
                <View style={[styles.cmPreviewRow, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                  <Image source={{ uri: commentMedia.uri }} style={{ width: 44, height: 44, borderRadius: 8 }} resizeMode="cover" />
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700', flex: 1 }}>
                    {commentMedia.type === 'image/gif' ? 'GIF siap dikirim' : 'Gambar siap dikirim'}
                  </Text>
                  <Pressable onPress={() => setCommentMedia(null)} style={{ padding: 4 }}>
                    <X size={16} color={palette.muted} />
                  </Pressable>
                </View>
              )}

              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 10 }}>
                <Pressable
                  onPress={pickCommentMedia}
                  style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: commentMedia ? palette.violetSoft : palette.elevated, alignItems: 'center', justifyContent: 'center' }}
                  accessibilityLabel="Kirim Foto atau GIF"
                >
                  <ImageIcon size={18} color={commentMedia ? palette.violet : palette.text} />
                </Pressable>
                <TextInput
                  value={commentText}
                  onChangeText={setCommentText}
                  multiline
                  blurOnSubmit={false}
                  placeholder="Tulis komentar atau kirim foto/GIF..."
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { flex: 1, backgroundColor: palette.elevated, color: palette.text, maxHeight: 100, textAlignVertical: 'top' }]}
                />
                <Pressable
                  onPress={postComment}
                  disabled={sendingComment || (!commentText.trim() && !commentMedia)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: palette.violet,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: sendingComment || (!commentText.trim() && !commentMedia) ? 0.55 : 1,
                  }}
                >
                  {sendingComment ? <ActivityIndicator size="small" color="#FFF" /> : <Send size={18} color="#FFF" />}
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        {/* Full-Screen Comment Image/GIF Lightbox */}
        <Modal visible={Boolean(viewerImg)} animationType="fade" transparent onRequestClose={() => setViewerImg(null)}>
          <View style={styles.lightbox}>
            <Pressable onPress={() => setViewerImg(null)} style={styles.lightboxClose}>
              <X size={24} color="#FFF" />
            </Pressable>
            {viewerImg ? <Image source={{ uri: viewerImg }} style={{ width: '96%', height: '82%' }} resizeMode="contain" /> : null}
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
  muteBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(17,19,27,0.65)', alignItems: 'center', justifyContent: 'center' },
  uploadPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pauseOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 25,
  },
  pauseCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: 'rgba(12,14,22,0.68)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  heartPop: { position: 'absolute', top: '42%', left: '50%', marginLeft: -48, marginTop: -48, zIndex: 30 },
  overlayBottom: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  sideActions: { gap: 16, alignItems: 'center' },
  sideBtn: { alignItems: 'center' },
  dotsCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(17,19,27,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideCount: { color: '#FFF', fontSize: 12, fontWeight: '700', marginTop: 3 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  sheetHandle: { width: 42, height: 4, borderRadius: 99, alignSelf: 'center', marginBottom: 14 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  optRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  optTitle: { fontSize: 15, fontWeight: '700' },
  visChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.pill, borderWidth: 1 },
  pickBox: { height: 140, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  commentMediaImg: { width: 185, height: 145, borderRadius: 10, backgroundColor: '#191C28' },
  cmPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 12, borderWidth: 1, marginTop: 8 },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  btn: { borderRadius: Radius.pill, paddingVertical: 12, alignItems: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});
