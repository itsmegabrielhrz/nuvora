import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ResizeMode, Video } from 'expo-av';
import { BadgeCheck, Bookmark, MessageCircle, Repeat2, ThumbsUp } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { REACTION_LIST, ReactionBadge, ReactionKey } from '@/components/ReactionBadge';
import { Radius, ThemePalette } from '@/theme/tokens';
import { PostItem, PostPoll } from '@/types/models';

interface PostCardProps {
  post: PostItem;
  palette: ThemePalette;
  onReact: (postId: string, type: string) => void;
  onBookmark: (postId: string) => void;
  onRepost?: (postId: string) => void;
  onOpen: (postId: string) => void;
  onOpenProfile?: (username: string) => void;
}

export function PostCard({ post, palette, onReact, onBookmark, onRepost, onOpen, onOpenProfile }: PostCardProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [localPoll, setLocalPoll] = useState<PostPoll | null>(post.poll || null);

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

  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Pressable
        onPress={() => (onOpenProfile ? onOpenProfile(post.username) : onOpen(post.id))}
        style={styles.header}
      >
        <Avatar uri={post.avatar_url} name={post.display_name} size={40} />
        <View style={styles.headerText}>
          <View style={styles.nameRow}>
            <Text style={[styles.displayName, { color: palette.text }]} numberOfLines={1}>
              {post.display_name}
            </Text>
            {Boolean(post.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
          </View>
          <Text style={[styles.meta, { color: palette.muted }]} numberOfLines={1}>
            @{post.username} · {post.visibility}
            {post.community_name ? ` · ${post.community_name}` : ''}
          </Text>
        </View>
      </Pressable>

      {post.content.trim().length > 0 && (
        <Pressable onPress={() => onOpen(post.id)}>
          <Text style={[styles.content, { color: palette.text }]}>{post.content}</Text>
        </Pressable>
      )}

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
        <View style={styles.mediaWrap}>
          {post.media.map((m) => {
            const mediaUrl = resolveMediaUrl(m.file_url);
            if (!mediaUrl) return null;
            return m.media_type === 'video' ? (
              <View key={m.id} style={styles.videoBox}>
                <Video
                  source={{ uri: mediaUrl }}
                  style={styles.videoPlayer}
                  useNativeControls
                  resizeMode={ResizeMode.CONTAIN}
                  shouldPlay={false}
                />
              </View>
            ) : (
              <Image key={m.id} source={{ uri: mediaUrl }} style={styles.mediaImg} resizeMode="cover" />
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
                onReact(post.id, key);
              }}
              style={[styles.pillCircle, post.user_reaction === key && styles.pillCircleActive]}
              accessibilityLabel={`React ${key}`}
            >
              <ReactionBadge type={key as ReactionKey} size={36} />
            </Pressable>
          ))}
        </View>
      )}

      <View style={[styles.actions, { borderTopColor: palette.border }]}>
        <Pressable
          onPress={() => setPickerOpen((v) => !v)}
          onLongPress={() => setPickerOpen(true)}
          style={[styles.actionBtn, Boolean(activeObj) && { backgroundColor: palette.violetSoft }]}
          accessibilityLabel="React to post"
        >
          {activeObj ? (
            <ReactionBadge type={activeObj.key} size={20} />
          ) : (
            <ThumbsUp size={17} color={palette.muted} />
          )}
          <Text style={[styles.count, { color: activeObj ? activeObj.color : palette.muted }]}>
            {activeObj ? activeObj.label : 'Like'} {post.reactions_count}
          </Text>
        </Pressable>

        <View style={styles.reactRow}>
          <Pressable onPress={() => onOpen(post.id)} style={styles.actionBtn} accessibilityLabel="Comments">
            <MessageCircle size={17} color={palette.muted} />
            <Text style={[styles.count, { color: palette.muted }]}>{post.comments_count}</Text>
          </Pressable>
          <Pressable
            onPress={() => onRepost && onRepost(post.id)}
            style={styles.actionBtn}
            accessibilityLabel="Share"
          >
            <Repeat2 size={17} color={palette.muted} />
            <Text style={[styles.count, { color: palette.muted }]}>{post.reposts_count}</Text>
          </Pressable>
          <Pressable
            onPress={() => onBookmark(post.id)}
            style={[styles.actionBtn, Boolean(post.is_bookmarked) && { backgroundColor: palette.violetSoft }]}
            accessibilityLabel="Bookmark"
          >
            <Bookmark size={17} color={post.is_bookmarked ? palette.violet : palette.muted} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 15, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerText: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  displayName: { fontWeight: '700', fontSize: 15 },
  meta: { fontSize: 12, marginTop: 1 },
  content: { fontSize: 15, lineHeight: 22, marginTop: 11 },
  pollBox: { marginTop: 10, padding: 12, borderRadius: Radius.md, borderWidth: 1 },
  pollOpt: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 6,
  },
  pollFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  mediaWrap: { marginTop: 10, gap: 8 },
  mediaImg: { width: '100%', height: 260, borderRadius: Radius.md, backgroundColor: '#191C28' },
  videoBox: { width: '100%', height: 280, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: '#000000' },
  videoPlayer: { width: '100%', height: '100%' },
  floatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#242633',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    elevation: 8,
  },
  pillCircle: { padding: 2, borderRadius: 999 },
  pillCircleActive: { backgroundColor: 'rgba(128,103,235,0.35)' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  reactRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  count: { fontSize: 12, fontWeight: '700' },
});
