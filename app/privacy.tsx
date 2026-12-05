import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function PrivacyCenterScreen() {
  const { theme, refreshMe } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profileVis, setProfileVis] = useState<'public' | 'friends' | 'private'>('public');
  const [closeFriendReq, setCloseFriendReq] = useState(false);
  const [allowFollowers, setAllowFollowers] = useState(false);
  const [msgPolicy, setMsgPolicy] = useState<'everyone' | 'friends' | 'nobody'>('everyone');
  const [showOnline, setShowOnline] = useState(true);
  const [showLikes, setShowLikes] = useState(true);
  const [saveMemory, setSaveMemory] = useState(true);
  const [blocked, setBlocked] = useState<any[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ settings: any; blocked: any[] }>('/settings');
      const s = res.settings || {};
      setProfileVis(s.profile_visibility || 'public');
      setCloseFriendReq(s.friend_request_policy === 'nobody');
      setAllowFollowers(Boolean(Number(s.allow_followers ?? 0)));
      setMsgPolicy(s.message_policy || 'everyone');
      setShowOnline(Boolean(Number(s.show_online_status ?? 1)));
      setShowLikes(Boolean(Number(s.show_likes_tab ?? 1)));
      setSaveMemory(Boolean(Number(s.save_memory_lane ?? 1)));
      setBlocked(res.blocked || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const savePrivacy = async () => {
    setSaving(true);
    try {
      await apiRequest('/settings', {
        method: 'POST',
        body: {
          profile_visibility: profileVis,
          friend_request_policy: closeFriendReq ? 'nobody' : 'everyone',
          allow_followers: allowFollowers ? 1 : 0,
          message_policy: msgPolicy,
          show_online_status: showOnline ? 1 : 0,
          show_likes_tab: showLikes ? 1 : 0,
          save_memory_lane: saveMemory ? 1 : 0,
        },
      });
      await refreshMe();
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    } finally {
      setSaving(false);
    }
  };

  const unblock = async (uid: string) => {
    await apiRequest('/block', { method: 'POST', body: { user_id: uid, unblock: true } });
    load();
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 15 }}>Tutup Permintaan Pertemanan</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Orang lain tidak bisa mengirim permintaan pertemanan ke akun Anda</Text>
          </View>
          <Switch value={closeFriendReq} onValueChange={setCloseFriendReq} trackColor={{ true: palette.violet }} />
        </View>

        <View style={[styles.switchRow, { marginTop: 14 }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 15 }}>Aktifkan Fitur Pengikut (Follower)</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Tampilkan tombol Ikuti / Batal Mengikuti di profil Anda seperti Facebook</Text>
          </View>
          <Switch value={allowFollowers} onValueChange={setAllowFollowers} trackColor={{ true: palette.violet }} />
        </View>

        <Text style={[styles.label, { color: palette.text, marginTop: 16 }]}>Visibilitas Profil</Text>
        <View style={styles.chipRow}>
          {(['public', 'friends', 'private'] as const).map((v) => (
            <Pressable
              key={v}
              onPress={() => setProfileVis(v)}
              style={[styles.chip, { backgroundColor: profileVis === v ? palette.violetSoft : palette.elevated, borderColor: profileVis === v ? palette.violet : palette.border }]}
            >
              <Text style={{ color: profileVis === v ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{v.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: palette.text, marginTop: 16 }]}>Siapa yang Bisa Mengirim Pesan (DM)</Text>
        <View style={styles.chipRow}>
          {([
            ['everyone', 'Semua'],
            ['friends', 'Teman Saja'],
            ['nobody', 'Tutup DM'],
          ] as const).map(([v, lbl]) => (
            <Pressable
              key={v}
              onPress={() => setMsgPolicy(v)}
              style={[styles.chip, { backgroundColor: msgPolicy === v ? palette.violetSoft : palette.elevated, borderColor: msgPolicy === v ? palette.violet : palette.border }]}
            >
              <Text style={{ color: msgPolicy === v ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{lbl}</Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.switchRow, { marginTop: 16 }]}>
          <Text style={{ color: palette.text, fontWeight: '600', flex: 1 }}>Tampilkan Status Online</Text>
          <Switch value={showOnline} onValueChange={setShowOnline} trackColor={{ true: palette.mint }} />
        </View>
        <View style={[styles.switchRow, { marginTop: 12 }]}>
          <Text style={{ color: palette.text, fontWeight: '600', flex: 1 }}>Tampilkan Tab Likes di Profil</Text>
          <Switch value={showLikes} onValueChange={setShowLikes} trackColor={{ true: palette.mint }} />
        </View>
        <View style={[styles.switchRow, { marginTop: 12 }]}>
          <Text style={{ color: palette.text, fontWeight: '600', flex: 1 }}>Simpan Story ke Memory Lane</Text>
          <Switch value={saveMemory} onValueChange={setSaveMemory} trackColor={{ true: palette.mint }} />
        </View>

        <Pressable onPress={savePrivacy} disabled={saving} style={[styles.btn, { backgroundColor: palette.violet }]}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Privasi'}</Text>
        </Pressable>
      </View>

      {blocked.length > 0 && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Akun yang Diblokir ({blocked.length})</Text>
          {blocked.map((b) => (
            <View key={b.user_id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 }}>
              <Text style={{ color: palette.text }}>{b.display_name} (@{b.username})</Text>
              <Pressable onPress={() => unblock(b.user_id)} style={[styles.chip, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Unblock</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { marginTop: 20, paddingVertical: 13, borderRadius: Radius.pill, alignItems: 'center' },
});
