import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import { Camera } from 'expo-camera';
import * as WebBrowser from 'expo-web-browser';
import {
  Globe,
  History,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Volume2,
  VolumeX,
  Video,
  VideoOff,
  X,
} from 'lucide-react-native';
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
  const [provider, setProvider] = useState<string>('webrtc');
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [frontCam, setFrontCam] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [reconnecting, setReconnecting] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [busyAction, setBusyAction] = useState(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const failCountRef = useRef(0);
  const closedRef = useRef(false);

  const requestMediaPermissions = useCallback(async (needVideo: boolean): Promise<boolean> => {
    try {
      const mic = await Audio.requestPermissionsAsync();
      if (!mic.granted) {
        Alert.alert('Izin Mikrofon Diperlukan', 'Aktifkan izin mikrofon untuk melakukan panggilan.');
        return false;
      }
      if (needVideo) {
        const cam = await Camera.requestCameraPermissionsAsync();
        if (!cam.granted) {
          Alert.alert('Izin Kamera Diperlukan', 'Aktifkan izin kamera untuk melakukan Video Call.');
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const applySpeakerRoute = useCallback(async (useSpeaker: boolean) => {
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        playThroughEarpieceAndroid: !useSpeaker,
      });
    } catch {}
  }, []);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    closedRef.current = false;

    const loadStatus = async () => {
      try {
        const res = await apiRequest<{ call: CallSession; provider?: string }>(`/calls/${id}`, { fresh: true });
        if (!alive) return;
        failCountRef.current = 0;
        setReconnecting(false);
        setNetworkError(null);
        setCall(res.call);
        if (res.provider) setProvider(res.provider);
        setLoading(false);

        if (['ended', 'declined', 'missed', 'busy'].includes(res.call.status) && !closedRef.current) {
          closedRef.current = true;
          if (pollRef.current) clearInterval(pollRef.current);
          setTimeout(() => {
            if (alive) router.back();
          }, 1100);
        }
      } catch {
        if (!alive) return;
        failCountRef.current += 1;
        setLoading(false);
        if (failCountRef.current >= 2) {
          setReconnecting(true);
          setNetworkError('Koneksi terganggu, mencoba menyambung ulang...');
        }
        if (failCountRef.current >= 8 && !closedRef.current) {
          closedRef.current = true;
          if (pollRef.current) clearInterval(pollRef.current);
          Alert.alert('Koneksi Terputus', 'Panggilan berakhir karena gangguan jaringan.', [
            { text: 'OK', onPress: () => router.back() },
          ]);
        }
      }
    };

    loadStatus();
    pollRef.current = setInterval(loadStatus, 2000);
    return () => {
      alive = false;
      if (pollRef.current) clearInterval(pollRef.current);
      Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        playThroughEarpieceAndroid: false,
      }).catch(() => {});
    };
  }, [id, router]);

  // Active call timer
  useEffect(() => {
    if (call?.status !== 'active') return;
    const t = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(t);
  }, [call?.status]);

  // Client-side 45s ringing timeout guard for caller
  useEffect(() => {
    if (!id || !call || call.status !== 'ringing' || call.caller_id !== user?.id) return;
    const t = setTimeout(async () => {
      try {
        await apiRequest(`/calls/${id}/end`, { method: 'POST', body: { reason: 'timeout' } });
      } catch {}
    }, 45000);
    return () => clearTimeout(t);
  }, [id, call, user?.id]);

  const answerCall = async () => {
    if (!id || busyAction) return;
    setBusyAction(true);
    try {
      const okPerm = await requestMediaPermissions(call?.call_type === 'video');
      if (!okPerm) return;
      const defaultSpeaker = call?.call_type === 'video';
      setSpeakerOn(defaultSpeaker);
      await applySpeakerRoute(defaultSpeaker);
      const res = await apiRequest<{ call: CallSession; provider?: string }>(`/calls/${id}/answer`, { method: 'POST' });
      setCall(res.call);
      if (res.provider) setProvider(res.provider);
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menerima panggilan.');
    } finally {
      setBusyAction(false);
    }
  };

  const endOrDecline = async () => {
    if (!id || busyAction) return;
    setBusyAction(true);
    try {
      const isIncomingRinging = call?.status === 'ringing' && call.callee_id === user?.id;
      const reason = call?.status === 'active' ? 'hangup' : 'cancelled';
      await apiRequest(`/calls/${id}/${isIncomingRinging ? 'decline' : 'end'}`, {
        method: 'POST',
        body: isIncomingRinging ? undefined : { reason },
      });
    } catch {}
    router.back();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (id) apiRequest(`/calls/${id}/signal`, { method: 'POST', body: { signal_type: 'mute', payload: { muted: next } } }).catch(() => {});
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    if (id) apiRequest(`/calls/${id}/signal`, { method: 'POST', body: { signal_type: 'camera', payload: { off: next } } }).catch(() => {});
  };

  const toggleSpeaker = async () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    await applySpeakerRoute(next);
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    try {
      const res = await apiRequest<{ history: any[] }>('/calls/history', { fresh: true });
      setHistoryList(res.history || []);
    } catch {
      setHistoryList([]);
    }
  };

  const openWebRtcRoom = async () => {
    if (!call) return;
    const okPerm = await requestMediaPermissions(call.call_type === 'video');
    if (!okPerm) return;
    const url = `${getSiteOrigin()}/messages/${encodeURIComponent(call.conversation_id)}?call=${encodeURIComponent(call.id)}`;
    await WebBrowser.openBrowserAsync(url).catch(() => {});
  };

  const isCallee = Boolean(call && user && call.callee_id === user.id);
  const peerName = isCallee
    ? call?.caller_name || call?.caller_username || 'Pengguna'
    : call?.callee_name || call?.callee_username || 'Pengguna';
  const peerAvatar = isCallee ? call?.caller_avatar || null : call?.callee_avatar || null;
  const isVideo = call?.call_type === 'video';

  const statusText = reconnecting
    ? 'Menghubungkan ulang...'
    : call?.status === 'active'
    ? `Terhubung · ${formatDuration(elapsed)}`
    : call?.status === 'ringing'
    ? isCallee
      ? 'Panggilan masuk...'
      : 'Memanggil...'
    : call?.status === 'declined'
    ? 'Panggilan ditolak'
    : call?.status === 'missed'
    ? 'Tidak ada jawaban'
    : call?.status === 'busy'
    ? 'Pengguna sedang sibuk'
    : 'Panggilan berakhir';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: '#0B0E1A' }]}>
      <View style={styles.topActions}>
        <View style={styles.badge}>
          <Text style={{ color: '#48D9C1', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
            {isVideo ? 'VIDEO CALL' : 'AUDIO CALL'} · {provider.toUpperCase()}
          </Text>
        </View>
        <Pressable onPress={openHistory} style={styles.histBtn} accessibilityLabel="Riwayat panggilan">
          <History size={18} color="#E2E8F0" />
        </Pressable>
      </View>

      {networkError ? (
        <View style={styles.warnBar}>
          <Text style={{ color: '#FDE68A', fontSize: 12.5, fontWeight: '600', textAlign: 'center' }}>{networkError}</Text>
        </View>
      ) : null}

      {loading && !call ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.mint} />
          <Text style={{ color: '#94A3B8', marginTop: 12 }}>Menyiapkan panggilan...</Text>
        </View>
      ) : (
        <View style={styles.container}>
          <View style={styles.headerInfo}>
            <View style={{ marginVertical: 18 }}>
              <Avatar uri={peerAvatar} name={peerName} size={112} />
            </View>
            <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '800' }}>{peerName}</Text>
            <Text style={{ color: reconnecting ? '#FBBF24' : '#94A3B8', fontSize: 15, marginTop: 6 }}>
              {statusText}
            </Text>
            {isVideo && call?.status === 'active' && (
              <Text style={{ color: '#64748B', fontSize: 12, marginTop: 4 }}>
                Kamera: {camOff ? 'Nonaktif' : frontCam ? 'Depan' : 'Belakang'} · Speaker: {speakerOn ? 'Aktif' : 'Earpiece'}
              </Text>
            )}

            <Pressable onPress={openWebRtcRoom} style={styles.webrtcPill}>
              <Globe size={15} color="#48D9C1" />
              <Text style={{ color: '#E2E8F0', fontSize: 12.5, fontWeight: '700' }}>
                Buka Stream Audio/Video Penuh
              </Text>
            </Pressable>
          </View>

          <View style={styles.controls}>
            {call?.status === 'ringing' && isCallee ? (
              <>
                <Pressable disabled={busyAction} onPress={endOrDecline} style={[styles.circleBtn, { backgroundColor: '#EF4444' }]} accessibilityLabel="Tolak panggilan">
                  <PhoneOff size={26} color="#FFF" />
                </Pressable>
                <Pressable disabled={busyAction} onPress={answerCall} style={[styles.circleBtn, { backgroundColor: '#22C55E' }]} accessibilityLabel="Angkat panggilan">
                  <Phone size={26} color="#FFF" />
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  onPress={toggleMute}
                  style={[styles.circleBtn, { backgroundColor: muted ? '#FFFFFF' : 'rgba(255,255,255,0.14)' }]}
                  accessibilityLabel="Mute mikrofon"
                >
                  {muted ? <MicOff size={22} color="#0F172A" /> : <Mic size={22} color="#FFF" />}
                </Pressable>

                <Pressable
                  onPress={toggleSpeaker}
                  style={[styles.circleBtn, { backgroundColor: speakerOn ? '#FFFFFF' : 'rgba(255,255,255,0.14)' }]}
                  accessibilityLabel="Toggle speaker"
                >
                  {speakerOn ? <Volume2 size={22} color="#0F172A" /> : <VolumeX size={22} color="#FFF" />}
                </Pressable>

                {isVideo && (
                  <>
                    <Pressable
                      onPress={toggleCam}
                      style={[styles.circleBtn, { backgroundColor: camOff ? '#FFFFFF' : 'rgba(255,255,255,0.14)' }]}
                      accessibilityLabel="Matikan kamera"
                    >
                      {camOff ? <VideoOff size={22} color="#0F172A" /> : <Video size={22} color="#FFF" />}
                    </Pressable>
                    <Pressable
                      onPress={() => setFrontCam((f) => !f)}
                      style={[styles.circleBtn, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
                      accessibilityLabel="Ganti kamera depan atau belakang"
                    >
                      <RefreshCw size={20} color="#FFF" />
                    </Pressable>
                  </>
                )}

                <Pressable disabled={busyAction} onPress={endOrDecline} style={[styles.circleBtn, { backgroundColor: '#EF4444' }]} accessibilityLabel="Akhiri panggilan">
                  <PhoneOff size={24} color="#FFF" />
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}

      <Modal visible={historyOpen} animationType="slide" transparent onRequestClose={() => setHistoryOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(6,8,15,0.75)', justifyContent: 'flex-end' }} onPress={() => setHistoryOpen(false)}>
          <Pressable style={{ backgroundColor: palette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, maxHeight: '72%' }} onPress={() => {}}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Riwayat Panggilan</Text>
              <Pressable onPress={() => setHistoryOpen(false)} hitSlop={8}><X size={20} color={palette.muted} /></Pressable>
            </View>
            <ScrollView>
              {historyList.length === 0 ? (
                <Text style={{ color: palette.muted, textAlign: 'center', paddingVertical: 20 }}>Belum ada riwayat panggilan.</Text>
              ) : (
                historyList.map((h) => (
                  <View key={h.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border }}>
                    <View>
                      <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>{h.peer_name || h.peer_username}</Text>
                      <Text style={{ color: h.status === 'missed' || h.status === 'declined' ? palette.danger : palette.muted, fontSize: 12 }}>
                        {h.direction === 'outgoing' ? 'Keluar' : 'Masuk'} · {h.call_type === 'video' ? 'Video' : 'Audio'} · {h.status === 'missed' ? 'Tak terjawab' : h.status === 'declined' ? 'Ditolak' : h.duration_sec > 0 ? formatDuration(Number(h.duration_sec)) : h.status}
                      </Text>
                    </View>
                    <Text style={{ color: palette.muted, fontSize: 11.5 }}>{h.time_ago || ''}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 10 },
  histBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  warnBar: { marginHorizontal: 18, marginTop: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.16)', borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, justifyContent: 'space-between', paddingVertical: 28, paddingHorizontal: 20 },
  headerInfo: { alignItems: 'center', marginTop: 16 },
  badge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: 'rgba(72,217,193,0.14)' },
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
  controls: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 16, marginBottom: 14 },
  circleBtn: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
});
