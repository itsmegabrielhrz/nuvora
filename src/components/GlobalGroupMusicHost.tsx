import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Audio, AVPlaybackStatus, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Music2, SkipForward, Volume2, VolumeX, X } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { startBackgroundKeepAlive, stopBackgroundKeepAlive } from '@/services/backgroundKeepAlive';
import { GroupMusicState, useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

const MUSIC_CHANNEL_ID = 'nuvora-music-playback';
const MUSIC_NOTIF_ID = 'nuvora-music-ongoing';

function buildFallbackWebPlayerHtml(): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>html,body,#player{margin:0;padding:0;width:1px;height:1px;background:transparent;overflow:hidden;}</style>
<script>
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
  var player = null, ytReady = false, pending = null, curQueueId = '', curVideoId = '', lastSeekAt = 0, apTimer = null;
  function post(obj) { try { window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch (e) {} }
  function scheduleAutoplayCheck() {
    clearTimeout(apTimer);
    apTimer = setTimeout(function() {
      if (!player || !ytReady) return;
      try {
        var st = player.getPlayerState();
        if (st === -1 || st === 2 || st === 5) post({ type: 'autoplay_blocked' });
      } catch (e) {}
    }, 1800);
  }
  function applySync(videoId, queueId, targetPos, muted) {
    if (!ytReady || !player) { pending = { videoId: videoId, queueId: queueId, targetPos: targetPos, muted: muted }; return; }
    try { if (muted) player.mute(); else player.unMute(); } catch (e) {}
    if (curQueueId !== queueId || curVideoId !== videoId) {
      curQueueId = queueId; curVideoId = videoId; lastSeekAt = Date.now();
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
        if (Math.abs(nowPos - targetPos) > 2.5) { lastSeekAt = Date.now(); player.seekTo(targetPos, true); }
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
      width: '1', height: '1',
      playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, modestbranding: 1, playsinline: 1, rel: 0 },
      events: {
        onReady: function() {
          ytReady = true; post({ type: 'ready' });
          if (pending) { var p = pending; pending = null; applySync(p.videoId, p.queueId, p.targetPos, p.muted); }
        },
        onStateChange: function(e) {
          if (e.data === 1) {
            var dur = 0; try { dur = Math.round(Number(player.getDuration() || 0)); } catch (ex) {}
            post({ type: 'playing', queue_id: curQueueId, duration: dur });
          } else if (e.data === 3) { post({ type: 'buffering', queue_id: curQueueId }); }
          else if (e.data === 0) { post({ type: 'ended', queue_id: curQueueId }); }
        },
        onError: function(e) { post({ type: 'error', queue_id: curQueueId, code: Number(e && e.data || 0) }); }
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
 * - PRIMARY engine: Native expo-av Audio.Sound (Android ExoPlayer / iOS AVPlayer) with staysActiveInBackground: true
 *   so music KEEPS PLAYING uninterrupted when switching apps or locking the screen (0MB WebView overhead!).
 * - FALLBACK engine: Hidden 1x1 YouTube WebView only if direct audio stream cannot be resolved.
 * - Unobtrusive UI: Sleek collapsible 40px music orb tucked at the top-right edge (zero bulky video thumbnail box!).
 */
export function GlobalGroupMusicHost() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const convId = useAppStore((s) => s.musicConvId);
  const state = useAppStore((s) => s.musicState);
  const receivedAt = useAppStore((s) => s.musicReceivedAt);
  const unlockTick = useAppStore((s) => s.musicUnlockTick);
  const hasActiveCall = useAppStore((s) => Boolean(s.activeCallId));
  const setMusicSession = useAppStore((s) => s.setMusicSession);
  const clearMusicSession = useAppStore((s) => s.clearMusicSession);
  const setMusicPlaybackFlags = useAppStore((s) => s.setMusicPlaybackFlags);

  const palette = useNuvoraTheme(theme);
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [useWebFallback, setUseWebFallback] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const soundRef = useRef<Audio.Sound | null>(null);
  const activeNativeKeyRef = useRef<string>('');
  const webViewRef = useRef<WebView>(null);
  const reportedEndedRef = useRef<string>('');
  const reportedDurRef = useRef<string>('');
  const reportedErrRef = useRef<string>('');
  const lastNotifTitleRef = useRef<string>('');
  const lastNativeSeekRef = useRef<number>(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const receivedAtRef = useRef(receivedAt);
  receivedAtRef.current = receivedAt;

  const playerHtml = useMemo(() => buildFallbackWebPlayerHtml(), []);

  const isPlaying = Boolean(userId && convId && state?.bot_in_group && state.status === 'playing' && state.current?.video_id);
  // Automatically mute group music while user is in an active voice/video call so voice stays crystal clear
  const effectiveMuted = Boolean(hasActiveCall || (state?.effective_muted ?? (state?.global_muted || state?.user_muted)));
  const isInsideThisChat = Boolean(convId && pathname === `/chat/${convId}`);

  // Ref-stable position estimator so 6s background state polling NEVER cancels or restarts Audio.Sound.createAsync
  const getExpectedPos = useCallback(() => {
    const st = stateRef.current;
    if (!st?.current) return 0;
    const base = Number(st.current.elapsed_sec || 0);
    const dt = Math.max(0, (Date.now() - (receivedAtRef.current || Date.now())) / 1000);
    const dur = Number(st.current.duration_sec || 0);
    return dur > 0 ? Math.min(base + dt, dur) : base + dt;
  }, []);

  const sendMusicEvent = useCallback(
    async (eventName: string, queueId: string, durationSec = 0, errorMsg = '') => {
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
    },
    [convId, setMusicSession]
  );

  const unloadNativeSound = useCallback(async () => {
    activeNativeKeyRef.current = '';
    const snd = soundRef.current;
    soundRef.current = null;
    if (snd) {
      try {
        snd.setOnPlaybackStatusUpdate(null);
        await snd.stopAsync().catch(() => {});
        await snd.unloadAsync().catch(() => {});
      } catch {}
    }
  }, []);

  // Configure native background audio mode + real Android Foreground Service while playing
  useEffect(() => {
    if (!isPlaying || !state?.current || !convId) {
      lastNotifTitleRef.current = '';
      setExpanded(false);
      setUseWebFallback(false);
      unloadNativeSound();
      stopBackgroundKeepAlive('music');
      Notifications.dismissNotificationAsync(MUSIC_NOTIF_ID).catch(() => {});
      return;
    }

    const trackTitle = state.current.title || 'NUVORA Music';
    const trackArtist = state.current.artist || 'NUVORA Group Music';

    // Real Android Foreground Service (mediaPlayback + Partial WakeLock + WifiLock) keeps playback alive across app switches
    startBackgroundKeepAlive('music', `🎵 ${trackTitle}`, `${trackArtist} · Sedang diputar di latar belakang`);

    if (!hasActiveCall) {
      Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: InterruptionModeIOS.DoNotMix,
        interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: false,
      }).catch(() => {});
    }

    if (Platform.OS !== 'android' && lastNotifTitleRef.current !== trackTitle) {
      lastNotifTitleRef.current = trackTitle;
      Notifications.scheduleNotificationAsync({
        identifier: MUSIC_NOTIF_ID,
        content: {
          title: `🎵 ${trackTitle}`,
          body: `${trackArtist} · Sedang diputar di background`,
          sound: false,
          data: { link_url: `/messages/${convId}` },
        } as any,
        trigger: null,
      }).catch(() => {});
    }
  }, [convId, hasActiveCall, isPlaying, state?.current?.queue_id, state?.current?.title, state?.current?.artist, unloadNativeSound]);

  // PRIMARY ENGINE: Native ExoPlayer / AVPlayer background audio via /music/stream
  useEffect(() => {
    if (!isPlaying || !state?.current?.video_id || !state?.current?.queue_id) {
      return;
    }
    const videoId = state.current.video_id;
    const queueId = state.current.queue_id;
    const trackKey = `${queueId}:${videoId}`;

    if (activeNativeKeyRef.current === trackKey && soundRef.current) {
      // Same track already loaded natively — apply mute & drift sync only
      soundRef.current.setIsMutedAsync(effectiveMuted).catch(() => {});
      soundRef.current.setVolumeAsync(effectiveMuted ? 0 : 1).catch(() => {});
      soundRef.current
        .getStatusAsync()
        .then((st) => {
          if (st.isLoaded && st.isPlaying && Date.now() - lastNativeSeekRef.current > 4500) {
            const targetMs = Math.max(0, Math.round(getExpectedPos() * 1000));
            if (Math.abs((st.positionMillis || 0) - targetMs) > 2800) {
              lastNativeSeekRef.current = Date.now();
              soundRef.current?.setPositionAsync(targetMs).catch(() => {});
            }
          }
        })
        .catch(() => {});
      return;
    }

    let cancelled = false;
    setUseWebFallback(false);
    setMusicPlaybackFlags({ buffering: true, autoplayBlocked: false });

    (async () => {
      await unloadNativeSound();
      if (cancelled) return;

      try {
        // Ensure background audio session is locked BEFORE loading ExoPlayer
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: true,
          interruptionModeIOS: InterruptionModeIOS.DoNotMix,
          interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
          shouldDuckAndroid: false,
          playThroughEarpieceAndroid: false,
        }).catch(() => {});

        const directUrl = state.current?.audio_url
          ? String(state.current.audio_url)
          : (await apiRequest<{ ok?: boolean; audio_url?: string | null }>(`/music/stream?video_id=${encodeURIComponent(videoId)}`, { fresh: true }))?.audio_url || null;

        if (cancelled) return;
        if (!directUrl) {
          setUseWebFallback(true);
          return;
        }

        const startMs = Math.max(0, Math.round(getExpectedPos() * 1000));
        const { sound } = await Audio.Sound.createAsync(
          { uri: directUrl },
          {
            shouldPlay: true,
            positionMillis: startMs,
            isMuted: effectiveMuted,
            volume: effectiveMuted ? 0 : 1,
            progressUpdateIntervalMillis: 1500,
          },
          (status: AVPlaybackStatus) => {
            if (!status.isLoaded) {
              if ((status as any).error) {
                setUseWebFallback(true);
              }
              return;
            }
            if (status.isPlaying) {
              setMusicPlaybackFlags({ buffering: false, autoplayBlocked: false });
              const durSec = Math.round((status.durationMillis || 0) / 1000);
              if (durSec > 5 && state.current && state.current.duration_sec === 0 && reportedDurRef.current !== queueId) {
                reportedDurRef.current = queueId;
                sendMusicEvent('duration', queueId, durSec, '');
              }
            } else if (status.isBuffering) {
              setMusicPlaybackFlags({ buffering: true });
            }
            if (status.didJustFinish && reportedEndedRef.current !== queueId) {
              reportedEndedRef.current = queueId;
              setMusicPlaybackFlags({ buffering: false });
              sendMusicEvent('ended', queueId);
            }
          }
        );

        if (cancelled) {
          await sound.unloadAsync().catch(() => {});
          return;
        }
        soundRef.current = sound;
        activeNativeKeyRef.current = trackKey;
        lastNativeSeekRef.current = Date.now();
      } catch {
        if (!cancelled) {
          setUseWebFallback(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isPlaying,
    state?.current?.queue_id,
    state?.current?.video_id,
    state?.current?.audio_url,
    state?.state_version,
    effectiveMuted,
    getExpectedPos,
    sendMusicEvent,
    setMusicPlaybackFlags,
    unloadNativeSound,
  ]);

  // Keep native ExoPlayer resumed on transient audio focus recovery
  useEffect(() => {
    if (!isPlaying) return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && soundRef.current && !useWebFallback) {
        soundRef.current
          .getStatusAsync()
          .then((st) => {
            if (st.isLoaded && !st.isPlaying) {
              soundRef.current?.playAsync().catch(() => {});
            }
          })
          .catch(() => {});
      }
    });
    return () => sub.remove();
  }, [isPlaying, useWebFallback]);

  // Background poll for music state when outside chat screen (only while app active or music playing)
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
      } catch {}
    }, 6000);
    return () => clearInterval(iv);
  }, [clearMusicSession, convId, isInsideThisChat, setMusicSession, state?.bot_in_group, userId]);

  // FALLBACK ENGINE: Sync into hidden 1x1 WebView only when native audio unavailable
  useEffect(() => {
    if (!useWebFallback || !isPlaying || !state?.current) return;
    const vid = JSON.stringify(state.current.video_id);
    const qid = JSON.stringify(state.current.queue_id);
    const pos = Number(getExpectedPos().toFixed(2));
    const muted = effectiveMuted ? 'true' : 'false';
    webViewRef.current?.injectJavaScript(`window.__nuSync && window.__nuSync(${vid}, ${qid}, ${pos}, ${muted}); true;`);
  }, [useWebFallback, isPlaying, state?.current?.queue_id, state?.current?.video_id, state?.state_version, effectiveMuted, getExpectedPos]);

  // Handle manual "Aktifkan Audio" unlock tap from GroupMusicBar
  useEffect(() => {
    if (!unlockTick || !isPlaying) return;
    if (!useWebFallback && soundRef.current) {
      soundRef.current.setIsMutedAsync(effectiveMuted).catch(() => {});
      soundRef.current.playAsync().catch(() => {});
      return;
    }
    const pos = Number(getExpectedPos().toFixed(2));
    const muted = effectiveMuted ? 'true' : 'false';
    webViewRef.current?.injectJavaScript(`window.__nuUnlock && window.__nuUnlock(${pos}, ${muted}); true;`);
  }, [unlockTick, isPlaying, useWebFallback, effectiveMuted, getExpectedPos]);

  const handleWebViewMessage = useCallback(
    (ev: WebViewMessageEvent) => {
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
        const msg =
          code === 101 || code === 150
            ? 'Video dibatasi pemilik untuk pemutaran embed.'
            : code === 100
              ? 'Video tidak ditemukan.'
              : `Pemutaran YouTube gagal (kode ${code}).`;
        sendMusicEvent('error', String(data.queue_id), 0, msg);
      }
    },
    [effectiveMuted, getExpectedPos, isPlaying, sendMusicEvent, setMusicPlaybackFlags, state?.current]
  );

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
    <>
      {/* Hidden 1x1 fallback WebView ONLY mounted if native audio stream failed */}
      {useWebFallback && (
        <View pointerEvents="none" style={styles.hiddenHost}>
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
            style={{ width: 1, height: 1, opacity: 0.01 }}
          />
        </View>
      )}

      {/* Non-intrusive top-right floating music orb outside chat (zero bulky video box covering lists/tabs!) */}
      {!isInsideThisChat && (
        <View pointerEvents="box-none" style={[styles.orbWrap, { top: Math.max(58, insets.top + 54) }]}>
          {expanded ? (
            <View style={[styles.compactPill, { backgroundColor: palette.surface, borderColor: palette.violet }]}>
              <Pressable
                onPress={() => {
                  setExpanded(false);
                  router.push(`/chat/${convId}` as any);
                }}
                style={{ flex: 1, minWidth: 0, paddingRight: 4 }}
              >
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 12 }} numberOfLines={1}>
                  {state.current.title}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 10 }} numberOfLines={1}>
                  {effectiveMuted ? 'Muted · ' : ''}Ketuk ke Grup
                </Text>
              </Pressable>
              <Pressable onPress={togglePersonalMute} hitSlop={6} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
                {state.user_muted ? <VolumeX size={14} color="#F59E0B" /> : <Volume2 size={14} color={palette.text} />}
              </Pressable>
              <Pressable onPress={quickSkip} hitSlop={6} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
                <SkipForward size={14} color={palette.text} />
              </Pressable>
              <Pressable
                onPress={() => {
                  setExpanded(false);
                  clearMusicSession();
                }}
                hitSlop={6}
                style={[styles.miniBtn, { backgroundColor: palette.dangerSoft }]}
              >
                <X size={14} color={palette.danger} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setExpanded(true)}
              accessibilityLabel="Kontrol musik grup"
              style={[
                styles.orbBtn,
                { backgroundColor: palette.surface, borderColor: effectiveMuted ? palette.border : palette.mint },
              ]}
            >
              <Music2 size={17} color={effectiveMuted ? palette.muted : palette.mint} />
            </Pressable>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  hiddenHost: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0.01,
  },
  orbWrap: {
    position: 'absolute',
    right: 12,
    left: 12,
    alignItems: 'flex-end',
    zIndex: 90,
  },
  orbBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
    opacity: 0.92,
  },
  compactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 270,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 7,
  },
  miniBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
