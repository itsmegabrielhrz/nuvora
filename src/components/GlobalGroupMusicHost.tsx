import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Music2, SkipForward, Volume2, VolumeX, X } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { GroupMusicState, useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

const MUSIC_CHANNEL_ID = 'nuvora-music-playback';
const MUSIC_NOTIF_ID = 'nuvora-music-ongoing';

function buildPersistentPlayerHtml(): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html,body,#player{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
</style>
<script>
  // Keep YouTube IFrame playback alive when app moves to background or switches screens
  try {
    Object.defineProperty(document, 'hidden', { configurable: true, get: function() { return false; } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: function() { return 'visible'; } });
    window.addEventListener('visibilitychange', function(e) { e.stopImmediatePropagation(); }, true);
    document.addEventListener('visibilitychange', function(e) { e.stopImmediatePropagation(); }, true);
    window.addEventListener('pagehide', function(e) { e.stopImmediatePropagation(); }, true);
  } catch (e) {}
</script>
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

/**
 * Root-level persistent Group Music Engine (mounted once in _layout.tsx).
 * Keeps audio playing cleanly across tabs, screens, and when the app is backgrounded.
 */
export function GlobalGroupMusicHost() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const convId = useAppStore((s) => s.musicConvId);
  const state = useAppStore((s) => s.musicState);
  const receivedAt = useAppStore((s) => s.musicReceivedAt);
  const unlockTick = useAppStore((s) => s.musicUnlockTick);
  const setMusicSession = useAppStore((s) => s.setMusicSession);
  const clearMusicSession = useAppStore((s) => s.clearMusicSession);
  const setMusicPlaybackFlags = useAppStore((s) => s.setMusicPlaybackFlags);

  const palette = useNuvoraTheme(theme);
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const webViewRef = useRef<WebView>(null);
  const reportedEndedRef = useRef<string>('');
  const reportedDurRef = useRef<string>('');
  const reportedErrRef = useRef<string>('');
  const lastNotifTitleRef = useRef<string>('');

  const playerHtml = useMemo(() => buildPersistentPlayerHtml(), []);

  const isPlaying = Boolean(userId && convId && state?.bot_in_group && state.status === 'playing' && state.current?.video_id);
  const effectiveMuted = Boolean(state?.effective_muted ?? (state?.global_muted || state?.user_muted));
  const isInsideThisChat = Boolean(convId && pathname === `/chat/${convId}`);

  const getExpectedPos = useCallback(() => {
    if (!isPlaying || !state?.current) return 0;
    const base = Number(state.current.elapsed_sec || 0);
    const dt = Math.max(0, (Date.now() - (receivedAt || Date.now())) / 1000);
    const dur = Number(state.current.duration_sec || 0);
    return dur > 0 ? Math.min(base + dt, dur) : base + dt;
  }, [isPlaying, receivedAt, state?.current]);

  // Configure native background audio mode + silent ongoing Android media notification while playing
  useEffect(() => {
    if (!isPlaying || !state?.current || !convId) {
      lastNotifTitleRef.current = '';
      Notifications.dismissNotificationAsync(MUSIC_NOTIF_ID).catch(() => {});
      return;
    }

    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: false,
      playThroughEarpieceAndroid: false,
    }).catch(() => {});

    const trackTitle = state.current.title || 'NUVORA Music';
    if (lastNotifTitleRef.current !== trackTitle) {
      lastNotifTitleRef.current = trackTitle;
      (async () => {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync(MUSIC_CHANNEL_ID, {
            name: 'NUVORA Group Music Playback',
            importance: Notifications.AndroidImportance.LOW,
            enableVibrate: false,
            sound: null,
          }).catch(() => {});
        }
        await Notifications.scheduleNotificationAsync({
          identifier: MUSIC_NOTIF_ID,
          content: {
            title: `🎵 ${trackTitle}`,
            body: `${state.current?.artist || 'YouTube'} · NUVORA Group Music (berjalan di background)`,
            sticky: true,
            autoDismiss: false,
            sound: false,
            data: { link_url: `/messages/${convId}` },
            ...(Platform.OS === 'android' ? { channelId: MUSIC_CHANNEL_ID } : {}),
          } as any,
          trigger: null,
        }).catch(() => {});
      })();
    }
  }, [convId, isPlaying, state?.current?.queue_id, state?.current?.title, state?.current?.artist]);

  // Background poll for music state when outside chat screen (keeps tracks synced & auto-advancing!)
  useEffect(() => {
    if (!userId || !convId || !state?.bot_in_group || isInsideThisChat) return;
    const iv = setInterval(async () => {
      try {
        const res = await apiRequest<{ music_state?: GroupMusicState }>(`/messages/${convId}/music`, { fresh: true });
        if (res.music_state) {
          setMusicSession(convId, res.music_state);
          if (res.music_state.status !== 'playing' && (res.music_state.queue_count || 0) === 0) {
            clearMusicSession();
          }
        }
      } catch {
        // ignore transient network errors
      }
    }, 5000);
    return () => clearInterval(iv);
  }, [clearMusicSession, convId, isInsideThisChat, setMusicSession, state?.bot_in_group, userId]);

  // Push sync state into WebView
  useEffect(() => {
    if (!isPlaying || !state?.current) {
      setMusicPlaybackFlags({ buffering: false, autoplayBlocked: false });
      return;
    }
    const vid = JSON.stringify(state.current.video_id);
    const qid = JSON.stringify(state.current.queue_id);
    const pos = Number(getExpectedPos().toFixed(2));
    const muted = effectiveMuted ? 'true' : 'false';
    webViewRef.current?.injectJavaScript(`window.__nuSync && window.__nuSync(${vid}, ${qid}, ${pos}, ${muted}); true;`);
  }, [isPlaying, state?.current?.queue_id, state?.current?.video_id, state?.state_version, effectiveMuted, getExpectedPos, setMusicPlaybackFlags]);

  // Handle manual "Aktifkan Audio" unlock tap from GroupMusicBar
  useEffect(() => {
    if (!unlockTick || !isPlaying) return;
    const pos = Number(getExpectedPos().toFixed(2));
    const muted = effectiveMuted ? 'true' : 'false';
    webViewRef.current?.injectJavaScript(`window.__nuUnlock && window.__nuUnlock(${pos}, ${muted}); true;`);
  }, [unlockTick, isPlaying, effectiveMuted, getExpectedPos]);

  const sendMusicEvent = useCallback(async (eventName: string, queueId: string, durationSec = 0, errorMsg = '') => {
    if (!convId) return;
    try {
      const res = await apiRequest<{ music_state?: GroupMusicState }>(`/messages/${convId}/music/event`, {
        method: 'POST',
        body: { event: eventName, queue_id: queueId, duration_sec: durationSec, error: errorMsg },
      });
      if (res.music_state) setMusicSession(convId, res.music_state);
    } catch {
      // Non-fatal
    }
  }, [convId, setMusicSession]);

  const handleWebViewMessage = useCallback((ev: WebViewMessageEvent) => {
    let data: any = null;
    try {
      data = JSON.parse(ev.nativeEvent.data);
    } catch {
      return;
    }
    if (!data || !data.type) return;

    if (data.type === 'ready' && isPlaying && state?.current) {
      const vid = JSON.stringify(state.current.video_id);
      const qid = JSON.stringify(state.current.queue_id);
      const pos = Number(getExpectedPos().toFixed(2));
      const muted = effectiveMuted ? 'true' : 'false';
      webViewRef.current?.injectJavaScript(`window.__nuSync && window.__nuSync(${vid}, ${qid}, ${pos}, ${muted}); true;`);
    } else if (data.type === 'playing') {
      setMusicPlaybackFlags({ buffering: false, autoplayBlocked: false });
      if (state?.current && state.current.duration_sec === 0 && Number(data.duration || 0) > 5 && reportedDurRef.current !== state.current.queue_id) {
        reportedDurRef.current = state.current.queue_id;
        sendMusicEvent('duration', state.current.queue_id, Math.round(Number(data.duration)), '');
      }
    } else if (data.type === 'buffering') {
      setMusicPlaybackFlags({ buffering: true });
    } else if (data.type === 'autoplay_blocked') {
      setMusicPlaybackFlags({ autoplayBlocked: true });
    } else if (data.type === 'ended' && data.queue_id && reportedEndedRef.current !== data.queue_id) {
      reportedEndedRef.current = data.queue_id;
      setMusicPlaybackFlags({ buffering: false });
      sendMusicEvent('ended', String(data.queue_id));
    } else if (data.type === 'error' && data.queue_id && reportedErrRef.current !== data.queue_id) {
      reportedErrRef.current = data.queue_id;
      const code = Number(data.code || 0);
      const msg = (code === 101 || code === 150)
        ? 'Video dibatasi pemilik untuk pemutaran embed.'
        : (code === 100 ? 'Video tidak ditemukan.' : `Pemutaran YouTube gagal (kode ${code}).`);
      sendMusicEvent('error', String(data.queue_id), 0, msg);
    }
  }, [effectiveMuted, getExpectedPos, isPlaying, sendMusicEvent, setMusicPlaybackFlags, state?.current]);

  const togglePersonalMute = async () => {
    if (!convId || !state) return;
    try {
      const res = await apiRequest<{ music_state?: GroupMusicState }>(`/messages/${convId}/music/mute`, {
        method: 'POST',
        body: { scope: 'me', muted: !state.user_muted },
      });
      if (res.music_state) setMusicSession(convId, res.music_state);
    } catch {}
  };

  const quickSkip = async () => {
    if (!convId) return;
    try {
      const res = await apiRequest<{ music_state?: GroupMusicState }>(`/messages/${convId}`, {
        method: 'POST',
        body: { body: '!skip' },
      });
      if (res.music_state) setMusicSession(convId, res.music_state);
    } catch {}
  };

  if (!isPlaying || !state?.current || !convId) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.rootOverlay,
        isInsideThisChat ? styles.insideChatAnchor : { bottom: Math.max(66, insets.bottom + 60) },
      ]}
    >
      <View
        pointerEvents={isInsideThisChat ? 'none' : 'auto'}
        style={
          isInsideThisChat
            ? styles.hiddenHost
            : [styles.miniBar, { backgroundColor: palette.surface, borderColor: palette.violet }]
        }
      >
        {/* Single persistent WebView node — NEVER unmounts when entering/leaving chat so audio has 0ms gap */}
        <View style={isInsideThisChat ? styles.hiddenHost : [styles.miniYt, { borderColor: palette.border }]}>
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
            style={isInsideThisChat ? { width: 2, height: 2, opacity: 0.01 } : { width: 52, height: 30, backgroundColor: '#000' }}
          />
        </View>

        {!isInsideThisChat && (
          <>
            <Pressable
              onPress={() => router.push(`/chat/${convId}` as any)}
              style={{ flex: 1, minWidth: 0 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Music2 size={12} color={palette.mint} />
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
                  {state.current.title}
                </Text>
              </View>
              <Text style={{ color: palette.muted, fontSize: 10, marginTop: 1 }} numberOfLines={1}>
                {state.global_muted ? 'Global Mute · ' : state.user_muted ? 'Muted · ' : ''}
                {state.current.artist || 'YouTube'} · Ketuk ke Grup
              </Text>
            </Pressable>

            <Pressable onPress={togglePersonalMute} hitSlop={6} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
              {state.user_muted ? <VolumeX size={15} color="#F59E0B" /> : <Volume2 size={15} color={palette.text} />}
            </Pressable>

            <Pressable onPress={quickSkip} hitSlop={6} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
              <SkipForward size={15} color={palette.text} />
            </Pressable>

            <Pressable onPress={clearMusicSession} hitSlop={6} style={[styles.miniBtn, { backgroundColor: palette.dangerSoft }]}>
              <X size={15} color={palette.danger} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rootOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 90,
  },
  insideChatAnchor: {
    top: 0,
    left: 0,
    right: undefined,
    width: 2,
    height: 2,
  },
  hiddenHost: {
    width: 2,
    height: 2,
    overflow: 'hidden',
  },
  miniBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  miniYt: {
    width: 52,
    height: 30,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 1,
    backgroundColor: '#000',
  },
  miniBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
