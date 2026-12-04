import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  BadgeCheck,
  Bookmark,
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
  onOpen: (postId: string) => void;
}

const REACTIONS: Array<{ key: string; Icon: any }> = [
  { key: 'like', Icon: ThumbsUp },
  { key: 'love', Icon: Heart },
  { key: 'laugh', Icon: Smile },
  { key: 'wow', Icon: Zap },
  { key: 'support', Icon: Sparkles },
];

export function PostCard({ post, palette, onReact, onBookmark, onOpen }: PostCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Pressable onPress={() => onOpen(post.id)} style={styles.header}>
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
          {post.media.map((m) => (
            <Image
              key={m.id}
              source={{ uri: m.file_url }}
              style={styles.mediaImg}
              resizeMode="cover"
            />
          ))}
        </View>
      )}

      <View style={[styles.actions, { borderTopColor: palette.border }]}>
        <View style={styles.reactRow}>
          {REACTIONS.map(({ key, Icon }) => {
            const active = post.user_reaction === key;
            return (
              <Pressable
                key={key}
                onPress={() => onReact(post.id, key)}
                style={[
                  styles.actionBtn,
                  active && { backgroundColor: palette.violetSoft },
                ]}
                accessibilityLabel={`React ${key}`}
              >
                <Icon size={16} color={active ? palette.violet : palette.muted} />
                {key === 'like' && (
                  <Text style={[styles.count, { color: active ? palette.violet : palette.muted }]}>
                    {post.reactions_count}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.reactRow}>
          <Pressable onPress={() => onOpen(post.id)} style={styles.actionBtn} accessibilityLabel="Comments">
            <MessageCircle size={16} color={palette.muted} />
            <Text style={[styles.count, { color: palette.muted }]}>{post.comments_count}</Text>
          </Pressable>
          <View style={styles.actionBtn}>
            <Repeat2 size={16} color={palette.muted} />
            <Text style={[styles.count, { color: palette.muted }]}>{post.reposts_count}</Text>
          </View>
          <Pressable
            onPress={() => onBookmark(post.id)}
            style={[styles.actionBtn, Boolean(post.is_bookmarked) && { backgroundColor: palette.violetSoft }]}
            accessibilityLabel="Bookmark"
          >
            <Bookmark size={16} color={post.is_bookmarked ? palette.violet : palette.muted} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: 15,
    marginBottom: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerText: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  displayName: { fontWeight: '700', fontSize: 15 },
  meta: { fontSize: 12, marginTop: 1 },
  content: { fontSize: 15, lineHeight: 22, marginTop: 11 },
  mediaWrap: { marginTop: 10, gap: 6 },
  mediaImg: { width: '100%', height: 240, borderRadius: Radius.md },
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
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  count: { fontSize: 12, fontWeight: '600' },
});
