import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Image as ImageIcon, Send } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { ChatMessage } from '@/types/models';

export default function ChatDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user, theme } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState('');
  const listRef = useRef<FlatList>(null);

  const loadMessages = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>(`/messages/${id}`);
      setMessages(res.messages || []);
    } catch {
      // Quietly ignore transient poll errors
    }
  }, [id]);

  useEffect(() => {
    loadMessages();
    const timer = setInterval(loadMessages, 4000);
    return () => clearInterval(timer);
  }, [loadMessages]);

  const sendText = async () => {
    if (!body.trim() || !id) return;
    const msgText = body.trim();
    setBody('');
    try {
      const res = await apiRequest<{ message: ChatMessage }>(`/messages/${id}`, {
        method: 'POST',
        body: { body: msgText },
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      Alert.alert('Send Failed', err?.message);
    }
  };

  const sendImage = async () => {
    if (!id) return;
    const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (pick.canceled || !pick.assets[0]) return;
    try {
      const fd = new FormData();
      fd.append('body', '');
      fd.append('attachment', { uri: pick.assets[0].uri, name: 'chat.jpg', type: 'image/jpeg' } as any);
      const res = await apiRequest<{ message: ChatMessage }>(`/messages/${id}`, {
        method: 'POST',
        body: fd,
        isMultipart: true,
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}
    >
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 14 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const mine = item.sender_id === user?.id;
          return (
            <View
              style={[
                styles.bubble,
                mine
                  ? { alignSelf: 'flex-end', backgroundColor: palette.violet }
                  : { alignSelf: 'flex-start', backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1 },
              ]}
            >
              {item.attachment_url && item.attachment_type === 'image' && (
                <Image source={{ uri: resolveMediaUrl(item.attachment_url) || item.attachment_url }} style={{ width: 200, height: 150, borderRadius: 10, marginBottom: 6 }} />
              )}
              {item.body ? <Text style={{ color: mine ? '#FFF' : palette.text, fontSize: 15 }}>{item.body}</Text> : null}
              <Text style={{ color: mine ? 'rgba(255,255,255,0.75)' : palette.muted, fontSize: 11, marginTop: 4 }}>
                {item.display_name}
              </Text>
            </View>
          );
        }}
      />

      <View style={[styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
        <Pressable onPress={sendImage} style={[styles.iconBtn, { backgroundColor: palette.elevated }]}>
          <ImageIcon size={18} color={palette.text} />
        </Pressable>
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder="Message..."
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
        />
        <Pressable onPress={sendText} style={[styles.iconBtn, { backgroundColor: palette.violet }]}>
          <Send size={18} color="#FFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '80%', padding: 12, borderRadius: 16, marginBottom: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
