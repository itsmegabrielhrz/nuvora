import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio, ResizeMode, Video } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Reply,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { StyledName } from '@/components/StyledName';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { ChatMessage } from '@/types/models';

export default function ChatDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user, theme, refreshMe, setPickerActive } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [viewerImg, setViewerImg] = useState<string | null>(null);

  // Voice Note Recording & Playback
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recSeconds, setRecSeconds] = useState(0);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  const listRef = useRef<FlatList>(null);
  const lastTypingSent = useRef(0);

  const loadMessages = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiRequest<{ messages: ChatMessage[]; typing?: Array<{ display_name: string }> }>(`/messages/${id}`);
      setMessages(res.messages || []);
      setTypingNames((res.typing || []).map((t) => t.display_name));
    } catch {
      // Quietly ignore transient poll errors
    }
  }, [id]);

  useEffect(() => {
    loadMessages().then(() => refreshMe().catch(() => {}));
    const timer = setInterval(loadMessages, 4000);
    return () => {
      clearInterval(timer);
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      if (soundRef.current) soundRef.current.unloadAsync().catch(() => {});
    };
  }, [loadMessages, refreshMe]);

  const onTextChange = (val: string) => {
    setBody(val);
    const now = Date.now();
    if (id && now - lastTypingSent.current > 3000) {
      lastTypingSent.current = now;
      apiRequest(`/messages/${id}/typing`, { method: 'POST' }).catch(() => {});
    }
  };

  const sendTextOrEdit = async () => {
    if (!body.trim() || !id) return;
    const msgText = body.trim();

    if (editingMsg) {
      try {
        await apiRequest(`/messages/${id}/edit/${editingMsg.id}`, {
          method: 'POST',
          body: { body: msgText },
        });
        setMessages((prev) => prev.map((m) => (m.id === editingMsg.id ? { ...m, body: msgText, is_edited: true } : m)));
        setEditingMsg(null);
        setBody('');
      } catch (err: any) {
        Alert.alert('Edit Failed', err?.message || 'Unable to edit message.');
      }
      return;
    }

    setBody('');
    const repId = replyTo?.id || null;
    setReplyTo(null);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(`/messages/${id}`, {
        method: 'POST',
        body: { body: msgText, reply_to_id: repId },
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      Alert.alert('Send Failed', err?.message);
    }
  };

  const sendMedia = async () => {
    if (!id) return;
    setPickerActive(true);
    let pick;
    try {
      pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.85 });
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
    if (pick.canceled || !pick.assets[0]) return;
    const a = pick.assets[0];
    const isVid = a.type === 'video';
    try {
      const fd = new FormData();
      fd.append('body', '');
      if (replyTo) fd.append('reply_to_id', replyTo.id);
      fd.append('attachment', {
        uri: a.uri,
        name: a.fileName || (isVid ? 'chat.mp4' : 'chat.jpg'),
        type: a.mimeType || (isVid ? 'video/mp4' : 'image/jpeg'),
      } as any);
      const res = await apiRequest<{ message: ChatMessage }>(`/messages/${id}`, {
        method: 'POST',
        body: fd,
        isMultipart: true,
      });
      setReplyTo(null);
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message);
    }
  };

  const sendFile = async () => {
    if (!id) return;
    setPickerActive(true);
    try {
      const pick = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (pick.canceled || !pick.assets || !pick.assets[0]) return;
      const f = pick.assets[0];
      const fd = new FormData();
      fd.append('body', '');
      if (replyTo) fd.append('reply_to_id', replyTo.id);
      fd.append('attachment', {
        uri: f.uri,
        name: f.name || 'document.pdf',
        type: f.mimeType || 'application/octet-stream',
      } as any);
      const res = await apiRequest<{ message: ChatMessage }>(`/messages/${id}`, {
        method: 'POST',
        body: fd,
        isMultipart: true,
      });
      setReplyTo(null);
      setMessages((prev) => [...prev, res.message]);
    } catch (err: any) {
      Alert.alert('File Upload Failed', err?.message || 'Unsupported file type.');
    } finally {
      setTimeout(() => setPickerActive(false), 600);
    }
  };

  const startVoiceRecord = async () => {
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Izin mikrofon diperlukan untuk merekam Voice Note.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording: rec } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      setRecording(rec);
      setRecSeconds(0);
      recTimerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch (err: any) {
      Alert.alert('Voice Note Error', err?.message || 'Unable to start recording.');
    }
  };

  const stopVoiceRecord = async (shouldSend: boolean) => {
    if (!recording) return;
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    try {
      await recording.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const uri = recording.getURI();
      setRecording(null);
      if (shouldSend && uri && id) {
        const fd = new FormData();
        fd.append('body', '');
        if (replyTo) fd.append('reply_to_id', replyTo.id);
        fd.append('attachment', { uri, name: 'voicenote.m4a', type: 'audio/mp4' } as any);
        const res = await apiRequest<{ message: ChatMessage }>(`/messages/${id}`, {
          method: 'POST',
          body: fd,
          isMultipart: true,
        });
        setReplyTo(null);
        setMessages((prev) => [...prev, res.message]);
      }
    } catch (err: any) {
      setRecording(null);
      Alert.alert('Voice Send Failed', err?.message);
    }
  };

  const togglePlayVoice = async (msgId: string, url: string) => {
    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
      if (playingId === msgId) {
        setPlayingId(null);
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true });
      soundRef.current = sound;
      setPlayingId(msgId);
      sound.setOnPlaybackStatusUpdate((st) => {
        if (st.isLoaded && st.didJustFinish) {
          setPlayingId(null);
        }
      });
    } catch {
      Alert.alert('Audio Error', 'Unable to play voice note.');
    }
  };

  const deleteMsg = (msg: ChatMessage) => {
    if (!id) return;
    Alert.alert('Hapus Pesan', 'Hapus pesan ini untuk semua orang?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/messages/${id}/delete/${msg.id}`, { method: 'POST' });
            setMessages((prev) =>
              prev.map((m) =>
                m.id === msg.id
                  ? { ...m, is_deleted: true, body: 'Pesan ini telah dihapus', attachment_url: null, attachment_type: 'none' }
                  : m
              )
            );
          } catch (err: any) {
            Alert.alert('Error', err?.message);
          }
        },
      },
    ]);
  };

  const formatTimer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  const deleteWholeChat = () => {
    if (!id) return;
    Alert.alert('Hapus Chat Ini', 'Hapus seluruh percakapan ini dari daftar pesan Anda?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus Chat',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/messages/${id}/delete-chat`, { method: 'POST' });
            refreshMe().catch(() => {});
            router.replace('/(tabs)/messages');
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Gagal menghapus chat.');
          }
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8, backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border }}>
        <Text style={{ color: typingNames.length > 0 ? palette.mint : palette.muted, fontSize: 12, fontWeight: '600' }}>
          {typingNames.length > 0 ? `${typingNames.join(', ')} sedang mengetik...` : 'Pesan Langsung'}
        </Text>
        <Pressable onPress={deleteWholeChat} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, backgroundColor: palette.dangerSoft }}>
          <Trash2 size={13} color={palette.danger} />
          <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>Hapus Chat</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 14 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const mine = item.sender_id === user?.id;
          const isDel = Boolean(item.is_deleted);
          const attUrl = resolveMediaUrl(item.attachment_url);
          return (
            <View
              style={[
                styles.bubble,
                mine
                  ? { alignSelf: 'flex-end', backgroundColor: palette.violet }
                  : { alignSelf: 'flex-start', backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1 },
                isDel && { opacity: 0.65 },
              ]}
            >
              {/* Quoted Reply Preview */}
              {!isDel && item.reply_preview && (
                <View style={styles.replyQuote}>
                  <Text style={{ color: palette.mint, fontWeight: '700', fontSize: 11 }}>{item.reply_preview.display_name}</Text>
                  <Text style={{ color: mine ? '#FFF' : palette.text, fontSize: 12 }} numberOfLines={2}>
                    {item.reply_preview.body || `[${item.reply_preview.attachment_type}]`}
                  </Text>
                </View>
              )}

              {/* Image Attachment -> Click to Open Full-Screen Viewer */}
              {!isDel && attUrl && item.attachment_type === 'image' && (
                <Pressable onPress={() => setViewerImg(attUrl)}>
                  <Image source={{ uri: attUrl }} style={{ width: 220, height: 170, borderRadius: 10, marginBottom: 6 }} resizeMode="cover" />
                </Pressable>
              )}

              {/* Video Attachment */}
              {!isDel && attUrl && item.attachment_type === 'video' && (
                <Video source={{ uri: attUrl }} style={{ width: 220, height: 170, borderRadius: 10, marginBottom: 6 }} useNativeControls resizeMode={ResizeMode.CONTAIN} />
              )}

              {/* Voice Note Player */}
              {!isDel && attUrl && item.attachment_type === 'voice' && (
                <Pressable onPress={() => togglePlayVoice(item.id, attUrl)} style={styles.voicePlayer}>
                  {playingId === item.id ? <Pause size={18} color="#FFF" /> : <Play size={18} color="#FFF" />}
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>
                    {playingId === item.id ? 'Memutar Voice Note...' : 'Putar Voice Note'}
                  </Text>
                </Pressable>
              )}

              {/* File Attachment Card */}
              {!isDel && attUrl && item.attachment_type === 'file' && (
                <Pressable onPress={() => Linking.openURL(attUrl)} style={styles.fileChip}>
                  <FileText size={18} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13, flex: 1 }} numberOfLines={1}>
                    {item.attachment_name || 'Download File'}
                  </Text>
                </Pressable>
              )}

              {item.body ? (
                <Text style={{ color: mine ? '#FFF' : palette.text, fontSize: 15, fontStyle: isDel ? 'italic' : 'normal' }}>
                  {item.body}
                </Text>
              ) : null}

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <StyledName
                    name={item.display_name}
                    nameColor={item.name_color}
                    nameGradient={item.name_gradient}
                    nameFont={item.name_font}
                    nameEffect={(item as any).name_effect}
                    fallbackColor={mine ? 'rgba(255,255,255,0.85)' : palette.muted}
                    fontSize={11}
                    fontWeight="700"
                  />
                  {!isDel && item.is_edited ? (
                    <Text style={{ color: mine ? 'rgba(255,255,255,0.75)' : palette.muted, fontSize: 11 }}>· (edited)</Text>
                  ) : null}
                </View>
                {!isDel && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Pressable onPress={() => { setEditingMsg(null); setReplyTo(item); }}>
                      <Reply size={14} color={mine ? '#FFF' : palette.muted} />
                    </Pressable>
                    {mine && item.body.trim().length > 0 && (
                      <Pressable onPress={() => { setReplyTo(null); setEditingMsg(item); setBody(item.body); }}>
                        <Pencil size={13} color="#FFF" />
                      </Pressable>
                    )}
                    {mine && (
                      <Pressable onPress={() => deleteMsg(item)}>
                        <Trash2 size={13} color="#FFF" />
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            </View>
          );
        }}
      />

      {/* Reply / Edit Context Bar */}
      {(replyTo || editingMsg) && (
        <View style={[styles.ctxBar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.violet, fontWeight: '700', fontSize: 12 }}>
              {editingMsg ? 'Mengedit pesan' : `Membalas ${replyTo?.display_name}`}
            </Text>
            <Text style={{ color: palette.muted, fontSize: 12 }} numberOfLines={1}>
              {editingMsg ? editingMsg.body : (replyTo?.body || `[${replyTo?.attachment_type}]`)}
            </Text>
          </View>
          <Pressable onPress={() => { setReplyTo(null); setEditingMsg(null); setBody(''); }}>
            <X size={18} color={palette.muted} />
          </Pressable>
        </View>
      )}

      {/* Voice Note Recording Bar OR Standard Input Bar */}
      {recording ? (
        <View style={[styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.danger }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.danger }} />
            <Text style={{ color: palette.danger, fontWeight: '800' }}>Merekam Voice Note... {formatTimer(recSeconds)}</Text>
          </View>
          <Pressable onPress={() => stopVoiceRecord(false)} style={[styles.iconBtn, { backgroundColor: palette.elevated }]}>
            <X size={18} color={palette.muted} />
          </Pressable>
          <Pressable onPress={() => stopVoiceRecord(true)} style={[styles.iconBtn, { backgroundColor: palette.violet }]}>
            <Square size={15} color="#FFF" fill="#FFF" />
          </Pressable>
        </View>
      ) : (
        <View style={[styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
          <Pressable onPress={sendMedia} style={[styles.iconBtn, { backgroundColor: palette.elevated }]}>
            <ImageIcon size={17} color={palette.text} />
          </Pressable>
          <Pressable onPress={sendFile} style={[styles.iconBtn, { backgroundColor: palette.elevated }]}>
            <Paperclip size={17} color={palette.text} />
          </Pressable>
          <TextInput
            value={body}
            onChangeText={onTextChange}
            multiline
            blurOnSubmit={false}
            placeholder={editingMsg ? 'Edit pesan...' : 'Tulis pesan...'}
            placeholderTextColor={palette.muted}
            style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, maxHeight: 110, textAlignVertical: 'top' }]}
          />
          {body.trim().length > 0 || editingMsg ? (
            <Pressable onPress={sendTextOrEdit} style={[styles.iconBtn, { backgroundColor: palette.violet }]}>
              <Send size={17} color="#FFF" />
            </Pressable>
          ) : (
            <Pressable onPress={startVoiceRecord} style={[styles.iconBtn, { backgroundColor: palette.violet }]}>
              <Mic size={17} color="#FFF" />
            </Pressable>
          )}
        </View>
      )}

      {/* Full-Screen Chat Image Viewer */}
      <Modal visible={Boolean(viewerImg)} animationType="fade" transparent>
        <View style={styles.lightbox}>
          <Pressable onPress={() => setViewerImg(null)} style={styles.lightboxClose}>
            <X size={24} color="#FFF" />
          </Pressable>
          {viewerImg ? (
            <Image source={{ uri: viewerImg }} style={{ width: '96%', height: '82%' }} resizeMode="contain" />
          ) : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '82%', padding: 12, borderRadius: 16, marginBottom: 10 },
  replyQuote: { padding: 7, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.2)', borderLeftWidth: 3, borderLeftColor: '#48D9C1', marginBottom: 6 },
  voicePlayer: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.24)', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, marginBottom: 6 },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.24)', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, marginBottom: 6 },
  ctxBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 1, borderLeftWidth: 3, borderLeftColor: '#8067EB' },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 8, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, fontSize: 15, maxHeight: 110 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});
