import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Globe, Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, getSiteOrigin } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';
import { CallSession } from '@/types/models';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function MessengerCallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const theme = useAppStore((s) => s.theme);
  const palette = useNuvoraTheme(theme);

  const [call, setCall] = useState<CallSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;

    const loadStatus = async () => {
      try {
        const res = await apiRequest<{ call: CallSession }>(`/calls/${id}`, { fresh: true });
        if (!alive) return;
        setCall(res.call);
        setLoading(false);
        if (['ended', 'declined', 'missed'].includes(res.call.status)) {
          if (pollRef.current) clearInterval(pollRef.current);
          setTimeout(() => {
            if (alive) router.back();
          }, 900);
        }
      } catch {
        if (alive) setLoading(false);
      }
    };

    loadStatus();
    pollRef.current = setInterval(loadStatus, 2000);
    return () => {
      alive = false;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [id, router]);

  useEffect(() => {
    if (call?.status !== 'active') return;
    const t = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(t);
  }, [call?.status]);

  const answerCall = async () => {
    if (!id) return;
    try {
      const res = await apiRequest<{ call: CallSession }>(`/calls/${id}/answer`, { method: 'POST' });
      setCall(res.call);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menerima panggilan.');
    }
  };

  const endOrDecline = async () => {
    if (!id) return;
    try {
      const isIncomingRinging = call?.status === 'ringing' && call.callee_id === user?.id;
      await apiRequest(`/calls/${id}/${isIncomingRinging ? 'decline' : 'end'}`, { method: 'POST' });
    } catch {}
    router.back();
  };

  const openWebRtcRoom = async () => {
    if (!call) return;
    const url = `${getSiteOrigin()}/messages?c=${encodeURIComponent(call.conversation_id)}&call=${encodeURIComponent(call.id)}`;
    await WebBrowser.openBrowserAsync(url).catch(() => {});
  };

  const isCallee = Boolean(call && user && call.callee_id === user.id);
  const peerName = isCallee
    ? call?.caller_name || call?.caller_username || 'Pengguna'
    : call?.callee_name || call?.callee_username || 'Pengguna';
  const peerAvatar = isCallee ? call?.caller_avatar || null : call?.callee_avatar || null;
  const isVideo = call?.call_type === 'video';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: '#0B0E1A' }]}>
      {loading && !call ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.mint} />
          <Text style={{ color: '#94A3B8', marginTop: 12 }}>Menyiapkan panggilan...</Text>
        </View>
      ) : (
        <View style={styles.container}>
          <View style={styles.headerInfo}>
            <View style={styles.badge}>
              <Text style={{ color: '#48D9C1', fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
                {isVideo ? 'NUVORA VIDEO CALL' : 'NUVORA AUDIO CALL'}
              </Text>
            </View>
            <View style={{ marginVertical: 20 }}>
              <Avatar uri={peerAvatar} name={peerName} size={108} />
            </View>
            <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '800' }}>{peerName}</Text>
            <Text style={{ color: '#94A3B8', fontSize: 15, marginTop: 6 }}>
              {call?.status === 'active'
                ? `Terhubung · ${formatDuration(elapsed)}`
                : call?.status === 'ringing'
                ? isCallee
                  ? 'Panggilan masuk...'
                  : 'Memanggil...'
                : call?.status === 'declined'
                ? 'Panggilan ditolak'
                : 'Panggilan berakhir'}
            </Text>

            {/* Direct WebRTC media handoff for full P2P audio/video stream on Expo managed builds */}
            <Pressable onPress={openWebRtcRoom} style={styles.webrtcPill}>
              <Globe size={15} color="#48D9C1" />
              <Text style={{ color: '#E2E8F0', fontSize: 12.5, fontWeight: '700' }}>
                Buka Stream WebRTC Penuh (Browser)
              </Text>
            </Pressable>
          </View>

          <View style={styles.controls}>
            {call?.status === 'ringing' && isCallee ? (
              <>
                <Pressable onPress={endOrDecline} style={[styles.circleBtn, { backgroundColor: '#EF4444' }]} accessibilityLabel="Tolak panggilan">
                  <PhoneOff size={26} color="#FFF" />
                </Pressable>
                <Pressable onPress={answerCall} style={[styles.circleBtn, { backgroundColor: '#22C55E' }]} accessibilityLabel="Angkat panggilan">
                  <Phone size={26} color="#FFF" />
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  onPress={() => setMuted((m) => !m)}
                  style={[styles.circleBtn, { backgroundColor: muted ? '#FFFFFF' : 'rgba(255,255,255,0.14)' }]}
                  accessibilityLabel="Mute mikrofon"
                >
                  {muted ? <MicOff size={24} color="#0F172A" /> : <Mic size={24} color="#FFF" />}
                </Pressable>
                {isVideo && (
                  <Pressable
                    onPress={() => setCamOff((c) => !c)}
                    style={[styles.circleBtn, { backgroundColor: camOff ? '#FFFFFF' : 'rgba(255,255,255,0.14)' }]}
                    accessibilityLabel="Matikan kamera"
                  >
                    {camOff ? <VideoOff size={24} color="#0F172A" /> : <Video size={24} color="#FFF" />}
                  </Pressable>
                )}
                <Pressable onPress={endOrDecline} style={[styles.circleBtn, { backgroundColor: '#EF4444' }]} accessibilityLabel="Akhiri panggilan">
                  <PhoneOff size={26} color="#FFF" />
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, justifyContent: 'space-between', paddingVertical: 36, paddingHorizontal: 24 },
  headerInfo: { alignItems: 'center', marginTop: 28 },
  badge: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: Radius.pill, backgroundColor: 'rgba(72,217,193,0.14)' },
  webrtcPill: {
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(72,217,193,0.3)',
  },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22, marginBottom: 16 },
  circleBtn: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
