import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ChevronDown,
  ChevronUp,
  ListMusic,
  Music2,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { GroupMusicState, GroupMusicTrack, useAppStore } from '@/store/useAppStore';
import { ThemePreference, useNuvoraTheme } from '@/theme/tokens';

export type { GroupMusicState, GroupMusicTrack };

interface Props {
  conversationId: string;
  currentUserId?: string;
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

export function GroupMusicBar({ conversationId, currentUserId, state, theme, onStateChange, onSendCommand }: Props) {
  const palette = useNuvoraTheme(theme);
  const musicReceivedAt = useAppStore((s) => s.musicReceivedAt);
  const buffering = useAppStore((s) => s.musicConvId === conversationId && s.musicBuffering);
  const autoplayBlocked = useAppStore((s) => s.musicConvId === conversationId && s.musicAutoplayBlocked);
  const triggerMusicUnlock = useAppStore((s) => s.triggerMusicUnlock);

  const [queueOpen, setQueueOpen] = useState(false);
  const [tickNow, setTickNow] = useState(Date.now());
  const [busyMute, setBusyMute] = useState(false);

  const isPlaying = state.status === 'playing' && Boolean(state.current?.video_id);
  const isMySong = Boolean(isPlaying && currentUserId && state.current?.requested_by === currentUserId);

  useEffect(() => {
    if (!isPlaying) return;
    const iv = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [isPlaying]);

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

  const confirmStopAll = () => {
    Alert.alert('Stop Semua Musik', 'Hentikan lagu aktif dan kosongkan seluruh antrean grup (!stopall)?', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Stop All', style: 'destructive', onPress: () => onSendCommand('!stopall') },
    ]);
  };

  if (!state.bot_in_group) return null;

  const baseReceived = musicReceivedAt || tickNow;
  const elapsedNow = isPlaying && state.current
    ? (() => {
        const dt = Math.max(0, (tickNow - baseReceived) / 1000);
        const raw = Number(state.current.elapsed_sec || 0) + dt;
        return state.current.duration_sec > 0 ? Math.min(raw, state.current.duration_sec) : raw;
      })()
    : 0;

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
        <View style={[styles.idleBadge, { backgroundColor: isPlaying ? palette.mintSoft : palette.violetSoft }]}>
          <Music2 size={18} color={isPlaying ? palette.mint : palette.violet} />
        </View>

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
              : 'Ketik !play <judul lagu>, !skip, atau !help di chat grup'}
          </Text>
        </View>
      </View>

      <View style={styles.ctrlRow}>
        {autoplayBlocked && isPlaying && (
          <Pressable onPress={triggerMusicUnlock} style={[styles.chip, { backgroundColor: palette.violet }]}>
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

        {isPlaying && (
          <Pressable
            onPress={() => onSendCommand('!skip')}
            style={[styles.chip, { backgroundColor: palette.elevated, borderColor: palette.border, borderWidth: 1 }]}
          >
            <SkipForward size={13} color={palette.text} />
            <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Skip</Text>
          </Pressable>
        )}

        {isMySong && (
          <Pressable
            onPress={() => onSendCommand('!stop')}
            style={[styles.chip, { backgroundColor: palette.violetSoft, borderColor: palette.violet, borderWidth: 1 }]}
          >
            <Square size={11} color={palette.violet} fill={palette.violet} />
            <Text style={{ color: palette.violet, fontSize: 11, fontWeight: '800' }}>Stop</Text>
          </Pressable>
        )}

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
          <Pressable onPress={confirmStopAll} style={[styles.chip, { backgroundColor: palette.dangerSoft }]}>
            <Square size={11} color={palette.danger} fill={palette.danger} />
            <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '800' }}>Stop All</Text>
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
  idleBadge: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ctrlRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  queueBox: { borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  qItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 6, borderBottomWidth: 1 },
});
