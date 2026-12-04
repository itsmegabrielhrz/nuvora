import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { PostCard } from '@/components/PostCard';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { CommentItem, PostItem } from '@/types/models';

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [post, setPost] = useState<PostItem | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ post: PostItem; comments: CommentItem[] }>(`/posts/${id}`);
      setPost(res.post);
      setComments(res.comments || []);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const sendComment = async () => {
    if (!text.trim() || !id) return;
    try {
      await apiRequest(`/posts/${id}/comments`, { method: 'POST', body: { content: text.trim() } });
      setText('');
      load();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  if (loading || !post) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}
    >
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <PostCard
          post={post}
          palette={palette}
          onReact={async (pid, type) => {
            const res = await apiRequest(`/posts/${pid}/react`, { method: 'POST', body: { type } });
            setPost((p) => (p ? { ...p, user_reaction: res.reaction.active, reactions_count: res.reaction.count } : p));
          }}
          onBookmark={async (pid) => {
            const res = await apiRequest(`/posts/${pid}/bookmark`, { method: 'POST' });
            setPost((p) => (p ? { ...p, is_bookmarked: res.bookmarked ? 1 : 0 } : p));
          }}
          onOpen={() => {}}
        />

        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>
          Comments ({comments.length})
        </Text>

        {comments.map((cm) => (
          <View key={cm.id} style={[styles.commentCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Avatar uri={cm.avatar_url} name={cm.display_name} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>{cm.display_name}</Text>
              <Text style={{ color: palette.text, marginTop: 3 }}>{cm.content}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.inputBar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Write a reply..."
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
        />
        <Pressable onPress={sendComment} style={[styles.sendBtn, { backgroundColor: palette.violet }]}>
          <Send size={18} color="#FFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  commentCard: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14 },
  sendBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
