import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Camera, Gamepad2, Radio, RefreshCw, Users } from 'lucide-react-native';
import { apiRequest, resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function LiveStudioHubScreen() {
  const { theme } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [modeTab, setModeTab] = useState<'camera' | 'gaming'>('camera');
  const [streams, setStreams] = useState<any[]>([]);
  const [games, setGames] = useState<string[]>([
    'Mobile Legends: Bang Bang',
    'PUBG Mobile',
    'Free Fire',
    'Valorant',
    'Genshin Impact',
    'Honor of Kings',
    'Minecraft',
    'Roblox',
  ]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  // Camera Live Form
  const [title, setTitle] = useState('');
  const [facing, setFacing] = useState<'front' | 'back'>('front');

  // Game Live Form
  const [selectedGame, setSelectedGame] = useState('Mobile Legends: Bang Bang');
  const [embedUrl, setEmbedUrl] = useState('');
  const [showGameBadge, setShowGameBadge] = useState(true);
  const [showFpsBadge, setShowFpsBadge] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ streams: any[]; popular_games?: string[] }>('/live');
      setStreams(res.streams || []);
      if (res.popular_games && res.popular_games.length > 0) {
        setGames(res.popular_games);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startLive = async () => {
    setStarting(true);
    try {
      const payload =
        modeTab === 'camera'
          ? {
              title: title.trim() || 'NUVORA Live Camera',
              category: 'camera',
              stream_mode: 'camera',
              camera_facing: facing,
            }
          : {
              title: title.trim() || `Live Gaming: ${selectedGame}`,
              category: 'gaming',
              game_title: selectedGame,
              stream_mode: embedUrl.trim() ? 'external_embed' : 'rtmp_bridge',
              embed_url: embedUrl.trim(),
              overlay_config: {
                show_game_badge: showGameBadge,
                show_fps_badge: showFpsBadge,
                quality_label: '1080p60',
                alert_ticker: true,
              },
            };

      const res = await apiRequest<{ stream: any }>('/live/start', { method: 'POST', body: payload });
      if (res.stream?.id) {
        router.push(`/live/${res.stream.id}`);
      }
    } catch (err: any) {
      Alert.alert('Live Error', err?.message || 'Unable to start live stream.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.violet} />}
    >
      {/* Go Live Studio Card */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          <Pressable
            onPress={() => setModeTab('camera')}
            style={[
              styles.tabBtn,
              {
                flex: 1,
                backgroundColor: modeTab === 'camera' ? palette.violet : palette.elevated,
              },
            ]}
          >
            <Camera size={16} color={modeTab === 'camera' ? '#FFF' : palette.text} />
            <Text style={{ color: modeTab === 'camera' ? '#FFF' : palette.text, fontWeight: '700', fontSize: 13 }}>
              Live Kamera
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setModeTab('gaming')}
            style={[
              styles.tabBtn,
              {
                flex: 1,
                backgroundColor: modeTab === 'gaming' ? palette.violet : palette.elevated,
              },
            ]}
          >
            <Gamepad2 size={16} color={modeTab === 'gaming' ? '#FFF' : palette.text} />
            <Text style={{ color: modeTab === 'gaming' ? '#FFF' : palette.text, fontWeight: '700', fontSize: 13 }}>
              Live Game
            </Text>
          </Pressable>
        </View>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={modeTab === 'camera' ? 'Judul live kamera kamu...' : 'Judul live game (contoh: Push Rank Mythic!)'}
          placeholderTextColor={palette.muted}
          style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
        />

        {modeTab === 'camera' ? (
          <View style={{ marginTop: 12 }}>
            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>
              Kamera Awal (bisa diganti Depan / Belakang kapan saja saat Live)
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => setFacing('front')}
                style={[
                  styles.chip,
                  {
                    backgroundColor: facing === 'front' ? palette.violetSoft : palette.elevated,
                    borderColor: facing === 'front' ? palette.violet : palette.border,
                  },
                ]}
              >
                <RefreshCw size={14} color={facing === 'front' ? palette.violet : palette.muted} />
                <Text style={{ color: facing === 'front' ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>
                  Kamera Depan
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setFacing('back')}
                style={[
                  styles.chip,
                  {
                    backgroundColor: facing === 'back' ? palette.violetSoft : palette.elevated,
                    borderColor: facing === 'back' ? palette.violet : palette.border,
                  },
                ]}
              >
                <RefreshCw size={14} color={facing === 'back' ? palette.violet : palette.muted} />
                <Text style={{ color: facing === 'back' ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>
                  Kamera Belakang
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ marginTop: 12 }}>
            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>Pilih Game</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {games.map((g) => (
                <Pressable
                  key={g}
                  onPress={() => setSelectedGame(g)}
                  style={[
                    styles.chip,
                    {
                      marginRight: 8,
                      backgroundColor: selectedGame === g ? palette.violetSoft : palette.elevated,
                      borderColor: selectedGame === g ? palette.violet : palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: selectedGame === g ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>
                    {g}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>
              Link Stream Game (Opsional: YouTube Live / Twitch / Kick / PRISM / Turnip)
            </Text>
            <TextInput
              value={embedUrl}
              onChangeText={setEmbedUrl}
              autoCapitalize="none"
              placeholder="https://youtube.com/live/... atau https://twitch.tv/..."
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
            />
            <Text style={{ color: palette.muted, fontSize: 11, marginTop: 6, lineHeight: 16 }}>
              Tips Android Gaming: Jalankan PRISM Live / Turnip / YouTube Live untuk menangkap layar game HP, lalu tempel URL live di atas agar langsung terhubung ke NUVORA Live Chat &amp; HUD!
            </Text>

            <View style={{ marginTop: 12, gap: 8 }}>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.text, fontSize: 13, fontWeight: '600' }}>Tampilkan Badge Nama Game</Text>
                <Switch value={showGameBadge} onValueChange={setShowGameBadge} trackColor={{ true: palette.violet }} />
              </View>
              <View style={styles.switchRow}>
                <Text style={{ color: palette.text, fontSize: 13, fontWeight: '600' }}>Tampilkan Badge 1080p 60FPS</Text>
                <Switch value={showFpsBadge} onValueChange={setShowFpsBadge} trackColor={{ true: palette.violet }} />
              </View>
            </View>
          </View>
        )}

        <Pressable
          onPress={startLive}
          disabled={starting}
          style={[styles.goLiveBtn, { backgroundColor: modeTab === 'camera' ? palette.danger : palette.violet, opacity: starting ? 0.6 : 1 }]}
        >
          <Radio size={18} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>
            {starting ? 'Menyiapkan Studio...' : modeTab === 'camera' ? 'Mulai Live Kamera' : 'Buka Game Live Studio'}
          </Text>
        </Pressable>
      </View>

      {/* Active Streams List */}
      <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16, marginBottom: 10 }}>
        Sedang Live Sekarang ({streams.length})
      </Text>

      {loading ? (
        <ActivityIndicator color={palette.violet} style={{ marginTop: 20 }} />
      ) : streams.length === 0 ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, alignItems: 'center', padding: 26 }]}>
          <Radio size={34} color={palette.muted} />
          <Text style={{ color: palette.muted, marginTop: 8, textAlign: 'center' }}>
            Belum ada yang live saat ini. Mulai siaran pertama di NUVORA!
          </Text>
        </View>
      ) : (
        streams.map((st) => {
          const snap = resolveMediaUrl(st.snapshot_url);
          return (
            <Pressable
              key={st.id}
              onPress={() => router.push(`/live/${st.id}`)}
              style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, padding: 0, overflow: 'hidden' }]}
            >
              <View style={styles.thumbBox}>
                {snap ? (
                  <Image source={{ uri: snap }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                ) : (
                  <View style={{ alignItems: 'center', justifyContent: 'center' }}>
                    {st.category === 'gaming' ? <Gamepad2 size={42} color={palette.violet} /> : <Radio size={42} color={palette.danger} />}
                  </View>
                )}
                <View style={styles.liveTag}>
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>LIVE</Text>
                </View>
                <View style={styles.viewerTag}>
                  <Users size={12} color="#FFF" />
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 11 }}>{st.viewer_count}</Text>
                </View>
                {st.game_title ? (
                  <View style={styles.gameTag}>
                    <Text style={{ color: '#11131B', fontWeight: '800', fontSize: 11 }}>{st.game_title}</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
                <Avatar uri={st.avatar_url} name={st.display_name} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
                    {st.title}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>
                    @{st.username} · {st.category}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 15, marginBottom: 14 },
  tabBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: Radius.md },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goLiveBtn: { marginTop: 16, paddingVertical: 14, borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  thumbBox: { height: 155, backgroundColor: '#0A0C14', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  liveTag: { position: 'absolute', top: 10, left: 10, backgroundColor: '#EF4444', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99 },
  viewerTag: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(17,19,27,0.8)', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99 },
  gameTag: { position: 'absolute', bottom: 10, left: 10, backgroundColor: '#48D9C1', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99 },
});
