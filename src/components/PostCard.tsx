import React, { useState } from 'react';
import { Alert, Image, Linking, Modal, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { ResizeMode, Video } from 'expo-av';
import {
  Archive,
  BadgeCheck,
  BellOff,
  Bookmark,
  Copy,
  Flag,
  Globe,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  Play,
  Repeat2,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { REACTION_LIST, ReactionBadge, ReactionKey } from '@/components/ReactionBadge';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Elevation, Radius, ThemePalette } from '@/theme/tokens';
import { PostItem, PostPoll } from '@/types/models';

interface PostCardProps {
  post: PostItem;
  palette: ThemePalette;
  allowPin?: boolean;
  alwaysExpanded?: boolean;
  onReact: (postId: string, type: string) => void;
  onBookmark: (postId: string) => void;
  onRepost?: (postId: string) => void;
  onOpen: (postId: string) => void;
  onOpenProfile?: (username: string) => void;
  onEdited?: (postId: string, content: string, visibility: 'public' | 'friends' | 'private') => void;
  onRemoved?: (postId: string) => void;
}

const URL_TOKEN_RE = /((?:https?:\/\/|www\.)[^\s]+|@[a-zA-Z0-9_]{3,30}|#[a-zA-Z0-9_]{2,50})/gi;

function RichPostText({
  text,
  palette,
  onOpenProfile,
}: {
  text: string;
  palette: ThemePalette;
  onOpenProfile?: (username: string) => void;
}) {
  const parts = text.split(URL_TOKEN_RE);
  return (
    <Text style={[styles.content, { color: palette.text }]}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (/^(?:https?:\/\/|www\.)/i.test(part)) {
          const clean = part.replace(/[.,!?;:\)\]]+$/, '');
          const trail = part.slice(clean.length);
          const url = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
          return (
            <React.Fragment key={idx}>
              <Text
                style={{ color: palette.mint, textDecorationLine: 'underline' }}
                onPress={() => Linking.openURL(url).catch(() => {})}
              >
                {clean}
              </Text>
              {trail}
            </React.Fragment>
          );
        }
        if (part.startsWith('@') && part.length >= 4) {
          const uname = part.slice(1);
          return (
            <Text
              key={idx}
              style={{ color: palette.violet, fontWeight: '700' }}
              onPress={() => onOpenProfile?.(uname)}
            >
              {part}
            </Text>
          );
        }
        if (part.startsWith('#') && part.length >= 3) {
          return (
            <Text key={idx} style={{ color: palette.violet, fontWeight: '600' }}>
              {part}
            </Text>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </Text>
  );
}

const PostCardInner = function PostCard({
  post,
  palette,
  allowPin = false,
  alwaysExpanded = false,
  onReact,
  onBookmark,
  onRepost,
  onOpen,
  onOpenProfile,
  onEdited,
  onRemoved,
}: PostCardProps) {
  const currentUserId = useAppStore((s) => s.user?.id ?? null);
  const triggerEmojiBurst = useAppStore((s) => s.triggerEmojiBurst);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expanded, setExpanded] = useState(alwaysExpanded);
  const [localPoll, setLocalPoll] = useState<PostPoll | null>(post.poll || null);
  const [localContent, setLocalContent] = useState(post.content);
  const [localVis, setLocalVis] = useState<'public' | 'friends' | 'private'>(post.visibility);
  const [localPinned, setLocalPinned] = useState(Boolean(post.is_pinned));
  const [localMuted, setLocalMuted] = useState(Boolean(post.is_muted_notif));
  const [wasEdited, setWasEdited] = useState(Boolean((post as any).edited_at));
  const [hidden, setHidden] = useState(false);

  // Lightbox image & lazy click-to-play video (never mounts ExoPlayer until user taps Play!)
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);

  // Facebook-style Post Options Bottom Sheet (Image 2)
  const [menuOpen, setMenuOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  // Edit Post Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editText, setEditText] = useState(post.content);
  const [editVis, setEditVis] = useState<'public' | 'friends' | 'private'>(post.visibility);
  const [savingEdit, setSavingEdit] = useState(false);

  // Full-Screen Image Lightbox
  const [viewerImg, setViewerImg] = useState<string | null>(null);

  if (hidden) return null;

  const isOwner = Boolean(currentUserId && currentUserId === post.author_id);
  const activeObj = REACTION_LIST.find((r) => r.key === post.user_reaction);

  const handleVote = async (pollId: string, optionId: string) => {
    try {
      const res = await apiRequest<{ poll: any }>(`/polls/${pollId}/vote`, {
        method: 'POST',
        body: { option_id: optionId },
      });
      if (res.poll) {
        setLocalPoll((prev) => (prev ? { ...prev, ...res.poll } : res.poll));
      }
    } catch {}
  };

  const saveEdit = async () => {
    if (!editText.trim() && (!post.media || post.media.length === 0)) {
      Alert.alert('Postingan Kosong', 'Isi postingan tidak boleh kosong.');
      return;
    }
    setSavingEdit(true);
    try {
      await apiRequest(`/posts/${post.id}/edit`, {
        method: 'POST',
        body: { content: editText.trim(), visibility: editVis },
      });
      setLocalContent(editText.trim());
      setLocalVis(editVis);
      setWasEdited(true);
      setEditOpen(false);
      onEdited?.(post.id, editText.trim(), editVis);
    } catch (err: any) {
      Alert.alert('Gagal Edit', err?.message || 'Tidak dapat mengedit postingan.');
    } finally {
      setSavingEdit(false);
    }
  };

  const togglePin = async () => {
    setMenuOpen(false);
    try {
      const res = await apiRequest<{ pinned: boolean }>(`/posts/${post.id}/pin`, { method: 'POST' });
      setLocalPinned(Boolean(res.pinned));
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const changePrivacy = async (vis: 'public' | 'friends' | 'private') => {
    setPrivacyOpen(false);
    try {
      await apiRequest(`/posts/${post.id}/privacy`, { method: 'POST', body: { visibility: vis } });
      setLocalVis(vis);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const archivePost = () => {
    setMenuOpen(false);
    Alert.alert('Pindahkan ke Arsip', 'Pindahkan postingan ini ke arsip Memory Lane?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Arsipkan',
        onPress: async () => {
          try {
            await apiRequest(`/posts/${post.id}/archive`, { method: 'POST' });
            setHidden(true);
            onRemoved?.(post.id);
          } catch (err: any) {
            Alert.alert('Error', err?.message);
          }
        },
      },
    ]);
  };

  const deletePost = () => {
    setMenuOpen(false);
    Alert.alert('Pindahkan ke Sampah', 'Item di sampah dihapus setelah 30 hari. Lanjutkan?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Pindahkan',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/posts/${post.id}/delete`, { method: 'POST' });
            setHidden(true);
            onRemoved?.(post.id);
          } catch (err: any) {
            Alert.alert('Error', err?.message);
          }
        },
      },
    ]);
  };

  const toggleMuteNotif = async () => {
    setMenuOpen(false);
    try {
      const res = await apiRequest<{ muted: boolean }>(`/posts/${post.id}/mute-notifications`, { method: 'POST' });
      setLocalMuted(Boolean(res.muted));
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const copyPostLink = async () => {
    setMenuOpen(false);
    const link = `https://mierunai.dev/post/${post.id}`;
    await Share.share({ message: link, url: link }).catch(() => {
      Alert.alert('Tautan Postingan', link);
    });
  };

  const reportPost = async () => {
    setMenuOpen(false);
    try {
      await apiRequest('/reports', { method: 'POST', body: { target_type: 'post', target_id: post.id, reason: 'Community guidelines report' } });
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <View style={[styles.card, palette.mode === 'light' && Elevation.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => (onOpenProfile ? onOpenProfile(post.username) : onOpen(post.id))}
          style={styles.header}
        >
          <Avatar uri={post.avatar_url} name={post.display_name} size={40} />
          <View style={styles.headerText}>
            <View style={styles.nameRow}>
              <StyledName
                name={post.display_name}
                nameColor={post.name_color}
                nameGradient={post.name_gradient}
                nameFont={post.name_font}
                nameEffect={post.name_effect}
                fallbackColor={palette.text}
                fontSize={15}
                fontWeight="700"
              />
              {(post.is_verified === true || Number(post.is_verified) === 1) && <BadgeCheck size={15} color={palette.mint} />}
              {localPinned && (
                <View style={[styles.pinBadge, { backgroundColor: palette.violetSoft }]}>
                  <Pin size={10} color={palette.violet} />
                  <Text style={{ color: palette.violet, fontSize: 10, fontWeight: '700' }}>Disematkan</Text>
                </View>
              )}
            </View>
            <Text style={[styles.meta, { color: palette.muted }]} numberOfLines={1}>
              @{post.username} · {localVis}
              {wasEdited ? ' · Edited' : ''}
              {post.community_name ? ` · ${post.community_name}` : ''}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={() => setMenuOpen(true)}
          android_ripple={{ color: palette.ripple, borderless: true, radius: 22 }}
          hitSlop={4}
          style={({ pressed }) => [styles.editIconBtn, { opacity: pressed ? 0.7 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Post options"
        >
          <MoreHorizontal size={20} color={palette.muted} />
        </Pressable>
      </View>

      {localContent.trim().length > 0 && (() => {
        const trimmed = localContent.trim();
        const isLong = !alwaysExpanded && (trimmed.length > 220 || trimmed.split('\n').length > 4);
        const shownText = isLong && !expanded ? trimmed.slice(0, 220).trimEnd() + '...' : trimmed;
        return (
          <View>
            <Pressable onPress={() => onOpen(post.id)}>
              <RichPostText text={shownText} palette={palette} onOpenProfile={onOpenProfile} />
            </Pressable>
            {isLong && (
              <Pressable onPress={() => setExpanded((v) => !v)} style={{ alignSelf: 'flex-start', paddingBottom: 8 }}>
                <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 13 }}>
                  {expanded ? 'Tampilkan lebih sedikit' : 'Lihat selengkapnya'}
                </Text>
              </Pressable>
            )}
          </View>
        );
      })()}

      {/* NUVORA Pulse Interactive Poll */}
      {localPoll && localPoll.options && localPoll.options.length > 0 && (
        <View style={[styles.pollBox, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '700', marginBottom: 8 }}>{localPoll.question}</Text>
          {localPoll.options.map((opt) => {
            const pct = localPoll.total_votes > 0 ? Math.round((Number(opt.votes_count) / localPoll.total_votes) * 100) : 0;
            const voted = localPoll.user_vote_option_id === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => handleVote(localPoll.id, opt.id)}
                style={[styles.pollOpt, { backgroundColor: palette.surface, borderColor: voted ? palette.violet : palette.border }]}
              >
                <View style={[styles.pollFill, { width: `${pct}%`, backgroundColor: palette.violetSoft }]} />
                <Text style={{ color: palette.text, fontWeight: '600', fontSize: 13 }}>{opt.label}</Text>
                <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700' }}>{pct}%</Text>
              </Pressable>
            );
          })}
          <Text style={{ color: palette.muted, fontSize: 11, marginTop: 4 }}>{localPoll.total_votes} votes · NUVORA Pulse</Text>
        </View>
      )}

      {post.media && post.media.length > 0 && (
        <View style={[styles.mediaWrap, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          {post.media.map((m) => {
            const mediaUrl = resolveMediaUrl(m.file_url);
            if (!mediaUrl) return null;
            return m.media_type === 'video' ? (
              <View key={m.id} style={styles.videoBox}>
                {playingVideoId === m.id ? (
                  <Video
                    source={{ uri: mediaUrl }}
                    style={styles.videoPlayer}
                    useNativeControls
                    resizeMode={ResizeMode.CONTAIN}
                    shouldPlay
                  />
                ) : (
                  <Pressable
                    onPress={() => setPlayingVideoId(m.id)}
                    accessibilityRole="button"
                    accessibilityLabel="Putar video"
                    style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0E1018' }}
                  >
                    <View
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 29,
                        backgroundColor: 'rgba(128,103,235,0.9)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Play size={26} color="#FFFFFF" fill="#FFFFFF" />
                    </View>
                    <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700', marginTop: 10 }}>
                      Ketuk untuk memutar video
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <Pressable key={m.id} onPress={() => setViewerImg(mediaUrl)}>
                <Image
                  source={{ uri: mediaUrl }}
                  fadeDuration={0}
                  style={[styles.mediaImg, { backgroundColor: palette.surface }]}
                  resizeMode={post.media && post.media.length === 1 ? 'contain' : 'cover'}
                />
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Floating Dark Capsule Reaction Pill Bar */}
      {pickerOpen && (
        <View style={styles.floatingPill}>
          {REACTION_LIST.map(({ key }) => (
            <Pressable
              key={key}
              onPress={() => {
                setPickerOpen(false);
                const emojiMap: Record<string, string> = {
                  like: '👍',
                  love: '💖',
                  support: '🌟',
                  laugh: '😂',
                  wow: '😮',
                  sad: '😢',
                  angry: '😡',
                  pacman: 'ᗧ',
                };
                triggerEmojiBurst(emojiMap[key] || '✨');
                onReact(post.id, key);
              }}
              style={[styles.pillCircle, post.user_reaction === key && styles.pillCircleActive]}
              hitSlop={4}
              accessibilityLabel={`React ${key}`}
            >
              <ReactionBadge type={key as ReactionKey} size={30} />
            </Pressable>
          ))}
        </View>
      )}

      <View style={[styles.actions, { borderTopColor: palette.border }]}>
        <Pressable
          onPress={() => setPickerOpen((v) => !v)}
          onLongPress={() => setPickerOpen(true)}
          android_ripple={{ color: palette.ripple }}
          style={({ pressed }) => [
            styles.actionBtn,
            Boolean(activeObj) && { backgroundColor: palette.violetSoft },
            { opacity: pressed ? 0.8 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="React to post"
        >
          {activeObj ? (
            <ReactionBadge type={activeObj.key} size={20} />
          ) : (
            <ThumbsUp size={18} color={palette.muted} />
          )}
          <Text style={[styles.count, { color: activeObj ? activeObj.color : palette.muted }]}>
            {post.reactions_count}
          </Text>
        </Pressable>

        <View style={styles.reactRow}>
          <Pressable
            onPress={() => onOpen(post.id)}
            android_ripple={{ color: palette.ripple }}
            style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Comments"
          >
            <MessageCircle size={18} color={palette.muted} />
            <Text style={[styles.count, { color: palette.muted }]}>{post.comments_count}</Text>
          </Pressable>
          <Pressable
            onPress={() => onRepost && onRepost(post.id)}
            android_ripple={{ color: palette.ripple }}
            style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Share"
          >
            <Repeat2 size={18} color={palette.muted} />
            <Text style={[styles.count, { color: palette.muted }]}>{post.reposts_count}</Text>
          </Pressable>
          <Pressable
            onPress={() => onBookmark(post.id)}
            android_ripple={{ color: palette.ripple }}
            style={({ pressed }) => [
              styles.actionBtn,
              Boolean(post.is_bookmarked) && { backgroundColor: palette.violetSoft },
              { opacity: pressed ? 0.8 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Bookmark"
          >
            <Bookmark size={18} color={post.is_bookmarked ? palette.violet : palette.muted} />
          </Pressable>
        </View>
      </View>

      {/* Conditionally mounted modals: saves ~60 hidden native Modal host views across feed */}
      {menuOpen && (
      <Modal visible animationType="fade" transparent onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={[styles.optionSheet, { backgroundColor: palette.surface, borderColor: palette.border }]} onPress={() => {}}>

            {isOwner && allowPin && (
              <Pressable onPress={togglePin} style={styles.optRow}>
                <Pin size={21} color={palette.text} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optTitle, { color: palette.text }]}>
                    {localPinned ? 'Lepas sematan postingan' : 'Sematkan postingan'}
                  </Text>
                </View>
              </Pressable>
            )}

            <Pressable
              onPress={() => {
                setMenuOpen(false);
                onBookmark(post.id);
              }}
              style={styles.optRow}
            >
              <Bookmark size={21} color={post.is_bookmarked ? palette.violet : palette.text} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.optTitle, { color: palette.text }]}>
                  {post.is_bookmarked ? 'Hapus dari tersimpan' : 'Simpan postingan'}
                </Text>
                <Text style={[styles.optSub, { color: palette.muted }]}>Tambahkan ini ke item yang Anda simpan.</Text>
              </View>
            </Pressable>

            {isOwner && (
              <>
                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    setEditText(localContent);
                    setEditVis(localVis);
                    setEditOpen(true);
                  }}
                  style={styles.optRow}
                >
                  <Pencil size={21} color={palette.text} />
                  <Text style={[styles.optTitle, { color: palette.text }]}>Edit postingan</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    setPrivacyOpen(true);
                  }}
                  style={styles.optRow}
                >
                  <Users size={21} color={palette.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optTitle, { color: palette.text }]}>Edit Privasi</Text>
                    <Text style={[styles.optSub, { color: palette.muted }]}>Saat ini: {localVis}</Text>
                  </View>
                </Pressable>

                <Pressable onPress={archivePost} style={styles.optRow}>
                  <Archive size={21} color={palette.text} />
                  <Text style={[styles.optTitle, { color: palette.text }]}>Pindahkan ke arsip</Text>
                </Pressable>

                <Pressable onPress={deletePost} style={styles.optRow}>
                  <Trash2 size={21} color={palette.danger} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optTitle, { color: palette.danger }]}>Pindahkan ke sampah</Text>
                    <Text style={[styles.optSub, { color: palette.muted }]}>Item di sampah dihapus setelah 30 hari.</Text>
                  </View>
                </Pressable>
              </>
            )}

            <Pressable onPress={toggleMuteNotif} style={styles.optRow}>
              <BellOff size={21} color={palette.text} />
              <Text style={[styles.optTitle, { color: palette.text, flex: 1 }]}>
                {localMuted ? 'Aktifkan notifikasi untuk postingan ini' : 'Nonaktifkan notifikasi untuk postingan ini'}
              </Text>
            </Pressable>

            <Pressable onPress={copyPostLink} style={styles.optRow}>
              <Copy size={21} color={palette.text} />
              <Text style={[styles.optTitle, { color: palette.text }]}>Salin tautan</Text>
            </Pressable>

            {!isOwner && (
              <Pressable onPress={reportPost} style={styles.optRow}>
                <Flag size={21} color={palette.danger} />
                <Text style={[styles.optTitle, { color: palette.danger }]}>Laporkan postingan</Text>
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>
      )}

      {privacyOpen && (
      <Modal visible animationType="fade" transparent onRequestClose={() => setPrivacyOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setPrivacyOpen(false)}>
          <Pressable style={[styles.modalSheet, { backgroundColor: palette.surface }]} onPress={() => {}}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Edit Privasi Postingan</Text>
              <Pressable onPress={() => setPrivacyOpen(false)}>
                <X size={20} color={palette.muted} />
              </Pressable>
            </View>
            {[
              { k: 'public' as const, label: 'Publik', desc: 'Semua orang di NUVORA dapat melihat', Icon: Globe },
              { k: 'friends' as const, label: 'Teman', desc: 'Hanya teman Anda yang dapat melihat', Icon: Users },
              { k: 'private' as const, label: 'Hanya Saya', desc: 'Privat, hanya terlihat oleh Anda', Icon: Lock },
            ].map(({ k, label, desc, Icon }) => (
              <Pressable
                key={k}
                onPress={() => changePrivacy(k)}
                style={[
                  styles.optRow,
                  {
                    borderRadius: 12,
                    backgroundColor: localVis === k ? palette.violetSoft : palette.elevated,
                    marginBottom: 8,
                    paddingHorizontal: 14,
                  },
                ]}
              >
                <Icon size={20} color={localVis === k ? palette.violet : palette.text} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optTitle, { color: localVis === k ? palette.violet : palette.text }]}>{label}</Text>
                  <Text style={[styles.optSub, { color: palette.muted }]}>{desc}</Text>
                </View>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
      )}

      {editOpen && (
      <Modal visible animationType="slide" transparent onRequestClose={() => setEditOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: palette.surface }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Edit Postingan</Text>
              <Pressable onPress={() => setEditOpen(false)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>
            <TextInput
              value={editText}
              onChangeText={setEditText}
              multiline
              blurOnSubmit={false}
              placeholder="Tulis isi postingan..."
              placeholderTextColor={palette.muted}
              style={[styles.editInput, { backgroundColor: palette.elevated, color: palette.text }]}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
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
              onPress={saveEdit}
              disabled={savingEdit}
              style={[styles.saveBtn, { backgroundColor: palette.violet, opacity: savingEdit ? 0.6 : 1 }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '700' }}>{savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      )}

      {Boolean(viewerImg) && (
      <Modal visible animationType="fade" transparent onRequestClose={() => setViewerImg(null)}>
        <View style={styles.lightbox}>
          <Pressable onPress={() => setViewerImg(null)} style={styles.lightboxClose}>
            <X size={24} color="#FFF" />
          </Pressable>
          {viewerImg ? (
            <Image source={{ uri: viewerImg }} fadeDuration={0} style={{ width: '96%', height: '82%' }} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, marginBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  headerText: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  displayName: { fontWeight: '700', fontSize: 16 },
  pinBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  meta: { fontSize: 12, marginTop: 2 },
  editIconBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  content: { fontSize: 15.5, lineHeight: 23, marginTop: 12 },
  pollBox: { marginTop: 12, padding: 12, borderRadius: Radius.md, borderWidth: 1 },
  pollOpt: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: Radius.sm,
    borderWidth: 1,
    marginBottom: 8,
  },
  pollFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  mediaWrap: { marginTop: 12, padding: 8, gap: 8, borderRadius: Radius.md, borderWidth: 1 },
  mediaImg: { width: '100%', height: 280, borderRadius: Radius.sm, backgroundColor: '#141416' },
  videoBox: { width: '100%', height: 280, borderRadius: Radius.sm, overflow: 'hidden', backgroundColor: '#0A0A0A' },
  videoPlayer: { width: '100%', height: '100%' },
  floatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1B1F2B',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 7,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    elevation: 8,
  },
  pillCircle: { padding: 3, borderRadius: 999 },
  pillCircleActive: { backgroundColor: 'rgba(112,112,232,0.32)' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  reactRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  count: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', justifyContent: 'flex-end', padding: 12 },
  optionSheet: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 8 },
  optRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingHorizontal: 8, paddingVertical: 12 },
  optTitle: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  optSub: { fontSize: 12, marginTop: 4, lineHeight: 18 },
  modalSheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  editInput: { borderRadius: Radius.md, padding: 12, minHeight: 104, fontSize: 16, textAlignVertical: 'top' },
  visChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.sm, borderWidth: 1 },
  saveBtn: { marginTop: 16, borderRadius: Radius.md, paddingVertical: 12, alignItems: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});

export const PostCard = React.memo(PostCardInner, (prev, next) => {
  return (
    prev.post.id === next.post.id &&
    prev.post.content === next.post.content &&
    prev.post.reactions_count === next.post.reactions_count &&
    prev.post.comments_count === next.post.comments_count &&
    prev.post.reposts_count === next.post.reposts_count &&
    prev.post.user_reaction === next.post.user_reaction &&
    prev.post.is_bookmarked === next.post.is_bookmarked &&
    prev.post.is_pinned === next.post.is_pinned &&
    prev.post.visibility === next.post.visibility &&
    prev.post.poll === next.post.poll &&
    (prev.post.media?.length ?? 0) === (next.post.media?.length ?? 0) &&
    prev.palette.mode === next.palette.mode &&
    prev.palette.bg === next.palette.bg &&
    prev.allowPin === next.allowPin &&
    prev.alwaysExpanded === next.alwaysExpanded
  );
});
