import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
import { Camera } from 'expo-camera';
import {
  ChevronDown,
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
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { stopBackgroundKeepAlive } from '@/services/backgroundKeepAlive';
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
  const activeCallId = useAppStore((s) => s.activeCallId);
  const activeCall = useAppStore((s) => s.activeCall);
  const activeCallConnected = useAppStore((s) => s.activeCallConnected);
  const activeCallReconnecting = useAppStore((s) => s.activeCallReconnecting);
  const activeCallNetworkError = useAppStore((s) => s.activeCallNetworkError);
  const activeCallElapsed = useAppStore((s) => s.activeCallElapsed);
  const muted = useAppStore((s) => s.activeCallMuted);
  const camOff = useAppStore((s) => s.activeCallCamOff);
  const frontCam = useAppStore((s) => s.activeCallFrontCam);
  const speakerOn = useAppStore((s) => s.activeCallSpeaker);

  const setActiveCallSession = useAppStore((s) => s.setActiveCallSession);
  const patchActiveCallMeta = useAppStore((s) => s.patchActiveCallMeta);
  const dispatchCallCommand = useAppStore((s) => s.dispatchCallCommand);
  const clearActiveCall = useAppStore((s) => s.clearActiveCall);

  const palette = useNuvoraTheme(theme);

  const [fetchedCall, setFetchedCall] = useState<CallSession | null>(null);
  const [provider, setProvider] = useState<string>('webrtc');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);

  const call: CallSession | null = activeCallId === id && activeCall ? activeCall : fetchedCall;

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
        interruptionModeIOS: InterruptionModeIOS.DoNotMix,
        interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: !useSpeaker,
      });
    } catch {}
  }, []);

  // Load call session & automatically start embedded WebRTC media if caller (or already active)
  useEffect(() => {
    if (!id) return;
    let alive = true;

    (async () => {
      try {
        const res = await apiRequest<{ call: CallSession; provider?: string; ice_servers?: any[] }>(`/calls/${id}`, { fresh: true });
        if (!alive) return;
        setFetchedCall(res.call);
        if (res.provider) setProvider(res.provider);
        setLoading(false);

        if (['ended', 'declined', 'missed', 'busy'].includes(res.call.status)) {
          clearActiveCall();
          setTimeout(() => {
            if (alive && router.canGoBack()) router.back();
          }, 900);
          return;
        }

        const isCaller = Boolean(user && res.call.caller_id === user.id);
        const alreadyAttached = useAppStore.getState().activeCallId === res.call.id;
        if (!alreadyAttached && (isCaller || res.call.status === 'active')) {
          const okPerm = await requestMediaPermissions(res.call.call_type === 'video');
          if (!alive) return;
          if (!okPerm) {
            if (isCaller) {
              apiRequest(`/calls/${id}/end`, { method: 'POST', body: { reason: 'cancelled' } }).catch(() => {});
            }
            if (router.canGoBack()) router.back();
            return;
          }
          await applySpeakerRoute(res.call.call_type === 'video');
          setActiveCallSession(res.call, isCaller ? 'caller' : 'callee', res.ice_servers || []);
        }
      } catch {
        if (!alive) return;
        setLoading(false);
        Alert.alert('Panggilan', 'Sesi panggilan tidak ditemukan atau telah berakhir.', [
          { text: 'OK', onPress: () => router.canGoBack() && router.back() },
        ]);
      }
    })();

    return () => {
      alive = false;
    };
  }, [id, user?.id, requestMediaPermissions, applySpeakerRoute, setActiveCallSession, clearActiveCall, router]);

  // Caller 45s timeout guard while ringing
  useEffect(() => {
    if (!id || !call || call.status !== 'ringing' || call.caller_id !== user?.id) return;
    const t = setTimeout(async () => {
      if (useAppStore.getState().activeCallConnected) return;
      try {
        await apiRequest(`/calls/${id}/end`, { method: 'POST', body: { reason: 'timeout' } });
      } catch {}
      clearActiveCall();
      stopBackgroundKeepAlive('call');
      if (router.canGoBack()) router.back();
    }, 45000);
    return () => clearTimeout(t);
  }, [id, call?.status, call?.caller_id, user?.id, clearActiveCall, router]);

  const answerCall = async () => {
    if (!id || busyAction) return;
    setBusyAction(true);
    try {
      const needVideo = call?.call_type === 'video';
      const okPerm = await requestMediaPermissions(needVideo);
      if (!okPerm) return;
      await applySpeakerRoute(needVideo);
      const res = await apiRequest<{ call: CallSession; provider?: string; ice_servers?: any[] }>(`/calls/${id}/answer`, { method: 'POST' });
      setFetchedCall(res.call);
      if (res.provider) setProvider(res.provider);
      setActiveCallSession(res.call, 'callee', res.ice_servers || []);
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
      dispatchCallCommand('cleanup');
      const isIncomingRinging = call?.status === 'ringing' && call.callee_id === user?.id;
      const reason = activeCallConnected || call?.status === 'active' ? 'hangup' : 'cancelled';
      await apiRequest(`/calls/${id}/${isIncomingRinging ? 'decline' : 'end'}`, {
        method: 'POST',
        body: isIncomingRinging ? undefined : { reason },
      });
    } catch {}
    clearActiveCall();
    stopBackgroundKeepAlive('call');
    if (router.canGoBack()) router.back();
  };

  const toggleMute = () => {
    const next = !muted;
    patchActiveCallMeta({ activeCallMuted: next });
    dispatchCallCommand('mute', { muted: next });
  };

  const toggleCam = () => {
    const next = !camOff;
    patchActiveCallMeta({ activeCallCamOff: next });
    dispatchCallCommand('camera', { off: next });
  };

  const switchCamera = () => {
    patchActiveCallMeta({ activeCallFrontCam: !frontCam });
    dispatchCallCommand('switch_camera');
  };

  const toggleSpeaker = async () => {
    const next = !speakerOn;
    patchActiveCallMeta({ activeCallSpeaker: next });
    await applySpeakerRoute(next);
    dispatchCallCommand('play');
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

  const isCallee = Boolean(call && user && call.callee_id === user.id);
  const peerName = isCallee
    ? call?.caller_name || call?.caller_username || 'Pengguna'
    : call?.callee_name || call?.callee_username || 'Pengguna';
  const peerAvatar = isCallee ? call?.caller_avatar || null : call?.callee_avatar || null;
  const isVideo = call?.call_type === 'video';
  const isLiveVideoBg = Boolean(isVideo && activeCallId === id);

  const statusText = activeCallReconnecting
    ? 'Menghubungkan ulang...'
    : activeCallConnected || call?.status === 'active'
    ? `Terhubung · ${formatDuration(activeCallElapsed)}`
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
        {activeCallId === id ? (
          <Pressable
            onPress={() => router.canGoBack() && router.back()}
            style={styles.histBtn}
            accessibilityLabel="Kecilkan layar panggilan (tetap terhubung)"
          >
            <ChevronDown size={20} color="#E2E8F0" />
          </Pressable>
        ) : (
          <View style={{ width: 38 }} />
        )}
        <View style={styles.badge}>
          <Text style={{ color: '#48D9C1', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
            {isVideo ? 'VIDEO CALL' : 'AUDIO CALL'} · {provider.toUpperCase()}
          </Text>
        </View>
        <Pressable onPress={openHistory} style={styles.histBtn} accessibilityLabel="Riwayat panggilan">
          <History size={18} color="#E2E8F0" />
        </Pressable>
      </View>

      {activeCallNetworkError ? (
        <View style={styles.warnBar}>
          <Text style={{ color: '#FDE68A', fontSize: 12.5, fontWeight: '600', textAlign: 'center' }}>{activeCallNetworkError}</Text>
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
            {!isLiveVideoBg || !activeCallConnected ? (
              <View style={{ marginVertical: 18 }}>
                <Avatar uri={peerAvatar} name={peerName} size={112} />
              </View>
            ) : null}
            <View style={isLiveVideoBg && activeCallConnected ? styles.videoNamePill : undefined}>
              <Text style={{ color: '#FFFFFF', fontSize: isLiveVideoBg && activeCallConnected ? 18 : 24, fontWeight: '800', textAlign: 'center' }}>
                {peerName}
              </Text>
              <Text style={{ color: activeCallReconnecting ? '#FBBF24' : '#CBD5E1', fontSize: 14, marginTop: 4, textAlign: 'center' }}>
                {statusText}
              </Text>
            </View>
          </View>

          <View style={styles.controls}>
            {call?.status === 'ringing' && isCallee && activeCallId !== id ? (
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
                  style={[styles.circleBtn, { backgroundColor: muted ? '#FFFFFF' : 'rgba(15,23,42,0.72)' }]}
                  accessibilityLabel="Mute mikrofon"
                >
                  {muted ? <MicOff size={22} color="#0F172A" /> : <Mic size={22} color="#FFF" />}
                </Pressable>

                <Pressable
                  onPress={toggleSpeaker}
                  style={[styles.circleBtn, { backgroundColor: speakerOn ? '#FFFFFF' : 'rgba(15,23,42,0.72)' }]}
                  accessibilityLabel="Toggle speaker"
                >
                  {speakerOn ? <Volume2 size={22} color="#0F172A" /> : <VolumeX size={22} color="#FFF" />}
                </Pressable>

                {isVideo && (
                  <>
                    <Pressable
                      onPress={toggleCam}
                      style={[styles.circleBtn, { backgroundColor: camOff ? '#FFFFFF' : 'rgba(15,23,42,0.72)' }]}
                      accessibilityLabel="Matikan kamera"
                    >
                      {camOff ? <VideoOff size={22} color="#0F172A" /> : <Video size={22} color="#FFF" />}
                    </Pressable>
                    <Pressable
                      onPress={switchCamera}
                      style={[styles.circleBtn, { backgroundColor: 'rgba(15,23,42,0.72)' }]}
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
  root: { flex: 1, zIndex: 50 },
  topActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 10 },
  histBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(15,23,42,0.72)', alignItems: 'center', justifyContent: 'center' },
  warnBar: { marginHorizontal: 18, marginTop: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.2)', borderWidth: 1, borderColor: 'rgba(245,158,11,0.4)' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, justifyContent: 'space-between', paddingVertical: 24, paddingHorizontal: 20 },
  headerInfo: { alignItems: 'center', marginTop: 12 },
  videoNamePill: { backgroundColor: 'rgba(11,14,26,0.65)', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 16 },
  badge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: 'rgba(11,14,26,0.75)', borderWidth: 1, borderColor: 'rgba(72,217,193,0.35)' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 16, marginBottom: 14 },
  circleBtn: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
});
