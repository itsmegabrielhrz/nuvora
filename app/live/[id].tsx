import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as WebBrowser from 'expo-web-browser';
import {
  ExternalLink,
  Gamepad2,
  Heart,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function LiveRoomScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const streamId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user, theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const [stream, setStream] = useState<any>(null);
  const [chat, setChat] = useState<any[]>([]);
  const [chatText, setChatText] = useState('');
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [torch, setTorch] = useState(false);
  const [useCamView, setUseCamView] = useState(true);
  const [embedInput, setEmbedInput] = useState('');
  const [giftBanner, setGiftBanner] = useState<string | null>(null);
  const [snapTick, setSnapTick] = useState(0);
  const [loading, setLoading] = useState(true);

  const isHost = Boolean(user && stream && stream.host_id === user.id);

  const loadInitial = useCallback(async () => {
    if (!streamId) return;
    try {
      const res = await apiRequest<{ stream: any; chat: any[] }>(`/live/${streamId}`);
      setStream(res.stream);
      setChat(res.chat || []);
      setFacing(res.stream?.camera_facing === 'back' ? 'back' : 'front');
      setEmbedInput(res.stream?.embed_url || '');
      if (res.stream?.category === 'gaming' && res.stream?.stream_mode !== 'camera') {
        setUseCamView(false);
      }
    } catch (err: any) {
      Alert.alert('Live Error', err?.message || 'Stream unavailable.');
      router.back();
    } finally {
      setLoading(false);
    }
  }, [streamId, router]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  // Request camera permission automatically for hosts using camera mode
  useEffect(() => {
    if (isHost && useCamView && permission && !permission.granted) {
      requestPermission().catch(() => {});
    }
  }, [isHost, useCamView, permission, requestPermission]);

  // Poll Live Chat & Stats every 3s
  useEffect(() => {
    if (!streamId) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiRequest<{ stream: any; chat: any[] }>(`/live/${streamId}/chat`);
        if (res.stream) {
          setStream((prev: any) => ({ ...(prev || {}), ...res.stream }));
          setSnapTick((n) => n + 1);
        }
        if (Array.isArray(res.chat)) {
          setChat((prev) => {
            const lastGift = res.chat.filter((c) => c.msg_type === 'gift').slice(-1)[0];
            if (lastGift && !prev.some((p) => p.id === lastGift.id)) {
              setGiftBanner(`${lastGift.display_name} ${lastGift.message}`);
              setTimeout(() => setGiftBanner(null), 4000);
            }
            return res.chat;
          });
        }
      } catch {}
    }, 3000);
    return () => clearInterval(timer);
  }, [streamId]);

  // Periodic camera snapshot broadcast so Web & Mobile viewers see live video frames
  useEffect(() => {
    if (!isHost || !useCamView || !streamId || stream?.status !== 'live') return;
    const snapTimer = setInterval(async () => {
      if (!cameraRef.current) return;
      try {
        const pic = await cameraRef.current.takePictureAsync({ quality: 0.45, skipProcessing: true });
        if (pic?.uri) {
          const fd = new FormData();
          fd.append('snapshot', { uri: pic.uri, name: 'live.jpg', type: 'image/jpeg' } as any);
          await apiRequest(`/live/${streamId}/snapshot`, { method: 'POST', body: fd, isMultipart: true });
        }
      } catch {
        // Ignore transient camera capture busy state
      }
    }, 5000);
    return () => clearInterval(snapTimer);
  }, [isHost, useCamView, streamId, stream?.status]);

  const flipCamera = async () => {
    const next = facing === 'front' ? 'back' : 'front';
    setFacing(next);
    if (next === 'front') setTorch(false);
    if (streamId) {
      apiRequest(`/live/${streamId}/update`, { method: 'POST', body: { camera_facing: next } }).catch(() => {});
    }
  };

  const saveGameEmbed = async () => {
    if (!streamId) return;
    try {
      const res = await apiRequest<{ stream: any }>(`/live/${streamId}/update`, {
        method: 'POST',
        body: { embed_url: embedInput.trim() },
      });
      setStream(res.stream);
      Alert.alert('Game Connected', 'Link stream game berhasil terhubung ke ruang Live!');
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const endLive = () => {
    if (!streamId) return;
    Alert.alert('Akhiri Live', 'Akhiri siaran langsung sekarang?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Akhiri',
        style: 'destructive',
        onPress: async () => {
          await apiRequest(`/live/${streamId}/end`, { method: 'POST' }).catch(() => {});
          router.replace('/live');
        },
      },
    ]);
  };

  const sendChatMsg = async (msgType: 'chat' | 'gift' = 'chat', customBody?: string) => {
    if (!streamId) return;
    const msg = (customBody ?? chatText).trim();
    if (!msg) return;
    if (msgType === 'chat') setChatText('');
    try {
      const res = await apiRequest<{ message: any }>(`/live/${streamId}/chat`, {
        method: 'POST',
        body: { message: msg, msg_type: msgType },
      });
      if (res.message) setChat((prev) => [...prev, res.message]);
    } catch (err: any) {
      Alert.alert('Chat Error', err?.message);
    }
  };

  const sendLike = async () => {
    if (!streamId) return;
    try {
      const res = await apiRequest<{ likes_count: number }>(`/live/${streamId}/like`, { method: 'POST', body: { burst: 1 } });
      setStream((s: any) => (s ? { ...s, likes_count: res.likes_count } : s));
    } catch {}
  };

  if (loading || !stream) {
    return (
      <View style={{ flex: 1, backgroundColor: '#05070E', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={palette.violet} />
      </View>
    );
  }

  const snapUrl = resolveMediaUrl(stream.snapshot_url);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#05070E' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Live Video / Camera / Game Stage */}
      <View style={styles.stage}>
        {isHost && useCamView ? (
          permission?.granted ? (
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} enableTorch={torch && facing === 'back'} />
          ) : (
            <View style={styles.center}>
              <Text style={{ color: '#FFF', marginBottom: 12 }}>Izin kamera diperlukan untuk Live</Text>
              <Pressable onPress={() => requestPermission()} style={[styles.pillBtn, { backgroundColor: palette.violet }]}>
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Izinkan Kamera</Text>
              </Pressable>
            </View>
          )
        ) : snapUrl ? (
          <Image source={{ uri: `${snapUrl}?t=${snapTick}` }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={styles.center}>
            {stream.category === 'gaming' ? <Gamepad2 size={56} color={palette.mint} /> : <Radio size={56} color={palette.violet} />}
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16, marginTop: 10 }}>{stream.game_title || stream.title}</Text>
            {stream.embed_url ? (
              <Pressable
                onPress={() => WebBrowser.openBrowserAsync(stream.embed_url)}
                style={[styles.pillBtn, { backgroundColor: palette.violet, marginTop: 14, flexDirection: 'row', gap: 6 }]}
              >
                <ExternalLink size={16} color="#FFF" />
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Buka Player Game Live</Text>
              </Pressable>
            ) : (
              <Text style={{ color: '#A7AABC', fontSize: 12, marginTop: 6, textAlign: 'center', paddingHorizontal: 28 }}>
                {isHost ? 'Hubungkan link YouTube/Twitch/PRISM Live di bawah atau aktifkan Facecam!' : 'Menunggu frame siaran dari host...'}
              </Text>
            )}
          </View>
        )}

        {/* Top HUD Bar */}
        <View style={styles.hudTop}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 }}>
            <View style={styles.liveBadge}>
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>{stream.status === 'live' ? 'LIVE' : 'ENDED'}</Text>
            </View>
            <View style={styles.darkBadge}>
              <Users size={12} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 11 }}>{stream.viewer_count}</Text>
            </View>
            {stream.game_title ? (
              <View style={[styles.darkBadge, { borderColor: '#48D9C1', borderWidth: 1 }]}>
                <Text style={{ color: '#48D9C1', fontWeight: '800', fontSize: 11 }}>{stream.game_title}</Text>
              </View>
            ) : null}
            {stream.category === 'gaming' && (
              <View style={[styles.darkBadge, { backgroundColor: 'rgba(128,103,235,0.85)' }]}>
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>1080p60</Text>
              </View>
            )}
          </View>

          <Pressable onPress={isHost ? endLive : () => router.back()} style={styles.closeBtn}>
            <X size={20} color="#FFF" />
          </Pressable>
        </View>

        {/* Animated Spark Gift Banner */}
        {giftBanner && (
          <View style={styles.giftBanner}>
            <Sparkles size={15} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>{giftBanner}</Text>
          </View>
        )}

        {/* Host Floating Controls: Flip Front/Back Camera, Flash, Toggle Facecam */}
        {isHost && (
          <View style={styles.hostControls}>
            {useCamView && (
              <>
                <Pressable onPress={flipCamera} style={styles.ctrlPill}>
                  <RefreshCw size={16} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                    {facing === 'front' ? 'Depan -> Belakang' : 'Belakang -> Depan'}
                  </Text>
                </Pressable>
                {facing === 'back' && (
                  <Pressable onPress={() => setTorch((t) => !t)} style={[styles.ctrlPill, torch && { backgroundColor: '#F59E0B' }]}>
                    <Zap size={15} color="#FFF" />
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>{torch ? 'Flash On' : 'Flash'}</Text>
                  </Pressable>
                )}
              </>
            )}
            {stream.category === 'gaming' && (
              <Pressable onPress={() => setUseCamView((v) => !v)} style={styles.ctrlPill}>
                <Gamepad2 size={15} color="#48D9C1" />
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>{useCamView ? 'Mode Game' : 'Facecam'}</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Host Game Bridge Panel (for Game Streaming setup on Mobile) */}
      {isHost && stream.category === 'gaming' && (
        <View style={[styles.bridgePanel, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 12 }}>Game Bridge (OBS / PRISM / YouTube / Twitch)</Text>
            {stream.stream_key && (
              <Pressable onPress={() => Share.share({ message: `NUVORA Stream Key: ${stream.stream_key}` })}>
                <Text style={{ color: palette.mint, fontWeight: '700', fontSize: 12 }}>Share Key</Text>
              </Pressable>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TextInput
              value={embedInput}
              onChangeText={setEmbedInput}
              placeholder="Tempel URL YouTube Live / Twitch / HLS..."
              placeholderTextColor={palette.muted}
              style={{ flex: 1, backgroundColor: palette.elevated, color: palette.text, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12 }}
            />
            <Pressable onPress={saveGameEmbed} style={{ backgroundColor: palette.violet, borderRadius: 10, paddingHorizontal: 12, justifyContent: 'center' }}>
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Hubungkan</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Live Chat + Like + Spark Gift */}
      <View style={[styles.chatSection, { backgroundColor: palette.bg }]}>
        <FlatList
          data={chat}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 12 }}
          renderItem={({ item }) => (
            <View
              style={[
                styles.chatRow,
                { backgroundColor: item.msg_type === 'gift' ? palette.violetSoft : palette.surface },
              ]}
            >
              <Text style={{ color: item.msg_type === 'gift' ? palette.mint : palette.violet, fontWeight: '800', fontSize: 13 }}>
                {item.display_name}:{' '}
                <Text style={{ color: palette.text, fontWeight: '400' }}>{item.message}</Text>
              </Text>
            </View>
          )}
        />

        <View style={[styles.chatBar, { backgroundColor: palette.surface, borderTopColor: palette.border, alignItems: 'flex-end' }]}>
          <TextInput
            value={chatText}
            onChangeText={setChatText}
            multiline
            blurOnSubmit={false}
            placeholder="Kirim komentar live..."
            placeholderTextColor={palette.muted}
            style={[styles.chatInput, { backgroundColor: palette.elevated, color: palette.text, borderRadius: 18, maxHeight: 96, textAlignVertical: 'top' }]}
          />
          <Pressable onPress={() => sendChatMsg('chat')} style={[styles.circleBtn, { backgroundColor: palette.violet }]}>
            <Send size={16} color="#FFF" />
          </Pressable>
          <Pressable
            onPress={() => sendChatMsg('gift', 'Mengirim NUVORA Spark Gift! (+10 XP)')}
            style={[styles.circleBtn, { backgroundColor: palette.mint }]}
          >
            <Sparkles size={16} color="#11131B" />
          </Pressable>
          <Pressable onPress={sendLike} style={[styles.circleBtn, { backgroundColor: '#EF4444' }]}>
            <Heart size={16} color="#FFF" fill="#FFF" />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  stage: { height: '54%', backgroundColor: '#05070E', position: 'relative', overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hudTop: { position: 'absolute', top: 44, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  liveBadge: { backgroundColor: '#EF4444', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  darkBadge: { backgroundColor: 'rgba(17,19,27,0.78)', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(17,19,27,0.78)', alignItems: 'center', justifyContent: 'center' },
  giftBanner: { position: 'absolute', top: 90, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#8067EB', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99 },
  hostControls: { position: 'absolute', bottom: 12, left: 12, right: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ctrlPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(17,19,27,0.82)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99 },
  pillBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 99, alignItems: 'center' },
  bridgePanel: { padding: 10, borderTopWidth: 1, borderBottomWidth: 1 },
  chatSection: { flex: 1 },
  chatRow: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, marginBottom: 6 },
  chatBar: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, borderTopWidth: 1 },
  chatInput: { flex: 1, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 9, fontSize: 14 },
  circleBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
