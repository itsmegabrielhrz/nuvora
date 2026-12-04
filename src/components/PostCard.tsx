import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { ResizeMode, Video } from 'expo-av';
import {
  BadgeCheck,
  Bookmark,
  Frown,
  Heart,
  MessageCircle,
  Repeat2,
  Smile,
  Sparkles,
  ThumbsUp,
  Zap,
} from 'lucide-react-native';
import { Avatar } from '@/components/Avatar';
import { Radius, ThemePalette } from '@/theme/tokens';
import { PostItem } from '@/types/models';

interface PostCardProps {
  post: PostItem;
  palette: ThemePalette;
  onReact: (postId: string, type: string) => void;
  onBookmark: (postId: string) => void;
  onRepost?: (postId: string) => void;
  onOpen: (postId: string) => void;
  onOpenProfile?: (username: string) => void;
}

const REACTIONS: Array<{ key: string; label: string; Icon: any }> = [
  { key: 'like', label: 'Like', Icon: ThumbsUp },
  { key: 'love', label: 'Love', Icon: Heart },
  { key: 'laugh', label: 'Laugh', Icon: Smile },
  { key: 'wow', label: 'Wow', Icon: Zap },
  { key: 'support', label: 'Support', Icon: Sparkles },
  { key: 'sad', label: 'Sad', Icon: Frown },
];

export function PostCard({ post, palette, onReact, onBookmark, onRepost, onOpen, onOpenProfile }: PostCardProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const activeObj = REACTIONS.find((r) => r.key === post.user_reaction);
  const ActiveIcon = activeObj ? activeObj.Icon : ThumbsUp;
  const activeLabel = activeObj ? activeObj.label : 'Like';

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

      {post.media && post.media.length > 0 && (
        <View style={styles.mediaWrap}>
          {post.media.map((m) =>
            m.media_type === 'video' ? (
              <View key={m.id} style={styles.videoBox}>
                <Video
                  source={{ uri: m.file_url }}
                  style={styles.videoPlayer}
                  useNativeControls
                  resizeMode={ResizeMode.CONTAIN}
                  shouldPlay={false}
                />
              </View>
            ) : (
              <Image
                key={m.id}
                source={{ uri: m.file_url }}
                style={styles.mediaImg}
                resizeMode="cover"
              />
            )
          )}
        </View>
      )}

      {/* Floating Unified Reaction Picker */}
      {pickerOpen && (
        <View style={[styles.pickerBar, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
          {REACTIONS.map(({ key, label, Icon }) => {
            const isSel = post.user_reaction === key;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  setPickerOpen(false);
                  onReact(post.id, key);
                }}
                style={[styles.pickerItem, isSel && { backgroundColor: palette.violetSoft }]}
              >
                <Icon size={18} color={isSel ? palette.violet : palette.text} />
                <Text style={{ color: isSel ? palette.violet : palette.muted, fontSize: 10, fontWeight: '700' }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={[styles.actions, { borderTopColor: palette.border }]}>
        <Pressable
          onPress={() => setPickerOpen((v) => !v)}
          onLongPress={() => setPickerOpen(true)}
          style={[styles.actionBtn, Boolean(activeObj) && { backgroundColor: palette.violetSoft }]}
          accessibilityLabel="React to post"
        >
          <ActiveIcon size={17} color={activeObj ? palette.violet : palette.muted} />
          <Text style={[styles.count, { color: activeObj ? palette.violet : palette.muted }]}>
            {activeLabel} ({post.reactions_count})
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
  mediaWrap: { marginTop: 10, gap: 8 },
  mediaImg: { width: '100%', height: 250, borderRadius: Radius.md },
  videoBox: { width: '100%', height: 280, borderRadius: Radius.md, overflow: 'hidden', backgroundColor: '#000000' },
  videoPlayer: { width: '100%', height: '100%' },
  pickerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: Radius.lg,
    borderWidth: 1,
    marginTop: 10,
  },
  pickerItem: { alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, borderRadius: Radius.md, gap: 2 },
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
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  count: { fontSize: 12, fontWeight: '600' },
});
