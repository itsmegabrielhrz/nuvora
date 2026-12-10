import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
import { Camera } from 'expo-camera';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Phone, PhoneOff, Video } from 'lucide-react-native';
import { apiRequest, getApiBaseUrl, getSiteOrigin, getStoredToken } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { startBackgroundKeepAlive, stopBackgroundKeepAlive } from '@/services/backgroundKeepAlive';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

function formatDur(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Self-contained Chromium WebRTC PeerConnection engine running inside the app's WebView.
 * Fully interoperable with Browser calls.js (same /calls/{id}/signal & /signals contract)
 * with ICE candidate buffering before setRemoteDescription, dedicated audio playback,
 * ICE restart reconnect, and visibility spoofing so backgrounding NEVER pauses call audio.
 */
function buildCallWebRtcHtml(cfg: {
  apiBase: string;
  token: string;
  callId: string;
  isCaller: boolean;
  isVideo: boolean;
  iceServers: any[];
}): string {
  const safeCfg = JSON.stringify(cfg).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;background:#0B0E1A;overflow:hidden;}
  #remoteVideo{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;display:none;background:#0B0E1A;}
  #localVideo{position:fixed;top:14px;right:14px;width:104px;height:146px;object-fit:cover;border-radius:14px;border:2px solid rgba(255,255,255,0.45);background:#000;display:none;z-index:5;}
</style>
<script>
  try {
    Object.defineProperty(document, 'hidden', { configurable: true, get: function(){ return false; } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: function(){ return 'visible'; } });
    window.addEventListener('visibilitychange', function(e){ e.stopImmediatePropagation(); }, true);
    document.addEventListener('visibilitychange', function(e){ e.stopImmediatePropagation(); }, true);
    window.addEventListener('pagehide', function(e){ e.stopImmediatePropagation(); }, true);
  } catch(e){}
</script>
</head>
<body>
  <video id="remoteVideo" autoplay muted playsinline></video>
  <audio id="remoteAudio" autoplay playsinline></audio>
  <video id="localVideo" autoplay muted playsinline></video>
<script>
(function(){
  var CFG = ${safeCfg};
  var pc = null, localStream = null, remoteStream = null;
  var pollTimer = null, polling = false, pollFails = 0;
  var lastSignalTime = '', seenIds = {}, pendingIce = [];
  var facingMode = 'user', muted = false, camOff = false, reconnects = 0, closed = false;

  function post(obj){ try { window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch(e){} }

  async function api(path, method, body){
    var opts = {
      method: method || 'GET',
      headers: { 'Accept': 'application/json', 'Authorization': 'Bearer ' + CFG.token }
    };
    if (method && method !== 'GET') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body || {});
    }
    var res = await fetch(CFG.apiBase + path, opts);
    return await res.json().catch(function(){ return { ok: false }; });
  }

  function playRemote(){
    var ra = document.getElementById('remoteAudio');
    var rv = document.getElementById('remoteVideo');
    if (ra && ra.srcObject) {
      ra.muted = false;
      ra.volume = 1.0;
      ra.play().catch(function(){});
    }
    if (rv && rv.srcObject && rv.style.display !== 'none') {
      rv.muted = true;
      rv.play().catch(function(){});
    }
  }

  async function flushIce(){
    if (!pc || !pc.remoteDescription || !pendingIce.length) return;
    var q = pendingIce.slice();
    pendingIce = [];
    for (var i = 0; i < q.length; i++) {
      try { await pc.addIceCandidate(new RTCIceCandidate(q[i])); } catch(e){}
    }
  }

  async function attemptReconnect(){
    if (closed || !pc) return;
    if (reconnects >= 3) {
      post({ type: 'error', message: 'Koneksi panggilan terputus.' });
      return;
    }
    reconnects++;
    post({ type: 'reconnecting', attempt: reconnects });
    try {
      if (typeof pc.restartIce === 'function') pc.restartIce();
      if (CFG.isCaller) {
        var offer = await pc.createOffer({ iceRestart: true, offerToReceiveAudio: true, offerToReceiveVideo: CFG.isVideo });
        await pc.setLocalDescription(offer);
        await api('/calls/' + CFG.callId + '/signal', 'POST', { signal_type: 'offer', payload: { type: offer.type, sdp: offer.sdp } });
      }
    } catch(e){}
  }

  async function pollSignals(){
    if (closed || !pc || polling) return;
    polling = true;
    try {
      var qs = lastSignalTime ? ('?after=' + encodeURIComponent(lastSignalTime)) : '';
      var data = await api('/calls/' + CFG.callId + '/signals' + qs, 'GET');
      if (!data || !data.ok) {
        pollFails++;
        if (pollFails >= 4) post({ type: 'reconnecting', attempt: pollFails });
        if (pollFails >= 12) post({ type: 'ended', status: 'network_error' });
        return;
      }
      pollFails = 0;
      if (data.call) {
        post({ type: 'call_status', call: data.call });
        if (['ended','declined','missed','busy'].indexOf(data.call.status) !== -1) {
          cleanup();
          post({ type: 'ended', status: data.call.status });
          return;
        }
      }
      var list = data.signals || [];
      for (var i = 0; i < list.length; i++) {
        var sig = list[i];
        if (!sig || !sig.id || seenIds[sig.id]) continue;
        seenIds[sig.id] = true;
        if (sig.created_at) lastSignalTime = sig.created_at;

        if (sig.signal_type === 'offer' && sig.payload) {
          await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
          await flushIce();
          var ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          await api('/calls/' + CFG.callId + '/signal', 'POST', { signal_type: 'answer', payload: { type: ans.type, sdp: ans.sdp } });
        } else if (sig.signal_type === 'answer' && sig.payload) {
          if (pc.signalingState !== 'stable') {
            await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
            await flushIce();
          }
        } else if (sig.signal_type === 'ice' && sig.payload) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try { await pc.addIceCandidate(new RTCIceCandidate(sig.payload)); } catch(e){}
          } else {
            pendingIce.push(sig.payload);
          }
        } else if (sig.signal_type === 'hangup') {
          cleanup();
          post({ type: 'ended', status: 'ended' });
          return;
        }
      }
    } catch(e) {
      pollFails++;
      if (pollFails >= 4) post({ type: 'reconnecting', attempt: pollFails });
    } finally {
      polling = false;
    }
  }

  function cleanup(){
    closed = true;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (pc) { try { pc.close(); } catch(e){} pc = null; }
    if (localStream) { localStream.getTracks().forEach(function(t){ try { t.stop(); } catch(e){} }); localStream = null; }
  }

  window.__nuCallCmd = async function(cmd, payload){
    if (cmd === 'mute') {
      muted = !!(payload && payload.muted);
      if (localStream) localStream.getAudioTracks().forEach(function(t){ t.enabled = !muted; });
      api('/calls/' + CFG.callId + '/signal', 'POST', { signal_type: 'mute', payload: { muted: muted } }).catch(function(){});
    } else if (cmd === 'camera') {
      camOff = !!(payload && payload.off);
      if (localStream) localStream.getVideoTracks().forEach(function(t){ t.enabled = !camOff; });
      api('/calls/' + CFG.callId + '/signal', 'POST', { signal_type: 'camera', payload: { off: camOff } }).catch(function(){});
    } else if (cmd === 'switch_camera' && CFG.isVideo && localStream && pc) {
      facingMode = facingMode === 'user' ? 'environment' : 'user';
      try {
        var ns = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facingMode }, audio: false });
        var nt = ns.getVideoTracks()[0];
        if (nt) {
          nt.enabled = !camOff;
          var sender = pc.getSenders().find(function(s){ return s.track && s.track.kind === 'video'; });
          if (sender) await sender.replaceTrack(nt);
          localStream.getVideoTracks().forEach(function(t){ t.stop(); localStream.removeTrack(t); });
          localStream.addTrack(nt);
          var lv = document.getElementById('localVideo');
          if (lv) lv.srcObject = localStream;
        }
      } catch(e) {
        facingMode = facingMode === 'user' ? 'environment' : 'user';
      }
    } else if (cmd === 'play') {
      playRemote();
    } else if (cmd === 'cleanup') {
      cleanup();
    }
  };

  async function boot(){
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      post({ type: 'error', message: 'Perangkat tidak mendukung WebRTC media capture.' });
      return;
    }
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: CFG.isVideo ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false
      });
    } catch(err) {
      post({ type: 'error', message: 'Gagal mengakses mikrofon/kamera: ' + (err && err.message || 'izin ditolak') });
      return;
    }

    if (CFG.isVideo) {
      var lv = document.getElementById('localVideo');
      if (lv) { lv.srcObject = localStream; lv.style.display = 'block'; lv.play().catch(function(){}); }
    }

    var iceList = (CFG.iceServers && CFG.iceServers.length) ? CFG.iceServers : [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ];
    pc = new RTCPeerConnection({ iceServers: iceList });
    remoteStream = new MediaStream();
    localStream.getTracks().forEach(function(tr){ pc.addTrack(tr, localStream); });

    pc.onicecandidate = function(ev){
      if (ev.candidate && !closed) {
        api('/calls/' + CFG.callId + '/signal', 'POST', { signal_type: 'ice', payload: ev.candidate.toJSON() }).catch(function(){});
      }
    };

    pc.ontrack = function(ev){
      var tracks = (ev.streams && ev.streams[0]) ? ev.streams[0].getTracks() : [ev.track];
      for (var i = 0; i < tracks.length; i++) {
        var tr = tracks[i];
        if (tr && !remoteStream.getTracks().some(function(x){ return x.id === tr.id; })) {
          remoteStream.addTrack(tr);
        }
      }
      var ra = document.getElementById('remoteAudio');
      if (ra && ra.srcObject !== remoteStream) ra.srcObject = remoteStream;
      if (CFG.isVideo && remoteStream.getVideoTracks().length > 0) {
        var rv = document.getElementById('remoteVideo');
        if (rv) {
          if (rv.srcObject !== remoteStream) rv.srcObject = remoteStream;
          rv.style.display = 'block';
        }
      }
      playRemote();
      post({ type: 'connected', hasVideo: remoteStream.getVideoTracks().length > 0 });
    };

    pc.oniceconnectionstatechange = function(){
      if (!pc || closed) return;
      var st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        reconnects = 0;
        playRemote();
        post({ type: 'connected', hasVideo: remoteStream && remoteStream.getVideoTracks().length > 0 });
      } else if (st === 'disconnected' || st === 'failed') {
        attemptReconnect();
      }
    };

    if (CFG.isCaller) {
      var offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: CFG.isVideo });
      await pc.setLocalDescription(offer);
      await api('/calls/' + CFG.callId + '/signal', 'POST', { signal_type: 'offer', payload: { type: offer.type, sdp: offer.sdp } });
    }

    post({ type: 'ready' });
    pollSignals();
    pollTimer = setInterval(pollSignals, 900);
  }

  boot();
})();
</script>
</body>
</html>`;
}

/**
 * Root-level persistent WebRTC Call Host & Incoming Call Ringer (mounted once in app/_layout.tsx).
 * - Immediately catches incoming calls from Browser OR Mobile App so targets answer natively in-app.
 * - Keeps active WebRTC audio/video connected even when navigating screens or switching to another app
 *   via Android Foreground Service (NuvoraKeepAliveService) + root-mounted WebView.
 */
export function GlobalCallHost() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const theme = useAppStore((s) => s.theme);
  const activeCallId = useAppStore((s) => s.activeCallId);
  const activeCall = useAppStore((s) => s.activeCall);
  const activeCallRole = useAppStore((s) => s.activeCallRole);
  const activeCallIceServers = useAppStore((s) => s.activeCallIceServers);
  const activeCallConnected = useAppStore((s) => s.activeCallConnected);
  const activeCallElapsed = useAppStore((s) => s.activeCallElapsed);
  const activeCallSpeaker = useAppStore((s) => s.activeCallSpeaker);
  const activeCallCommand = useAppStore((s) => s.activeCallCommand);
  const incomingCall = useAppStore((s) => s.incomingCall);

  const setActiveCallSession = useAppStore((s) => s.setActiveCallSession);
  const patchActiveCallMeta = useAppStore((s) => s.patchActiveCallMeta);
  const clearActiveCall = useAppStore((s) => s.clearActiveCall);
  const setIncomingCall = useAppStore((s) => s.setIncomingCall);

  const palette = useNuvoraTheme(theme);
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const webViewRef = useRef<WebView>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [answeringRing, setAnsweringRing] = useState(false);

  const isOnCallScreen = Boolean(activeCallId && pathname === `/call/${activeCallId}`);

  // Load auth token whenever a call becomes active
  useEffect(() => {
    if (!activeCallId) {
      setAuthToken(null);
      return;
    }
    let alive = true;
    getStoredToken().then((tk) => {
      if (alive) setAuthToken(tk);
    });
    return () => {
      alive = false;
    };
  }, [activeCallId]);

  // Configure native background audio & Android Foreground Service while a call is active
  useEffect(() => {
    if (!activeCallId || !activeCall) {
      stopBackgroundKeepAlive('call');
      return;
    }
    const isCallee = activeCallRole === 'callee';
    const peerName = isCallee
      ? activeCall.caller_name || activeCall.caller_username || 'Pengguna'
      : activeCall.callee_name || activeCall.callee_username || 'Pengguna';
    const kind = activeCall.call_type === 'video' ? 'Video Call' : 'Audio Call';

    startBackgroundKeepAlive('call', `${kind} · ${peerName}`, 'Panggilan aktif — ketuk untuk kembali');

    Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      interruptionModeIOS: InterruptionModeIOS.DoNotMix,
      interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
      shouldDuckAndroid: false,
      playThroughEarpieceAndroid: !activeCallSpeaker,
    }).catch(() => {});

    return () => {
      // Only stop foreground service if call itself cleared (handled when activeCallId becomes null)
    };
  }, [activeCallId, activeCall?.call_type, activeCall?.caller_name, activeCall?.callee_name, activeCallRole, activeCallSpeaker]);

  // Active call elapsed timer (keeps ticking accurately even when minimized)
  useEffect(() => {
    if (!activeCallId || (!activeCallConnected && activeCall?.status !== 'active')) return;
    const iv = setInterval(() => {
      const cur = useAppStore.getState().activeCallElapsed;
      patchActiveCallMeta({ activeCallElapsed: cur + 1 });
    }, 1000);
    return () => clearInterval(iv);
  }, [activeCallId, activeCallConnected, activeCall?.status, patchActiveCallMeta]);

  // Forward JS commands (mute / camera / switch_camera / cleanup) into embedded WebRTC engine
  useEffect(() => {
    if (!activeCallCommand || !activeCallId) return;
    const cmdStr = JSON.stringify(activeCallCommand.type);
    const payStr = JSON.stringify(activeCallCommand.payload || {});
    webViewRef.current?.injectJavaScript(`window.__nuCallCmd && window.__nuCallCmd(${cmdStr}, ${payStr}); true;`);
  }, [activeCallCommand, activeCallId]);

  // Poll for incoming calls every 3s in foreground + immediate trigger on push notification
  const pollIncoming = useCallback(async () => {
    const st = useAppStore.getState();
    if (!st.user?.id || st.activeCallId || AppState.currentState !== 'active') return;
    try {
      const res = await apiRequest<{ ok?: boolean; call?: any }>('/calls/incoming', { fresh: true, timeoutMs: 7000 });
      const latest = useAppStore.getState();
      if (latest.activeCallId) return;
      if (res?.ok && res.call && res.call.status === 'ringing') {
        if (latest.incomingCall?.id !== res.call.id) {
          setIncomingCall(res.call);
        }
      } else if (latest.incomingCall) {
        setIncomingCall(null);
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [setIncomingCall]);

  useEffect(() => {
    if (!userId) {
      setIncomingCall(null);
      return;
    }
    const timer = setInterval(pollIncoming, 3000);
    const notifSub = Notifications.addNotificationReceivedListener((notif) => {
      const cat = String(notif.request.content.data?.category || '');
      if (cat === 'call') {
        pollIncoming();
      }
    });
    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') pollIncoming();
    });
    return () => {
      clearInterval(timer);
      notifSub.remove();
      appSub.remove();
    };
  }, [userId, pollIncoming, setIncomingCall]);

  // Vibrate gently while incoming call banner is visible
  useEffect(() => {
    if (!incomingCall || activeCallId) {
      Vibration.cancel();
      return;
    }
    Vibration.vibrate([0, 450, 350, 450], true);
    return () => Vibration.cancel();
  }, [incomingCall?.id, activeCallId]);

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

  const acceptIncomingRing = useCallback(async () => {
    if (!incomingCall || answeringRing) return;
    setAnsweringRing(true);
    Vibration.cancel();
    try {
      const okPerm = await requestMediaPermissions(incomingCall.call_type === 'video');
      if (!okPerm) {
        setAnsweringRing(false);
        return;
      }
      const res = await apiRequest<{ call: any; ice_servers?: any[] }>(`/calls/${incomingCall.id}/answer`, { method: 'POST' });
      if (res?.call) {
        setActiveCallSession(res.call, 'callee', res.ice_servers || []);
        router.push(`/call/${res.call.id}` as any);
      } else {
        setIncomingCall(null);
      }
    } catch (err: any) {
      Alert.alert('Gagal Menerima Panggilan', err?.message || 'Panggilan sudah berakhir.');
      setIncomingCall(null);
    } finally {
      setAnsweringRing(false);
    }
  }, [incomingCall, answeringRing, requestMediaPermissions, setActiveCallSession, setIncomingCall, router]);

  const declineIncomingRing = useCallback(async () => {
    if (!incomingCall) return;
    const cid = incomingCall.id;
    Vibration.cancel();
    setIncomingCall(null);
    try {
      await apiRequest(`/calls/${cid}/decline`, { method: 'POST' });
    } catch {}
  }, [incomingCall, setIncomingCall]);

  const rtcHtml = useMemo(() => {
    if (!activeCallId || !activeCall || !authToken || !activeCallRole) return null;
    return buildCallWebRtcHtml({
      apiBase: getApiBaseUrl(),
      token: authToken,
      callId: activeCallId,
      isCaller: activeCallRole === 'caller',
      isVideo: activeCall.call_type === 'video',
      iceServers: activeCallIceServers || [],
    });
  }, [activeCallId, activeCall?.call_type, authToken, activeCallRole, activeCallIceServers]);

  const handleRtcMessage = useCallback(
    (ev: WebViewMessageEvent) => {
      let data: any = null;
      try {
        data = JSON.parse(ev.nativeEvent.data);
      } catch {
        return;
      }
      if (!data || !data.type) return;

      if (data.type === 'connected') {
        patchActiveCallMeta({
          activeCallConnected: true,
          activeCallReconnecting: false,
          activeCallNetworkError: null,
        });
      } else if (data.type === 'reconnecting') {
        patchActiveCallMeta({
          activeCallReconnecting: true,
          activeCallNetworkError: 'Jaringan terganggu, mencoba menyambung ulang...',
        });
      } else if (data.type === 'call_status' && data.call) {
        patchActiveCallMeta({ activeCall: data.call });
      } else if (data.type === 'error') {
        patchActiveCallMeta({
          activeCallNetworkError: String(data.message || 'Gagal menghubungkan media panggilan.'),
        });
      } else if (data.type === 'ended') {
        const wasOnCall = pathname === `/call/${activeCallId}`;
        clearActiveCall();
        stopBackgroundKeepAlive('call');
        if (wasOnCall && router.canGoBack()) {
          router.back();
        }
      }
    },
    [activeCallId, clearActiveCall, patchActiveCallMeta, pathname, router]
  );

  const peerName = activeCall
    ? activeCallRole === 'callee'
      ? activeCall.caller_name || activeCall.caller_username || 'Pengguna'
      : activeCall.callee_name || activeCall.callee_username || 'Pengguna'
    : '';

  return (
    <>
      {/* Persistent embedded WebRTC engine — NEVER unmounts while call is active! */}
      {rtcHtml ? (
        <View
          pointerEvents="none"
          style={
            isOnCallScreen && activeCall?.call_type === 'video'
              ? [
                  styles.fullVideoLayer,
                  { top: insets.top + 62, bottom: insets.bottom + 116 },
                ]
              : styles.hiddenEngineLayer
          }
        >
          <WebView
            key={activeCallId}
            ref={webViewRef}
            source={{ html: rtcHtml, baseUrl: getSiteOrigin() }}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grant"
            mixedContentMode="compatibility"
            scrollEnabled={false}
            onMessage={handleRtcMessage}
            style={{ flex: 1, backgroundColor: '#0B0E1A' }}
          />
        </View>
      ) : null}

      {/* Floating active-call return pill when user minimizes call or navigates elsewhere inside NUVORA */}
      {activeCallId && activeCall && !isOnCallScreen ? (
        <View pointerEvents="box-none" style={[styles.floatingCallWrap, { top: Math.max(54, insets.top + 8) }]}>
          <Pressable
            onPress={() => router.push(`/call/${activeCallId}` as any)}
            style={styles.activeCallPill}
            accessibilityLabel="Kembali ke panggilan aktif"
          >
            <View style={styles.liveDot} />
            <Text style={styles.activePillText} numberOfLines={1}>
              {peerName} · {activeCallConnected || activeCall.status === 'active' ? formatDur(activeCallElapsed) : 'Memanggil...'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* High-priority In-App Incoming Call Ring Banner (catches calls from Browser OR Mobile App instantly) */}
      {incomingCall && !activeCallId && pathname !== `/call/${incomingCall.id}` ? (
        <View pointerEvents="box-none" style={[styles.incomingWrap, { top: Math.max(46, insets.top + 10) }]}>
          <View style={[styles.incomingCard, { backgroundColor: '#121626', borderColor: palette.mint }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar uri={incomingCall.caller_avatar} name={incomingCall.caller_name || 'N'} size={48} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  {incomingCall.call_type === 'video' ? (
                    <Video size={13} color={palette.mint} />
                  ) : (
                    <Phone size={13} color={palette.mint} />
                  )}
                  <Text style={{ color: palette.mint, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 }}>
                    {incomingCall.call_type === 'video' ? 'VIDEO CALL MASUK' : 'AUDIO CALL MASUK'}
                  </Text>
                </View>
                <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginTop: 2 }} numberOfLines={1}>
                  {incomingCall.caller_name || incomingCall.caller_username || 'Pengguna'}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Pressable
                onPress={declineIncomingRing}
                disabled={answeringRing}
                style={[styles.ringActionBtn, { backgroundColor: '#EF4444' }]}
              >
                <PhoneOff size={17} color="#FFF" />
                <Text style={styles.ringActionTxt}>Tolak</Text>
              </Pressable>
              <Pressable
                onPress={acceptIncomingRing}
                disabled={answeringRing}
                style={[styles.ringActionBtn, { backgroundColor: '#22C55E' }]}
              >
                <Phone size={17} color="#FFF" />
                <Text style={styles.ringActionTxt}>{answeringRing ? 'Menyambung...' : 'Angkat'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fullVideoLayer: {
    position: 'absolute',
    left: 10,
    right: 10,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    zIndex: 40,
  },
  hiddenEngineLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0.01,
    zIndex: -1,
  },
  floatingCallWrap: {
    position: 'absolute',
    left: 12,
    right: 60,
    zIndex: 95,
    alignItems: 'flex-start',
  },
  activeCallPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: '#16A34A',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DCFCE7',
  },
  activePillText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12.5,
    maxWidth: 220,
  },
  incomingWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 120,
  },
  incomingCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  ringActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: Radius.pill,
  },
  ringActionTxt: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
});
