import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Archive,
  Bell,
  BellOff,
  FileText,
  Image as ImageIcon,
  Info,
  Mic,
  Music2,
  Paperclip,
  Pause,
  Pencil,
  Phone,
  Pin,
  Play,
  Reply,
  Send,
  Smile,
  Square,
  Trash2,
  Video as VideoIcon,
  X,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { GroupMusicBar, GroupMusicState } from '@/components/GroupMusicBar';
import { StyledName } from '@/components/StyledName';
import { notifyScrollActive, notifyScrollIdle } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { ChatMessage } from '@/types/models';

export default function ChatDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user, theme, refreshMe, setPickerActive, setMusicSession } = useAppStore();
  const globalMusicState = useAppStore((s) => (id && s.musicConvId === id ? s.musicState : null));
  const palette = useNuvoraTheme(theme);
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [viewerImg, setViewerImg] = useState<string | null>(null);
  const [chatTheme, setChatTheme] = useState<{ preset?: string; bubble_mine?: string; bubble_other?: string }>({});
  const [reactTargetId, setReactTargetId] = useState<string | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [stickerPacks, setStickerPacks] = useState<any[]>([]);
  const [infoOpen, setInfoOpen] = useState(false);
  const [details, setDetails] = useState<any | null>(null);
  const [nickDraft, setNickDraft] = useState('');
  const [musicState, setMusicState] = useState<GroupMusicState | null>(null);
  const [musicNotice, setMusicNotice] = useState<string | null>(null);
  const [botActionBusy, setBotActionBusy] = useState(false);

  const syncMusicState = useCallback(
    (next: GroupMusicState | null) => {
      setMusicState(next);
      if (id) setMusicSession(id, next);
    },
    [id, setMusicSession]
  );

  // Mirror updates pushed by the root GlobalGroupMusicHost (e.g. track ended/skipped while away)
  useEffect(() => {
    if (globalMusicState) {
      setMusicState(globalMusicState);
    }
  }, [globalMusicState]);

  // Voice Note Recording & Playback
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recSeconds, setRecSeconds] = useState(0);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const lastTypingSent = useRef(0);

  const loadMessages = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiRequest<{
        messages: ChatMessage[];
        typing?: Array<{ display_name: string }>;
        chat_theme?: any;
        music_state?: GroupMusicState | null;
      }>(`/messages/${id}`, { fresh: true });
      const serverMsgs = res.messages || [];
      setMessages((prev) => {
        const pending = prev.filter((m) => (m.id.startsWith('tmp_tx_') || m.id.startsWith('st_')) && !serverMsgs.some((sm) => sm.id === m.id));
        return pending.length > 0 ? [...serverMsgs, ...pending] : serverMsgs;
      });
      setTypingNames((res.typing || []).map((t) => t.display_name));
      if (res.chat_theme) setChatTheme(res.chat_theme);
      if (res.music_state) syncMusicState(res.music_state);
    } catch {
      // Quietly ignore transient poll errors
    }
  }, [id, syncMusicState]);

  useEffect(() => {
    loadMessages().then(() => refreshMe().catch(() => {}));
    // Preload sticker packs once in background so Sticker Studio opens instantly
    apiRequest<{ packs: any[] }>('/messages/stickers')
      .then((res) => { if (res.packs) setStickerPacks(res.packs); })
      .catch(() => {});
    const timer = setInterval(loadMessages, 3000);
    return () => {
      clearInterval(timer);
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      if (soundRef.current) soundRef.current.unloadAsync().catch(() => {});
    };
  }, [loadMessages, refreshMe]);

  // Inverted order so FlatList opens IMMEDIATELY at the newest message at the bottom (no scroll-down delay)
  const reversedMessages = useMemo(() => [...messages].reverse(), [messages]);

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
    const tempId = `tmp_tx_${Date.now()}`;
    const optimistic: ChatMessage = {
      id: tempId,
      conversation_id: id,
      sender_id: user?.id || '',
      body: msgText,
      attachment_url: null,
      attachment_type: 'none',
      created_at: new Date().toISOString(),
      display_name: user?.display_name || 'Anda',
      username: user?.username || 'you',
      avatar_url: user?.avatar_url || null,
    } as any;
    setMessages((prev) => [...prev, optimistic]);
    try {
      const res = await apiRequest<{
        message: ChatMessage;
        bot_message?: ChatMessage | null;
        local_notice?: string | null;
        music_state?: GroupMusicState | null;
      }>(`/messages/${id}`, {
        method: 'POST',
        body: { body: msgText, reply_to_id: repId, client_temp_id: tempId },
      });
      setMessages((prev) => {
        const next = prev.map((m) => (m.id === tempId ? res.message : m));
        if (res.bot_message && !next.some((m) => m.id === res.bot_message!.id)) {
          next.push(res.bot_message);
        }
        return next;
      });
      if (res.music_state) syncMusicState(res.music_state);
      if (res.local_notice) {
        setMusicNotice(res.local_notice);
        setTimeout(() => setMusicNotice((cur) => (cur === res.local_notice ? null : cur)), 5500);
      }
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setBody(msgText);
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

  const openChatInfo = async () => {
    if (!id) return;
    setInfoOpen(true);
    try {
      const res = await apiRequest<{ details: any }>(`/messages/${id}/details`);
      setDetails(res.details);
      const other = (res.details?.members || []).find((mb: any) => mb.user_id !== user?.id);
      setNickDraft(other?.nickname || '');
    } catch {}
  };

  const toggleStickerPicker = async () => {
    const next = !stickerOpen;
    setStickerOpen(next);
    if (next && stickerPacks.length === 0) {
      try {
        const res = await apiRequest<{ packs: any[] }>('/messages/stickers');
        setStickerPacks(res.packs || []);
      } catch {}
    }
  };

  const sendSticker = async (stickerId: string, previewAssetUrl?: string) => {
    if (!id) return;
    setStickerOpen(false);
    const tempId = `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const optimistic: ChatMessage = {
      id: tempId,
      conversation_id: id,
      sender_id: user?.id || '',
      body: '',
      attachment_type: 'sticker',
      attachment_url: previewAssetUrl || null,
      created_at: new Date().toISOString(),
      display_name: user?.display_name || 'Anda',
      username: user?.username || 'you',
      avatar_url: user?.avatar_url || null,
    } as any;
    // Instant Optimistic Sticker (0ms perceived delay)
    setMessages((prev) => [...prev, optimistic]);
    try {
      const res = await apiRequest<{ message: ChatMessage }>(`/messages/${id}`, {
        method: 'POST',
        body: { sticker_id: stickerId, client_temp_id: tempId },
      });
      setMessages((prev) => prev.map((m) => (m.id === tempId ? res.message : m)));
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      Alert.alert('Gagal', err?.message);
    }
  };

  const reactToMsg = async (msgId: string, emoji: string) => {
    if (!id) return;
    setReactTargetId(null);
    try {
      const res = await apiRequest<{ reactions: any[] }>(`/messages/${id}/react/${msgId}`, {
        method: 'POST',
        body: { emoji },
      });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, reactions: res.reactions } : m)));
    } catch {}
  };

  const togglePinMsg = async (msgId: string) => {
    if (!id) return;
    try {
      const res = await apiRequest<{ is_pinned: boolean }>(`/messages/${id}/pin/${msgId}`, { method: 'POST' });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, is_pinned: res.is_pinned } : m)));
    } catch (err: any) {
      Alert.alert('Info', err?.message);
    }
  };

  const toggleConvFlag = async (flag: 'pin' | 'mute' | 'archive') => {
    if (!id) return;
    try {
      await apiRequest(`/messages/${id}/flag`, { method: 'POST', body: { flag } });
      openChatInfo();
    } catch {}
  };

  const savePeerNickname = async () => {
    if (!id || !details) return;
    const other = (details.members || []).find((mb: any) => mb.user_id !== user?.id) || details.members?.[0];
    if (!other) return;
    try {
      await apiRequest(`/messages/${id}/nickname`, {
        method: 'POST',
        body: { target_user_id: other.user_id, nickname: nickDraft },
      });
      openChatInfo();
    } catch {}
  };

  const applyChatThemePreset = async (preset: string, reset = false) => {
    if (!id) return;
    try {
      const res = await apiRequest<{ theme: any }>(`/messages/${id}/theme`, {
        method: 'POST',
        body: reset ? { reset: 1 } : { preset },
      });
      if (res.theme) setChatTheme(res.theme);
    } catch {}
  };

  const sendQuickMusicCommand = async (cmdText: string) => {
    if (!id) return;
    try {
      const res = await apiRequest<{
        message: ChatMessage;
        bot_message?: ChatMessage | null;
        local_notice?: string | null;
        music_state?: GroupMusicState | null;
      }>(`/messages/${id}`, {
        method: 'POST',
        body: { body: cmdText },
      });
      setMessages((prev) => {
        const next = [...prev];
        if (res.message && !next.some((m) => m.id === res.message.id)) next.push(res.message);
        if (res.bot_message && !next.some((m) => m.id === res.bot_message!.id)) next.push(res.bot_message);
        return next;
      });
      if (res.music_state) syncMusicState(res.music_state);
      if (res.local_notice) {
        setMusicNotice(res.local_notice);
        setTimeout(() => setMusicNotice((cur) => (cur === res.local_notice ? null : cur)), 5500);
      }
    } catch (err: any) {
      Alert.alert('Musik Grup', err?.message || 'Gagal menjalankan perintah musik.');
    }
  };

  const toggleGroupMusicBot = async (action: 'add' | 'remove') => {
    if (!id || botActionBusy) return;
    setBotActionBusy(true);
    try {
      const res = await apiRequest<{ music_state?: GroupMusicState }>(`/messages/${id}/music/bot`, {
        method: 'POST',
        body: { action },
      });
      if (res.music_state) syncMusicState(res.music_state);
      openChatInfo();
      loadMessages();
    } catch (err: any) {
      Alert.alert('NUVORA Music Bot', err?.message || 'Gagal memperbarui bot di grup.');
    } finally {
      setBotActionBusy(false);
    }
  };

  const startMessengerCall = async (callType: 'audio' | 'video') => {
    if (!id) return;
    try {
      const res = await apiRequest<{ call?: { id: string } }>('/calls/start', {
        method: 'POST',
        body: { conversation_id: id, call_type: callType },
      });
      if (res.call?.id) {
        router.push(`/call/${res.call.id}` as any);
      }
    } catch (err: any) {
      Alert.alert('Panggilan', err?.message || 'Tidak dapat memulai panggilan pada percakapan ini.');
    }
  };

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
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 74}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: typingNames.length > 0 ? palette.mint : palette.success }} />
          <Text style={{ color: typingNames.length > 0 ? palette.mint : palette.muted, fontSize: 12, fontWeight: '600', flex: 1 }} numberOfLines={1}>
            {typingNames.length > 0 ? `${typingNames.join(', ')} sedang mengetik...` : 'NUVORA Messenger'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Pressable
            onPress={() => startMessengerCall('audio')}
            android_ripple={{ color: palette.mintSoft }}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Panggilan suara"
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.mintSoft,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Phone size={15} color={palette.mint} />
          </Pressable>
          <Pressable
            onPress={() => startMessengerCall('video')}
            android_ripple={{ color: palette.violetSoft }}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Panggilan video"
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.violetSoft,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <VideoIcon size={15} color={palette.violet} />
          </Pressable>
          <Pressable
            onPress={openChatInfo}
            android_ripple={{ color: palette.violetSoft }}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Tema dan info percakapan"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 12,
              minHeight: 36,
              borderRadius: 99,
              backgroundColor: palette.violetSoft,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Info size={14} color={palette.violet} />
            <Text style={{ color: palette.violet, fontSize: 12, fontWeight: '700' }}>Tema &amp; Info</Text>
          </Pressable>
          <Pressable
            onPress={deleteWholeChat}
            android_ripple={{ color: palette.dangerSoft }}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Hapus percakapan"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 12,
              minHeight: 36,
              borderRadius: 99,
              backgroundColor: palette.dangerSoft,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Trash2 size={14} color={palette.danger} />
            <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '700' }}>Hapus</Text>
          </Pressable>
        </View>
      </View>

      {musicState?.bot_in_group && id ? (
        <GroupMusicBar
          conversationId={id}
          currentUserId={user?.id}
          state={musicState}
          theme={theme}
          onStateChange={syncMusicState}
          onSendCommand={sendQuickMusicCommand}
        />
      ) : null}

      {musicNotice ? (
        <Pressable
          onPress={() => setMusicNotice(null)}
          style={{ paddingHorizontal: 14, paddingVertical: 8, backgroundColor: palette.violetSoft, borderBottomWidth: 1, borderBottomColor: palette.border }}
        >
          <Text style={{ color: palette.violet, fontSize: 12, fontWeight: '700' }}>{musicNotice}</Text>
        </Pressable>
      ) : null}

      <FlatList<ChatMessage>
        ref={listRef}
        data={reversedMessages}
        inverted
        keyExtractor={(m: ChatMessage) => m.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        updateCellsBatchingPeriod={50}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        onScrollBeginDrag={notifyScrollActive}
        onMomentumScrollBegin={notifyScrollActive}
        onScrollEndDrag={() => notifyScrollIdle(200)}
        onMomentumScrollEnd={() => notifyScrollIdle(180)}
        renderItem={({ item }: { item: ChatMessage }) => {
          const mine = item.sender_id === user?.id;
          const isBot = Boolean((item as any).is_bot) || String(item.username || '').toLowerCase() === 'nuvora_music';
          const isDel = Boolean(item.is_deleted);
          const isSt = !isDel && item.attachment_type === 'sticker';
          const attUrl = item.attachment_url && !item.attachment_url.startsWith('emoji:')
            ? resolveMediaUrl(item.attachment_url)
            : item.attachment_url;
          const myBg = chatTheme.bubble_mine || palette.violet;
          const otherBg = chatTheme.bubble_other || palette.surface;
          return (
            <View
              style={[
                styles.bubble,
                isSt
                  ? { alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: 'transparent', padding: 4 }
                  : mine
                    ? { alignSelf: 'flex-end', backgroundColor: myBg, borderBottomRightRadius: 6 }
                    : isBot
                      ? { alignSelf: 'flex-start', backgroundColor: palette.elevated, borderColor: palette.violet, borderWidth: 1, borderBottomLeftRadius: 6 }
                      : { alignSelf: 'flex-start', backgroundColor: otherBg, borderColor: palette.border, borderWidth: 1, borderBottomLeftRadius: 6 },
                isDel && { opacity: 0.65 },
              ]}
            >
              {!isDel && item.is_forwarded && (
                <Text style={{ color: mine ? 'rgba(255,255,255,0.8)' : palette.muted, fontSize: 10, marginBottom: 4 }}>↪ Diteruskan</Text>
              )}

              {/* Sticker Rendering */}
              {isSt && attUrl && (
                attUrl.startsWith('emoji:') ? (
                  <Text style={{ fontSize: 52 }}>{attUrl.slice(6)}</Text>
                ) : (
                  <Image source={{ uri: attUrl }} style={{ width: 110, height: 110 }} resizeMode="contain" />
                )
              )}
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
                    name={item.sender_nickname || item.display_name}
                    nameColor={item.name_color}
                    nameGradient={item.name_gradient}
                    nameFont={item.name_font}
                    nameEffect={(item as any).name_effect}
                    fallbackColor={mine && !isSt ? 'rgba(255,255,255,0.85)' : palette.muted}
                    fontSize={11}
                    fontWeight="700"
                  />
                  {isBot ? (
                    <View style={{ backgroundColor: palette.violetSoft, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 99 }}>
                      <Text style={{ color: palette.violet, fontSize: 9, fontWeight: '800' }}>BOT</Text>
                    </View>
                  ) : null}
                  {!isDel && item.is_pinned ? <Pin size={12} color={palette.mint} /> : null}
                  {!isDel && item.is_edited ? (
                    <Text style={{ color: mine && !isSt ? 'rgba(255,255,255,0.75)' : palette.muted, fontSize: 11 }}>· (edited)</Text>
                  ) : null}
                  {mine && !isDel ? (
                    <Text style={{ color: item.is_read ? palette.mint : 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '800' }}>
                      {item.is_read ? '✓✓' : '✓'}
                    </Text>
                  ) : null}
                </View>
                {!isDel && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                    <Pressable onPress={() => setReactTargetId(reactTargetId === item.id ? null : item.id)}>
                      <Smile size={14} color={mine && !isSt ? '#FFF' : palette.muted} />
                    </Pressable>
                    <Pressable onPress={() => { setEditingMsg(null); setReplyTo(item); }}>
                      <Reply size={14} color={mine && !isSt ? '#FFF' : palette.muted} />
                    </Pressable>
                    <Pressable onPress={() => togglePinMsg(item.id)}>
                      <Pin size={13} color={item.is_pinned ? palette.mint : (mine && !isSt ? '#FFF' : palette.muted)} />
                    </Pressable>
                    {mine && item.body.trim().length > 0 && (
                      <Pressable onPress={() => { setReplyTo(null); setEditingMsg(item); setBody(item.body); }}>
                        <Pencil size={13} color={mine && !isSt ? '#FFF' : palette.muted} />
                      </Pressable>
                    )}
                    {mine && (
                      <Pressable onPress={() => deleteMsg(item)}>
                        <Trash2 size={13} color={mine && !isSt ? '#FFF' : palette.danger} />
                      </Pressable>
                    )}
                  </View>
                )}
              </View>

              {/* Reactions Pills */}
              {!isDel && item.reactions && item.reactions.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                  {item.reactions.map((rx: { emoji: string; count: number; mine: boolean }) => (
                    <Pressable
                      key={rx.emoji}
                      onPress={() => reactToMsg(item.id, rx.emoji)}
                      hitSlop={4}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 99,
                        backgroundColor: rx.mine ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)',
                      }}
                    >
                      <Text style={{ fontSize: 12 }}>{rx.emoji}</Text>
                      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>{rx.count}</Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {/* Quick Reaction Picker Bar */}
              {reactTargetId === item.id && (
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, backgroundColor: palette.surface, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 99 }}>
                  {['👍', '❤️', '😂', '😮', '😢', '🔥'].map((em) => (
                    <Pressable key={em} onPress={() => reactToMsg(item.id, em)}>
                      <Text style={{ fontSize: 18 }}>{em}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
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

      {/* Sticker Studio Quick Drawer */}
      {stickerOpen && (
        <View style={{ maxHeight: 200, backgroundColor: palette.surface, borderTopWidth: 1, borderTopColor: palette.border, padding: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 12 }}>NUVORA Sticker Studio</Text>
            <Pressable onPress={() => setStickerOpen(false)}>
              <X size={16} color={palette.muted} />
            </Pressable>
          </View>
          <FlatList
            horizontal
            data={stickerPacks.flatMap((p: any) => p.stickers || [])}
            keyExtractor={(s: any) => String(s.id)}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item: st }: { item: any }) => (
              <Pressable
                onPress={() => sendSticker(st.id, String(st.asset_url || ''))}
                style={{ width: 68, height: 68, marginRight: 8, borderRadius: 12, backgroundColor: palette.elevated, alignItems: 'center', justifyContent: 'center' }}
              >
                {String(st.asset_url).startsWith('emoji:') ? (
                  <Text style={{ fontSize: 32 }}>{String(st.asset_url).slice(6)}</Text>
                ) : (
                  <Image source={{ uri: st.asset_url }} style={{ width: 54, height: 54 }} resizeMode="contain" />
                )}
              </Pressable>
            )}
          />
        </View>
      )}

      {/* Voice Note Recording Bar OR Standard Input Bar */}
      {recording ? (
        <View style={[styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.danger, paddingBottom: Math.max(10, insets.bottom) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minHeight: 42 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.danger }} />
            <Text style={{ color: palette.danger, fontWeight: '800' }}>Merekam Voice Note... {formatTimer(recSeconds)}</Text>
          </View>
          <Pressable
            onPress={() => stopVoiceRecord(false)}
            android_ripple={{ color: palette.border, borderless: true }}
            accessibilityRole="button"
            accessibilityLabel="Batalkan rekaman"
            style={[styles.iconBtn, { backgroundColor: palette.elevated }]}
          >
            <X size={19} color={palette.muted} />
          </Pressable>
          <Pressable
            onPress={() => stopVoiceRecord(true)}
            android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: true }}
            accessibilityRole="button"
            accessibilityLabel="Kirim voice note"
            style={[styles.iconBtn, { backgroundColor: palette.violet }]}
          >
            <Square size={15} color="#FFF" fill="#FFF" />
          </Pressable>
        </View>
      ) : (
        <View style={[styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.border, paddingBottom: Math.max(10, insets.bottom) }]}>
          <Pressable
            onPress={toggleStickerPicker}
            android_ripple={{ color: palette.violetSoft, borderless: true }}
            accessibilityRole="button"
            accessibilityLabel="Stiker"
            style={[styles.iconBtn, { backgroundColor: stickerOpen ? palette.violetSoft : palette.elevated }]}
          >
            <Smile size={19} color={stickerOpen ? palette.violet : palette.text} />
          </Pressable>
          <Pressable
            onPress={sendMedia}
            android_ripple={{ color: palette.violetSoft, borderless: true }}
            accessibilityRole="button"
            accessibilityLabel="Kirim foto atau video"
            style={[styles.iconBtn, { backgroundColor: palette.elevated }]}
          >
            <ImageIcon size={19} color={palette.text} />
          </Pressable>
          <Pressable
            onPress={sendFile}
            android_ripple={{ color: palette.violetSoft, borderless: true }}
            accessibilityRole="button"
            accessibilityLabel="Lampirkan berkas"
            style={[styles.iconBtn, { backgroundColor: palette.elevated }]}
          >
            <Paperclip size={19} color={palette.text} />
          </Pressable>
          <TextInput
            value={body}
            onChangeText={onTextChange}
            multiline
            blurOnSubmit={false}
            placeholder={editingMsg ? 'Edit pesan...' : 'Tulis pesan...'}
            placeholderTextColor={palette.muted}
            style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border, maxHeight: 110, textAlignVertical: 'top' }]}
          />
          {body.trim().length > 0 || editingMsg ? (
            <Pressable
              onPress={sendTextOrEdit}
              android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: true }}
              accessibilityRole="button"
              accessibilityLabel="Kirim pesan"
              style={[styles.iconBtn, { backgroundColor: palette.violet }]}
            >
              <Send size={18} color="#FFF" />
            </Pressable>
          ) : (
            <Pressable
              onPress={startVoiceRecord}
              android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: true }}
              accessibilityRole="button"
              accessibilityLabel="Rekam voice note"
              style={[styles.iconBtn, { backgroundColor: palette.violet }]}
            >
              <Mic size={19} color="#FFF" />
            </Pressable>
          )}
        </View>
      )}

      {/* Chat Info, Custom Nickname & Chat Theme Modal */}
      <Modal visible={infoOpen} animationType="slide" transparent onRequestClose={() => setInfoOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' }} onPress={() => setInfoOpen(false)}>
          <Pressable style={{ backgroundColor: palette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 }} onPress={() => {}}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Info, Nickname &amp; Tema Chat</Text>
              <Pressable onPress={() => setInfoOpen(false)}>
                <X size={20} color={palette.muted} />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              <Pressable
                onPress={() => toggleConvFlag('pin')}
                android_ripple={{ color: palette.violetSoft }}
                style={{ flex: 1, minHeight: 44, paddingVertical: 10, borderRadius: 12, backgroundColor: palette.elevated, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <Pin size={15} color={details?.my_member?.is_pinned ? palette.violet : palette.text} />
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>
                  {details?.my_member?.is_pinned ? 'Lepas Pin' : 'Sematkan'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => toggleConvFlag('mute')}
                android_ripple={{ color: palette.violetSoft }}
                style={{ flex: 1, minHeight: 44, paddingVertical: 10, borderRadius: 12, backgroundColor: palette.elevated, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                {details?.my_member?.is_muted ? <Bell size={15} color={palette.text} /> : <BellOff size={15} color={palette.text} />}
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>
                  {details?.my_member?.is_muted ? 'Bunyikan' : 'Bisukan'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => toggleConvFlag('archive')}
                android_ripple={{ color: palette.violetSoft }}
                style={{ flex: 1, minHeight: 44, paddingVertical: 10, borderRadius: 12, backgroundColor: palette.elevated, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <Archive size={15} color={palette.text} />
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>
                  {details?.my_member?.is_archived ? 'Keluarkan' : 'Arsipkan'}
                </Text>
              </Pressable>
            </View>

            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>Custom Chat Nickname (Lokal)</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              <TextInput
                value={nickDraft}
                onChangeText={setNickDraft}
                placeholder="Nama panggilan khusus di chat ini..."
                placeholderTextColor={palette.muted}
                style={{ flex: 1, backgroundColor: palette.elevated, color: palette.text, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 }}
              />
              <Pressable onPress={savePeerNickname} style={{ backgroundColor: palette.violet, paddingHorizontal: 14, borderRadius: 12, justifyContent: 'center' }}>
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Simpan</Text>
              </Pressable>
            </View>

            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>Tema Gelembung Chat</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14 }}>
              {[
                ['default', 'Default'],
                ['midnight', 'Midnight'],
                ['mint_breeze', 'Mint'],
                ['kuromi_night', 'Kuromi'],
                ['winter_frost', 'Winter'],
                ['sunset_coral', 'Sunset'],
              ].map(([pk, pl]) => (
                <Pressable
                  key={pk}
                  onPress={() => applyChatThemePreset(pk)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 99,
                    backgroundColor: chatTheme.preset === pk ? palette.violetSoft : palette.elevated,
                    borderWidth: 1,
                    borderColor: chatTheme.preset === pk ? palette.violet : palette.border,
                  }}
                >
                  <Text style={{ color: chatTheme.preset === pk ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{pl}</Text>
                </Pressable>
              ))}
              <Pressable onPress={() => applyChatThemePreset('default', true)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: palette.dangerSoft }}>
                <Text style={{ color: palette.danger, fontWeight: '700', fontSize: 12 }}>Reset</Text>
              </Pressable>
            </View>

            {details?.conversation?.type === 'group' && (
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: palette.elevated, borderWidth: 1, borderColor: palette.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: palette.violetSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Music2 size={18} color={palette.violet} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontWeight: '800', fontSize: 13 }}>NUVORA Music Bot</Text>
                    <Text style={{ color: palette.muted, fontSize: 11 }}>
                      {details?.music_bot_in_group || musicState?.bot_in_group
                        ? 'Aktif di grup · Ketik !play <lagu> atau !help'
                        : 'Belum ditambahkan ke grup ini'}
                    </Text>
                  </View>
                </View>
                {['owner', 'admin', 'moderator'].includes(String(details?.my_member?.role || '')) ? (
                  <Pressable
                    disabled={botActionBusy}
                    onPress={() => toggleGroupMusicBot(details?.music_bot_in_group || musicState?.bot_in_group ? 'remove' : 'add')}
                    style={{
                      paddingVertical: 10,
                      borderRadius: 10,
                      alignItems: 'center',
                      backgroundColor: details?.music_bot_in_group || musicState?.bot_in_group ? palette.dangerSoft : palette.violet,
                      opacity: botActionBusy ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ color: details?.music_bot_in_group || musicState?.bot_in_group ? palette.danger : '#FFF', fontWeight: '800', fontSize: 12 }}>
                      {details?.music_bot_in_group || musicState?.bot_in_group ? 'Keluarkan NUVORA Music Bot' : '+ Tambah NUVORA Music Bot'}
                    </Text>
                  </Pressable>
                ) : (
                  <Text style={{ color: palette.muted, fontSize: 11 }}>
                    {details?.music_bot_in_group || musicState?.bot_in_group
                      ? 'Ketik !play, !mute me, !unmute me, atau !help di chat grup.'
                      : 'Hanya Admin/Moderator grup yang dapat menambahkan bot ini.'}
                  </Text>
                )}
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>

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
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, marginBottom: 10 },
  replyQuote: { padding: 8, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.22)', marginBottom: 6 },
  voicePlayer: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.24)', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, marginBottom: 6 },
  fileChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.24)', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, marginBottom: 6 },
  ctxBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1 },
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: 22, borderWidth: 1, paddingHorizontal: 15, paddingVertical: 10, fontSize: 15, minHeight: 44, maxHeight: 110 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  lightbox: { flex: 1, backgroundColor: 'rgba(4,6,12,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 48, right: 20, width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
});
