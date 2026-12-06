import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { BadgeCheck, Image as ImageIcon, Reply, Send, ThumbsUp, X } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { MentionPicker } from '@/components/MentionPicker';
import { PostCard } from '@/components/PostCard';
import { REACTION_LIST, ReactionBadge, ReactionKey } from '@/components/ReactionBadge';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { CommentItem, PostItem } from '@/types/models';

interface PickedCommentMedia {
  uri: string;
  name: string;
  type: string;
}

function buildCommentMedia(asset: ImagePicker.ImagePickerAsset): PickedCommentMedia {
  const uri = asset.uri;
  const rawName = (asset.fileName || uri.split('/').pop() || '').toLowerCase();
  const mime = (asset.mimeType || '').toLowerCase();
  if (mime === 'image/gif' || rawName.endsWith('.gif')) return { uri, name: 'comment.gif', type: 'image/gif' };
  if (mime === 'image/png' || rawName.endsWith('.png')) return { uri, name: 'comment.png', type: 'image/png' };
  if (mime === 'image/webp' || rawName.endsWith('.webp')) return { uri, name: 'comment.webp', type: 'image/webp' };
  return { uri, name: 'comment.jpg', type: 'image/jpeg' };
}

const CM_TOKEN_RE = /((?:https?:\/\/|www\.)[^\s]+|@[a-zA-Z0-9_]{3,30}|#[a-zA-Z0-9_]{2,50})/gi;

function CommentRichText({
  text,
  color,
  linkColor,
  mentionColor,
  onOpenProfile,
  fontSize = 14,
}: {
  text: string;
  color: string;
  linkColor: string;
  mentionColor: string;
  onOpenProfile: (uname: string) => void;
  fontSize?: number;
}) {
  const parts = text.split(CM_TOKEN_RE);
  return (
    <Text style={{ color, fontSize, marginTop: 3 }}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (/^(?:https?:\/\/|www\.)/i.test(part)) {
          const clean = part.replace(/[.,!?;:\)\]]+$/, '');
          const trail = part.slice(clean.length);
          const url = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
          return (
            <React.Fragment key={idx}>
              <Text style={{ color: linkColor, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(url).catch(() => {})}>
                {clean}
              </Text>
              {trail}
            </React.Fragment>
          );
        }
        if (part.startsWith('@') && part.length > 3) {
          const uname = part.slice(1);
          return (
            <Text
              key={idx}
              style={{ color: mentionColor, fontWeight: '700' }}
              onPress={() => {
                if (uname.toLowerCase() !== 'sorotan') onOpenProfile(uname);
              }}
            >
              {part}
            </Text>
          );
        }
        if (part.startsWith('#') && part.length > 2) {
          return (
            <Text key={idx} style={{ color: mentionColor, fontWeight: '600' }}>
              {part}
            </Text>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </Text>
  );
}

export default function PostDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const postId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user, theme, setPickerActive } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();
  const inputRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);

  const [post, setPost] = useState<PostItem | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [text, setText] = useState('');
  const [commentMedia, setCommentMedia] = useState<PickedCommentMedia | null>(null);
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{ parentId: string; displayName: string } | null>(null);
  const [reactPickerCommentId, setReactPickerCommentId] = useState<string | null>(null);
  const [viewerImg, setViewerImg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!postId) {
      setErrorMsg('Invalid post ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ post: PostItem; comments: CommentItem[] }>(`/posts/${encodeURIComponent(postId)}`);
      if (!res.post) {
        setErrorMsg('Post not found or unavailable.');
      } else {
        setPost(res.post);
        setComments(res.comments || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load post.');
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    load();
  }, [load]);

  const pickCommentMedia = async () => {
    setPickerActive(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        // Keep allowsEditing false so animated GIF frames stay intact
        allowsEditing: false,
        quality: 1,
      });
      if (!res.canceled && res.assets[0]) {
        setCommentMedia(buildCommentMedia(res.assets[0]));
      }
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const sendComment = async () => {
    const cleanText = text.trim();
    if ((!cleanText && !commentMedia) || !postId || sending) return;
    const activeMedia = commentMedia;
    const activeReply = replyTarget;

    // Instant Optimistic UI — append comment immediately without screen reload
    const tempId = `tmp_${Date.now()}`;
    const optimistic: CommentItem = {
      id: tempId,
      post_id: postId,
      author_id: user?.id || '',
      parent_id: activeReply?.parentId || null,
      content: cleanText,
      media_url: activeMedia?.uri || null,
      created_at: new Date().toISOString(),
      username: user?.username || 'you',
      display_name: user?.display_name || 'Anda',
      avatar_url: user?.avatar_url || null,
      is_verified: user?.is_verified || 0,
      name_color: user?.name_color || null,
      name_gradient: user?.name_gradient || null,
      name_font: user?.name_font || null,
      name_effect: user?.name_effect || null,
      reactions_count: 0,
      user_reaction: null,
    };
    setComments((prev) => [...prev, optimistic]);
    setPost((p) => (p ? { ...p, comments_count: (p.comments_count || 0) + 1 } : p));
    setText('');
    setCommentMedia(null);
    setReplyTarget(null);
    setSending(true);

    try {
      let res: any;
      if (activeMedia) {
        const fd = new FormData();
        fd.append('content', cleanText);
        if (activeReply?.parentId) fd.append('parent_id', activeReply.parentId);
        fd.append('media', activeMedia as any);
        res = await apiRequest(`/posts/${encodeURIComponent(postId)}/comments`, {
          method: 'POST',
          body: fd,
          isMultipart: true,
        });
      } else {
        res = await apiRequest(`/posts/${encodeURIComponent(postId)}/comments`, {
          method: 'POST',
          body: { content: cleanText, parent_id: activeReply?.parentId || null },
        });
      }
      if (res?.comment) {
        setComments((prev) => prev.map((c) => (c.id === tempId ? res.comment : c)));
      }
    } catch (err: any) {
      setComments((prev) => prev.filter((c) => c.id !== tempId));
      setPost((p) => (p ? { ...p, comments_count: Math.max(0, (p.comments_count || 1) - 1) } : p));
      setText(cleanText);
      Alert.alert('Error', err?.message || 'Unable to post comment.');
    } finally {
      setSending(false);
    }
  };

  const reactComment = async (commentId: string, type: ReactionKey) => {
    setReactPickerCommentId(null);
    if (commentId.startsWith('tmp_')) return;
    const prevList = comments;
    setComments((list) =>
      list.map((c) => {
        if (c.id !== commentId) return c;
        const wasSame = c.user_reaction === type;
        const hadAny = Boolean(c.user_reaction);
        const curCnt = Number(c.reactions_count || 0);
        const nextCnt = wasSame ? Math.max(0, curCnt - 1) : hadAny ? curCnt : curCnt + 1;
        return { ...c, user_reaction: wasSame ? null : type, reactions_count: nextCnt };
      })
    );
    try {
      const res = await apiRequest<{ reaction: { active: string | null; count: number } }>(
        `/comments/${encodeURIComponent(commentId)}/react`,
        { method: 'POST', body: { type } }
      );
      if (res?.reaction) {
        setComments((list) =>
          list.map((c) =>
            c.id === commentId
              ? { ...c, user_reaction: res.reaction.active, reactions_count: res.reaction.count }
              : c
          )
        );
      }
    } catch (err: any) {
      setComments(prevList);
      Alert.alert('Error', err?.message || 'Gagal memberi reaksi komentar.');
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={palette.violet} />
      </View>
    );
  }

  if (errorMsg || !post) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: palette.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>
          {errorMsg || 'Post could not be loaded.'}
        </Text>
        <Pressable onPress={load} style={{ marginTop: 14, backgroundColor: palette.violet, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999 }}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  // Group top-level comments and nested replies
  const roots = comments.filter((c) => !c.parent_id);
  const repliesByParent: Record<string, CommentItem[]> = {};
  comments.forEach((c) => {
    if (c.parent_id) {
      if (!repliesByParent[c.parent_id]) repliesByParent[c.parent_id] = [];
      repliesByParent[c.parent_id].push(c);
    }
  });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 74}
    >
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 14 }} keyboardShouldPersistTaps="handled">
        <PostCard
          post={post}
          palette={palette}
          alwaysExpanded
          onReact={async (pid, type) => {
            const res = await apiRequest(`/posts/${pid}/react`, { method: 'POST', body: { type } });
            setPost((p) => (p ? { ...p, user_reaction: res.reaction.active, reactions_count: res.reaction.count } : p));
          }}
          onBookmark={async (pid) => {
            const res = await apiRequest(`/posts/${pid}/bookmark`, { method: 'POST' });
            setPost((p) => (p ? { ...p, is_bookmarked: res.bookmarked ? 1 : 0 } : p));
          }}
          onOpen={() => {}}
          onOpenProfile={(uname) => router.push(`/user/${uname}`)}
        />

        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>
          Komentar ({comments.length})
        </Text>

        {comments.length === 0 ? (
          <Text style={{ color: palette.muted, marginBottom: 16 }}>Belum ada komentar. Jadilah yang pertama membalas!</Text>
        ) : (
          roots.map((cm) => {
            const childReplies = repliesByParent[cm.id] || [];
            const cmMediaUrl = resolveMediaUrl(cm.media_url);
            return (
              <View key={cm.id} style={[styles.commentCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => router.push(`/user/${cm.username}`)}>
                    <Avatar uri={cm.avatar_url} name={cm.display_name} size={34} />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <Pressable onPress={() => router.push(`/user/${cm.username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <StyledName
                        name={cm.display_name}
                        nameColor={cm.name_color}
                        nameGradient={cm.name_gradient}
                        nameFont={cm.name_font}
                        nameEffect={cm.name_effect}
                        fallbackColor={palette.text}
                        fontSize={13}
                        fontWeight="700"
                      />
                      {Boolean(cm.is_verified) && <BadgeCheck size={14} color={palette.mint} />}
                    </Pressable>
                    {cm.content ? (
                      <CommentRichText
                        text={cm.content}
                        color={palette.text}
                        linkColor={palette.mint}
                        mentionColor={palette.violet}
                        onOpenProfile={(u) => router.push(`/user/${u}`)}
                      />
                    ) : null}
                    {cmMediaUrl ? (
                      <Pressable onPress={() => setViewerImg(cmMediaUrl)} style={{ marginTop: 6 }}>
                        <Image source={{ uri: cmMediaUrl }} style={styles.commentImg} resizeMode="cover" />
                      </Pressable>
                    ) : null}
                    <View style={styles.cmActionRow}>
                      <Pressable
                        onPress={() => setReactPickerCommentId((cur) => (cur === cm.id ? null : cm.id))}
                        style={[styles.cmReactBtn, cm.user_reaction ? { backgroundColor: palette.violetSoft } : null]}
                      >
                        {cm.user_reaction ? (
                          <ReactionBadge type={cm.user_reaction as ReactionKey} size={16} />
                        ) : (
                          <ThumbsUp size={13} color={palette.muted} />
                        )}
                        {Number(cm.reactions_count || 0) > 0 && (
                          <Text style={{ color: cm.user_reaction ? palette.violet : palette.muted, fontWeight: '700', fontSize: 12 }}>
                            {cm.reactions_count}
                          </Text>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setReplyTarget({ parentId: cm.id, displayName: cm.display_name });
                          inputRef.current?.focus();
                        }}
                        style={styles.cmReactBtn}
                      >
                        <Reply size={13} color={palette.violet} />
                        <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 12 }}>Balas</Text>
                      </Pressable>
                    </View>

                    {reactPickerCommentId === cm.id && (
                      <View style={[styles.cmReactPicker, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                        {REACTION_LIST.map((r) => (
                          <Pressable
                            key={r.key}
                            onPress={() => reactComment(cm.id, r.key)}
                            style={[styles.cmReactPickItem, cm.user_reaction === r.key && { backgroundColor: palette.violetSoft }]}
                          >
                            <ReactionBadge type={r.key} size={26} />
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                </View>

                {childReplies.length > 0 && (
                  <View style={[styles.repliesWrap, { borderLeftColor: palette.border }]}>
                    {childReplies.map((rep) => {
                      const repMediaUrl = resolveMediaUrl(rep.media_url);
                      return (
                        <View key={rep.id} style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                          <Pressable onPress={() => router.push(`/user/${rep.username}`)}>
                            <Avatar uri={rep.avatar_url} name={rep.display_name} size={26} />
                          </Pressable>
                          <View style={{ flex: 1 }}>
                            <Pressable onPress={() => router.push(`/user/${rep.username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <StyledName
                                name={rep.display_name}
                                nameColor={rep.name_color}
                                nameGradient={rep.name_gradient}
                                nameFont={rep.name_font}
                                nameEffect={rep.name_effect}
                                fallbackColor={palette.text}
                                fontSize={12}
                                fontWeight="700"
                              />
                              {Boolean(rep.is_verified) && <BadgeCheck size={13} color={palette.mint} />}
                            </Pressable>
                            {rep.content ? (
                              <CommentRichText
                                text={rep.content}
                                color={palette.text}
                                linkColor={palette.mint}
                                mentionColor={palette.violet}
                                onOpenProfile={(u) => router.push(`/user/${u}`)}
                                fontSize={13}
                              />
                            ) : null}
                            {repMediaUrl ? (
                              <Pressable onPress={() => setViewerImg(repMediaUrl)} style={{ marginTop: 5 }}>
                                <Image source={{ uri: repMediaUrl }} style={styles.replyImg} resizeMode="cover" />
                              </Pressable>
                            ) : null}
                            <View style={styles.cmActionRow}>
                              <Pressable
                                onPress={() => setReactPickerCommentId((cur) => (cur === rep.id ? null : rep.id))}
                                style={[styles.cmReactBtn, rep.user_reaction ? { backgroundColor: palette.violetSoft } : null]}
                              >
                                {rep.user_reaction ? (
                                  <ReactionBadge type={rep.user_reaction as ReactionKey} size={14} />
                                ) : (
                                  <ThumbsUp size={12} color={palette.muted} />
                                )}
                                {Number(rep.reactions_count || 0) > 0 && (
                                  <Text style={{ color: rep.user_reaction ? palette.violet : palette.muted, fontWeight: '700', fontSize: 11 }}>
                                    {rep.reactions_count}
                                  </Text>
                                )}
                              </Pressable>

                              <Pressable
                                onPress={() => {
                                  setReplyTarget({ parentId: cm.id, displayName: rep.display_name });
                                  inputRef.current?.focus();
                                }}
                                style={styles.cmReactBtn}
                              >
                                <Reply size={12} color={palette.muted} />
                                <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 11 }}>Balas</Text>
                              </Pressable>
                            </View>

                            {reactPickerCommentId === rep.id && (
                              <View style={[styles.cmReactPicker, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                                {REACTION_LIST.map((r) => (
                                  <Pressable
                                    key={r.key}
                                    onPress={() => reactComment(rep.id, r.key)}
                                    style={[styles.cmReactPickItem, rep.user_reaction === r.key && { backgroundColor: palette.violetSoft }]}
                                  >
                                    <ReactionBadge type={r.key} size={24} />
                                  </Pressable>
                                ))}
                              </View>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {replyTarget && (
        <View style={[styles.replyBanner, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.violet, fontSize: 12, fontWeight: '700' }}>
            Membalas komentar {replyTarget.displayName}
          </Text>
          <Pressable onPress={() => setReplyTarget(null)}>
            <X size={16} color={palette.muted} />
          </Pressable>
        </View>
      )}

      {commentMedia && (
        <View style={[styles.mediaPreviewBar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
          <Image source={{ uri: commentMedia.uri }} style={styles.previewThumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>
              {commentMedia.type === 'image/gif' ? 'GIF siap dikirim' : 'Gambar siap dikirim'}
            </Text>
            <Text style={{ color: palette.muted, fontSize: 11 }}>{commentMedia.name}</Text>
          </View>
          <Pressable onPress={() => setCommentMedia(null)} style={{ padding: 6 }}>
            <X size={18} color={palette.muted} />
          </Pressable>
        </View>
      )}

      <View style={{ paddingHorizontal: 10 }}>
        <MentionPicker text={text} palette={palette} onSelect={setText} />
      </View>

      <View style={[styles.inputBar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
        <Pressable
          onPress={pickCommentMedia}
          style={[styles.mediaBtn, { backgroundColor: commentMedia ? palette.violetSoft : palette.elevated }]}
          accessibilityLabel="Kirim Foto atau GIF"
        >
          <ImageIcon size={18} color={commentMedia ? palette.violet : palette.text} />
        </Pressable>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          multiline
          blurOnSubmit={false}
          placeholder={replyTarget ? `Balas ${replyTarget.displayName}...` : 'Tulis komentar atau kirim foto/GIF...'}
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, maxHeight: 110, textAlignVertical: 'top' }]}
        />
        <Pressable
          onPress={sendComment}
          disabled={sending || (!text.trim() && !commentMedia)}
          style={[styles.sendBtn, { backgroundColor: palette.violet, opacity: sending || (!text.trim() && !commentMedia) ? 0.55 : 1 }]}
        >
          {sending ? <ActivityIndicator size="small" color="#FFF" /> : <Send size={18} color="#FFF" />}
        </Pressable>
      </View>

      <Modal visible={Boolean(viewerImg)} animationType="fade" transparent onRequestClose={() => setViewerImg(null)}>
        <View style={styles.lightbox}>
          <Pressable onPress={() => setViewerImg(null)} style={styles.lightboxClose}>
            <X size={24} color="#FFF" />
          </Pressable>
          {viewerImg ? <Image source={{ uri: viewerImg }} style={{ width: '96%', height: '82%' }} resizeMode="contain" /> : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  commentCard: { padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
  cmActionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  cmReactBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  cmReactPicker: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  cmReactPickItem: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  commentImg: { width: 210, height: 160, borderRadius: 12, backgroundColor: '#191C28' },
  replyImg: { width: 180, height: 140, borderRadius: 10, backgroundColor: '#191C28' },
  repliesWrap: { marginLeft: 26, marginTop: 6, paddingLeft: 10, borderLeftWidth: 2 },
  replyBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 1 },
  mediaPreviewBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1 },
  previewThumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: '#191C28' },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1 },
  mediaBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, maxHeight: 110 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});
