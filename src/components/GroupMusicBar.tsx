import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import {
  ChevronDown,
  ChevronUp,
  ListMusic,
  Music2,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { ThemePreference, useNuvoraTheme } from '@/theme/tokens';

export interface GroupMusicTrack {
  queue_id: string;
  position?: number;
  video_id: string;
  title: string;
  artist: string;
  video_url: string;
  thumbnail_url?: string;
  audio_url?: string | null;
  provider?: string;
  duration_sec: number;
  requested_by?: string;
  requested_by_name?: string;
  started_at?: string;
  elapsed_sec?: number;
}

export interface GroupMusicState {
  enabled: boolean;
  bot_in_group: boolean;
  can_manage?: boolean;
  allow_member_stop?: boolean;
  status: 'idle' | 'playing' | 'stopped';
  state_version?: number;
  global_muted: boolean;
  user_muted: boolean;
  effective_muted?: boolean;
  server_time_ms?: number;
  current: GroupMusicTrack | null;
  queue: GroupMusicTrack[];
  queue_count: number;
}

interface Props {
  conversationId: string;
  state: GroupMusicState;
  theme: ThemePreference;
  onStateChange: (next: GroupMusicState) => void;
  onSendCommand: (cmd: string) => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${m}:${String(r).padStart(2, '0')}`;
}

function buildYoutubePlayerHtml(): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html,body,#player{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
</style>
</head>
<body>
<div id="player"></div>
<script>
  var player = null;
  var ytReady = false;
  var pending = null;
  var curQueueId = '';
  var curVideoId = '';
  var lastSeekAt = 0;
  var apTimer = null;

  function post(obj) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch (e) {}
  }

  function scheduleAutoplayCheck() {
    clearTimeout(apTimer);
    apTimer = setTimeout(function() {
      if (!player || !ytReady) return;
      try {
        var st = player.getPlayerState();
        if (st === -1 || st === 2 || st === 5) {
          post({ type: 'autoplay_blocked' });
        }
      } catch (e) {}
    }, 1800);
  }

  function applySync(videoId, queueId, targetPos, muted) {
    if (!ytReady || !player) {
      pending = { videoId: videoId, queueId: queueId, targetPos: targetPos, muted: muted };
      return;
    }
    try {
      if (muted) player.mute(); else player.unMute();
    } catch (e) {}

    if (curQueueId !== queueId || curVideoId !== videoId) {
      curQueueId = queueId;
      curVideoId = videoId;
      lastSeekAt = Date.now();
      try {
        player.loadVideoById({ videoId: videoId, startSeconds: Math.floor(targetPos || 0) });
        if (muted) player.mute(); else player.unMute();
      } catch (e) {}
      scheduleAutoplayCheck();
      return;
    }

    try {
      var st = player.getPlayerState();
      if (st === 1 && (Date.now() - lastSeekAt) > 4000) {
        var nowPos = Number(player.getCurrentTime() || 0);
        if (Math.abs(nowPos - targetPos) > 2.5) {
          lastSeekAt = Date.now();
          player.seekTo(targetPos, true);
        }
      }
    } catch (e) {}
  }

  window.__nuSync = applySync;
  window.__nuUnlock = function(targetPos, muted) {
    if (!player || !ytReady) return;
    try {
      if (muted) player.mute(); else player.unMute();
      player.seekTo(targetPos || 0, true);
      player.playVideo();
    } catch (e) {}
  };

  window.onYouTubeIframeAPIReady = function() {
    player = new YT.Player('player', {
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        modestbranding: 1,
        playsinline: 1,
        rel: 0
      },
      events: {
        onReady: function() {
          ytReady = true;
          post({ type: 'ready' });
          if (pending) {
            var p = pending;
            pending = null;
            applySync(p.videoId, p.queueId, p.targetPos, p.muted);
          }
        },
        onStateChange: function(e) {
          if (e.data === 1) {
            var dur = 0;
            try { dur = Math.round(Number(player.getDuration() || 0)); } catch (ex) {}
            post({ type: 'playing', queue_id: curQueueId, duration: dur });
          } else if (e.data === 3) {
            post({ type: 'buffering', queue_id: curQueueId });
          } else if (e.data === 0) {
            post({ type: 'ended', queue_id: curQueueId });
          }
        },
        onError: function(e) {
          post({ type: 'error', queue_id: curQueueId, code: Number(e && e.data || 0) });
        }
      }
    });
  };

  var tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);
</script>
</body>
</html>`;
}

export function GroupMusicBar({ conversationId, state, theme, onStateChange, onSendCommand }: Props) {
  const palette = useNuvoraTheme(theme);
  const webViewRef = useRef<WebView>(null);
  const receivedAtRef = useRef<number>(Date.now());
  const reportedEndedRef = useRef<string>('');
  const reportedDurRef = useRef<string>('');
  const reportedErrRef = useRef<string>('');

  const [queueOpen, setQueueOpen] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [tickNow, setTickNow] = useState(Date.now());
  const [busyMute, setBusyMute] = useState(false);

  const playerHtml = useMemo(() => buildYoutubePlayerHtml(), []);

  useEffect(() => {
    receivedAtRef.current = Date.now();
  }, [state.state_version, state.current?.queue_id, state.current?.elapsed_sec, state.global_muted, state.user_muted]);

  const isPlaying = state.status === 'playing' && Boolean(state.current?.video_id);
  const effectiveMuted = Boolean(state.effective_muted ?? (state.global_muted || state.user_muted));

  const getExpectedPos = useCallback(() => {
    if (!isPlaying || !state.current) return 0;
    const base = Number(state.current.elapsed_sec || 0);
    const dt = Math.max(0, (Date.now() - receivedAtRef.current) / 1000);
    const dur = Number(state.current.duration_sec || 0);
    return dur > 0 ? Math.min(base + dt, dur) : base + dt;
  }, [isPlaying, state.current]);

  // Smooth local 1s timer for display
  useEffect(() => {
    if (!isPlaying) return;
    const iv = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [isPlaying]);

  // Push authoritative state into WebView player
  useEffect(() => {
    if (!isPlaying || !state.current) {
      setBuffering(false);
      setAutoplayBlocked(false);
      return;
    }
    const vid = JSON.stringify(state.current.video_id);
    const qid = JSON.stringify(state.current.queue_id);
    const pos = Number(getExpectedPos().toFixed(2));
    const muted = effectiveMuted ? 'true' : 'false';
    webViewRef.current?.injectJavaScript(`window.__nuSync && window.__nuSync(${vid}, ${qid}, ${pos}, ${muted}); true;`);
  }, [isPlaying, state.current?.queue_id, state.current?.video_id, state.state_version, effectiveMuted, getExpectedPos]);

  const sendMusicEvent = useCallback(async (eventName: string, queueId: string, durationSec = 0, errorMsg = '') => {
    try {
      const res = await apiRequest<{ music_state?: GroupMusicState }>(`/messages/${conversationId}/music/event`, {
        method: 'POST',
        body: { event: eventName, queue_id: queueId, duration_sec: durationSec, error: errorMsg },
      });
      if (res.music_state) onStateChange(res.music_state);
    } catch {
      // Non-fatal
    }
  }, [conversationId, onStateChange]);

  const handleWebViewMessage = useCallback((ev: WebViewMessageEvent) => {
    let data: any = null;
    try {
      data = JSON.parse(ev.nativeEvent.data);
    } catch {
      return;
    }
    if (!data || !data.type) return;

    if (data.type === 'ready' && isPlaying && state.current) {
      const vid = JSON.stringify(state.current.video_id);
      const qid = JSON.stringify(state.current.queue_id);
      const pos = Number(getExpectedPos().toFixed(2));
      const muted = effectiveMuted ? 'true' : 'false';
      webViewRef.current?.injectJavaScript(`window.__nuSync && window.__nuSync(${vid}, ${qid}, ${pos}, ${muted}); true;`);
    } else if (data.type === 'playing') {
      setBuffering(false);
      setAutoplayBlocked(false);
      if (state.current && state.current.duration_sec === 0 && Number(data.duration || 0) > 5 && reportedDurRef.current !== state.current.queue_id) {
        reportedDurRef.current = state.current.queue_id;
        sendMusicEvent('duration', state.current.queue_id, Math.round(Number(data.duration)), '');
      }
    } else if (data.type === 'buffering') {
      setBuffering(true);
    } else if (data.type === 'autoplay_blocked') {
      setAutoplayBlocked(true);
    } else if (data.type === 'ended' && data.queue_id && reportedEndedRef.current !== data.queue_id) {
      reportedEndedRef.current = data.queue_id;
      setBuffering(false);
      sendMusicEvent('ended', String(data.queue_id));
    } else if (data.type === 'error' && data.queue_id && reportedErrRef.current !== data.queue_id) {
      reportedErrRef.current = data.queue_id;
      const code = Number(data.code || 0);
      const msg = (code === 101 || code === 150)
        ? 'Video dibatasi pemilik untuk pemutaran embed.'
        : (code === 100 ? 'Video tidak ditemukan.' : `Pemutaran YouTube gagal (kode ${code}).`);
      sendMusicEvent('error', String(data.queue_id), 0, msg);
    }
  }, [effectiveMuted, getExpectedPos, isPlaying, sendMusicEvent, state.current]);

  const toggleMute = async (scope: 'me' | 'all') => {
    if (busyMute) return;
    setBusyMute(true);
    try {
      const nextMuted = scope === 'all' ? !state.global_muted : !state.user_muted;
      const res = await apiRequest<{ music_state?: GroupMusicState }>(`/messages/${conversationId}/music/mute`, {
        method: 'POST',
        body: { scope, muted: nextMuted },
      });
      if (res.music_state) onStateChange(res.music_state);
    } catch (err: any) {
      Alert.alert('Musik Grup', err?.message || 'Gagal memperbarui status mute.');
    } finally {
      setBusyMute(false);
    }
  };

  const unlockAudio = () => {
    setAutoplayBlocked(false);
    const pos = Number(getExpectedPos().toFixed(2));
    const muted = effectiveMuted ? 'true' : 'false';
    webViewRef.current?.injectJavaScript(`window.__nuUnlock && window.__nuUnlock(${pos}, ${muted}); true;`);
  };

  const confirmStop = () => {
    Alert.alert('Hentikan Musik', 'Hentikan lagu aktif dan kosongkan seluruh antrean grup?', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Stop', style: 'destructive', onPress: () => onSendCommand('!stop') },
    ]);
  };

  if (!state.bot_in_group) return null;

  const elapsedNow = isPlaying && state.current ? (() => {
    const dt = Math.max(0, (tickNow - receivedAtRef.current) / 1000);
    const raw = Number(state.current.elapsed_sec || 0) + dt;
    return state.current.duration_sec > 0 ? Math.min(raw, state.current.duration_sec) : raw;
  })() : 0;

  let statusLabel = state.status === 'stopped' ? 'Stopped' : 'Idle';
  let statusColor = palette.muted;
  let statusBg = palette.elevated;
  if (state.global_muted) {
    statusLabel = 'Global Mute';
    statusColor = palette.danger;
    statusBg = palette.dangerSoft;
  } else if (state.user_muted) {
    statusLabel = 'Muted (Anda)';
    statusColor = '#F59E0B';
    statusBg = 'rgba(245,158,11,0.16)';
  } else if (isPlaying && buffering) {
    statusLabel = 'Buffering';
    statusColor = palette.violet;
    statusBg = palette.violetSoft;
  } else if (isPlaying) {
    statusLabel = 'Playing';
    statusColor = palette.success;
    statusBg = 'rgba(34,197,94,0.16)';
  }

  return (
    <View style={[styles.wrap, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
      <View style={styles.mainRow}>
        {isPlaying ? (
          <View style={[styles.ytBox, { borderColor: palette.border }]}>
            <WebView
              ref={webViewRef}
              source={{ html: playerHtml, baseUrl: 'https://mierunai.dev' }}
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              mixedContentMode="compatibility"
              scrollEnabled={false}
              onMessage={handleWebViewMessage}
              style={{ width: 72, height: 42, backgroundColor: '#000' }}
            />
          </View>
        ) : (
          <View style={[styles.idleBadge, { backgroundColor: palette.violetSoft }]}>
            <Music2 size={18} color={palette.violet} />
          </View>
        )}

        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 13, flexShrink: 1 }} numberOfLines={1}>
              {isPlaying && state.current ? state.current.title : 'NUVORA Music Siap'}
            </Text>
            <View style={{ backgroundColor: statusBg, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99 }}>
              <Text style={{ color: statusColor, fontSize: 10, fontWeight: '800' }}>{statusLabel}</Text>
            </View>
          </View>
          <Text style={{ color: palette.muted, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
            {isPlaying && state.current
              ? `${state.current.artist || 'YouTube'} · ${fmtSec(elapsedNow)} / ${state.current.duration_sec > 0 ? fmtSec(state.current.duration_sec) : 'Live'} · ${state.current.requested_by_name || 'Anggota'}`
              : 'Ketik !play <judul lagu> atau !help di chat grup'}
          </Text>
        </View>
      </View>

      <View style={styles.ctrlRow}>
        {autoplayBlocked && isPlaying && (
          <Pressable onPress={unlockAudio} style={[styles.chip, { backgroundColor: palette.violet }]}>
            <Volume2 size={13} color="#FFF" />
            <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>Aktifkan Audio</Text>
          </Pressable>
        )}

        <Pressable
          onPress={() => toggleMute('me')}
          style={[styles.chip, { backgroundColor: state.user_muted ? 'rgba(245,158,11,0.16)' : palette.elevated, borderColor: palette.border, borderWidth: 1 }]}
        >
          {state.user_muted ? <VolumeX size={13} color="#F59E0B" /> : <Volume2 size={13} color={palette.text} />}
          <Text style={{ color: state.user_muted ? '#F59E0B' : palette.text, fontSize: 11, fontWeight: '700' }}>
            {state.user_muted ? 'Unmute Saya' : 'Mute Saya'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setQueueOpen((v) => !v)}
          style={[styles.chip, { backgroundColor: palette.elevated, borderColor: palette.border, borderWidth: 1 }]}
        >
          <ListMusic size={13} color={palette.text} />
          <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Antrean ({state.queue_count || 0})</Text>
          {queueOpen ? <ChevronUp size={12} color={palette.muted} /> : <ChevronDown size={12} color={palette.muted} />}
        </Pressable>

        {state.can_manage && (
          <Pressable
            onPress={() => toggleMute('all')}
            style={[styles.chip, { backgroundColor: state.global_muted ? palette.dangerSoft : palette.elevated, borderColor: palette.border, borderWidth: 1 }]}
          >
            <Text style={{ color: state.global_muted ? palette.danger : palette.text, fontSize: 11, fontWeight: '700' }}>
              {state.global_muted ? 'Unmute All' : 'Mute All'}
            </Text>
          </Pressable>
        )}

        {state.can_manage && (isPlaying || (state.queue_count || 0) > 0) && (
          <Pressable onPress={confirmStop} style={[styles.chip, { backgroundColor: palette.dangerSoft }]}>
            <Square size={11} color={palette.danger} fill={palette.danger} />
            <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '800' }}>Stop</Text>
          </Pressable>
        )}
      </View>

      {queueOpen && (
        <View style={[styles.queueBox, { backgroundColor: palette.elevated, borderTopColor: palette.border }]}>
          {state.queue.length === 0 ? (
            <Text style={{ color: palette.muted, fontSize: 12, paddingVertical: 6 }}>
              Antrean kosong. Ketik !play judul lagu untuk menambahkan lagu.
            </Text>
          ) : (
            <ScrollView style={{ maxHeight: 136 }} nestedScrollEnabled>
              {state.queue.map((item) => (
                <View key={item.queue_id} style={[styles.qItem, { borderBottomColor: palette.border }]}>
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                    #{item.position} {item.title}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 11 }}>
                    {item.duration_sec > 0 ? `${fmtSec(item.duration_sec)} · ` : ''}{item.requested_by_name || ''}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderBottomWidth: 1, zIndex: 5 },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  ytBox: { width: 72, height: 42, borderRadius: 8, overflow: 'hidden', borderWidth: 1, backgroundColor: '#000' },
  idleBadge: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ctrlRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  queueBox: { borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  qItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, borderBottomWidth: 1 },
});
