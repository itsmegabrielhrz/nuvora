import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BadgeCheck, Crown, Flag, Search, Settings, Shield, Users } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function MobileAdminPanelScreen() {
  const { user, theme } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [tab, setTab] = useState<'overview' | 'users' | 'reports' | 'system'>('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>({});
  const [users, setUsers] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [platformName, setPlatformName] = useState('NUVORA');
  const [tagline, setTagline] = useState('Your world. Your connections.');
  const [regOpen, setRegOpen] = useState(true);

  const load = useCallback(async (search = '') => {
    setLoading(true);
    try {
      const res = await apiRequest<any>(`/admin/overview?q=${encodeURIComponent(search)}`);
      setStats(res.stats || {});
      setUsers(res.users || []);
      setReports(res.reports || []);
      if (res.settings) {
        setPlatformName(res.settings.platform_name || 'NUVORA');
        setTagline(res.settings.platform_tagline || '');
        setRegOpen((res.settings.registration_open ?? '1') === '1');
      }
    } catch (err: any) {
      Alert.alert('Admin Access', err?.message || 'Tidak dapat memuat Admin Panel.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load('');
  }, [load]);

  if (!user?.admin_role) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Shield size={42} color={palette.danger} />
        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 17, marginTop: 12 }}>Akses Khusus Admin</Text>
        <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 6 }}>
          Akun Anda tidak memiliki hak akses Admin / Moderator NUVORA.
        </Text>
      </View>
    );
  }

  const runUserAction = async (userId: string, action: string, label: string) => {
    try {
      await apiRequest(`/admin/users/${userId}/action`, { method: 'POST', body: { action } });
      Alert.alert('Berhasil', `${label} berhasil diterapkan.`);
      load(q);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const resolveReport = async (reportId: string, action: 'resolve' | 'dismiss' | 'delete_target') => {
    try {
      await apiRequest(`/admin/reports/${reportId}/resolve`, { method: 'POST', body: { action } });
      Alert.alert('Moderasi', 'Laporan telah diproses.');
      load(q);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const saveSettings = async () => {
    try {
      await apiRequest('/admin/settings', {
        method: 'POST',
        body: {
          platform_name: platformName.trim() || 'NUVORA',
          platform_tagline: tagline.trim(),
          registration_open: regOpen ? '1' : '0',
        },
      });
      Alert.alert('Tersimpan', 'Pengaturan sistem platform berhasil diperbarui.');
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      {/* Admin Tab Switcher */}
      <View style={[styles.tabBar, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        {[
          ['overview', 'Overview', Shield],
          ['users', 'Users', Users],
          ['reports', `Reports (${reports.length})`, Flag],
          ['system', 'System', Settings],
        ].map(([k, lbl, Icon]: any) => {
          const active = tab === k;
          return (
            <Pressable
              key={k}
              onPress={() => setTab(k)}
              style={[styles.tabBtn, active && { backgroundColor: palette.violetSoft }]}
            >
              <Icon size={14} color={active ? palette.violet : palette.muted} />
              <Text style={{ color: active ? palette.violet : palette.muted, fontWeight: '700', fontSize: 12 }}>{lbl}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(q)} tintColor={palette.violet} />}
      >
        {loading && !stats.version ? (
          <ActivityIndicator size="large" color={palette.violet} style={{ marginTop: 32 }} />
        ) : tab === 'overview' ? (
          <>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.violet }]}>
              <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 12 }}>NUVORA ADMIN MOBILE · {user.admin_role.toUpperCase()}</Text>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 18, marginTop: 4 }}>Platform Overview</Text>
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>Server Engine v{stats.version || '1.8.0'}</Text>
            </View>
            <View style={styles.kpiGrid}>
              {[
                ['Total Users', stats.users ?? 0, palette.violet],
                ['Total Posts', stats.posts ?? 0, palette.mint],
                ['Total Reels', stats.reels ?? 0, '#EC4899'],
                ['Groups', stats.communities ?? 0, '#38BDF8'],
                ['Open Reports', stats.open_reports ?? 0, palette.danger],
                ['Live Now', stats.active_live ?? 0, '#F59E0B'],
              ].map(([lbl, val, col]: any) => (
                <View key={lbl} style={[styles.kpiCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <Text style={{ color: col, fontSize: 24, fontWeight: '800' }}>{val}</Text>
                  <Text style={{ color: palette.muted, fontSize: 12, marginTop: 4 }}>{lbl}</Text>
                </View>
              ))}
            </View>
          </>
        ) : tab === 'users' ? (
          <>
            <View style={[styles.searchRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Search size={17} color={palette.muted} />
              <TextInput
                value={q}
                onChangeText={setQ}
                onSubmitEditing={() => load(q)}
                placeholder="Cari username, nama, atau email..."
                placeholderTextColor={palette.muted}
                style={{ flex: 1, color: palette.text, fontSize: 14 }}
              />
            </View>
            {users.map((u) => (
              <View key={u.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar uri={u.avatar_url} name={u.display_name} size={40} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text style={{ color: palette.text, fontWeight: '700' }}>{u.display_name}</Text>
                      {Boolean(u.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
                    </View>
                    <Text style={{ color: palette.muted, fontSize: 12 }}>
                      @{u.username} · {u.status} · Plan: {String(u.plan_code || 'free').toUpperCase()}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  <Pressable
                    onPress={() => runUserAction(u.id, u.is_verified ? 'unverify' : 'verify', u.is_verified ? 'Cabut Verified' : 'Verifikasi')}
                    style={[styles.miniBtn, { backgroundColor: palette.violetSoft }]}
                  >
                    <Text style={{ color: palette.violet, fontSize: 11, fontWeight: '700' }}>{u.is_verified ? 'Unverify' : 'Verify'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => runUserAction(u.id, 'grant_plus', 'Berikan NUVORA Plus')}
                    style={[styles.miniBtn, { backgroundColor: palette.mintSoft }]}
                  >
                    <Crown size={11} color={palette.mint} />
                    <Text style={{ color: palette.mint, fontSize: 11, fontWeight: '700' }}>+ Plus</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => runUserAction(u.id, 'grant_creator', 'Berikan Creator Pro')}
                    style={[styles.miniBtn, { backgroundColor: 'rgba(245,158,11,0.18)' }]}
                  >
                    <Crown size={11} color="#F59E0B" />
                    <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '700' }}>+ Creator Pro</Text>
                  </Pressable>
                  {u.id !== user.id && (
                    <Pressable
                      onPress={() => runUserAction(u.id, u.status === 'active' ? 'suspend' : 'activate', u.status === 'active' ? 'Suspend' : 'Aktifkan')}
                      style={[styles.miniBtn, { backgroundColor: palette.dangerSoft }]}
                    >
                      <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>
                        {u.status === 'active' ? 'Suspend' : 'Activate'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            ))}
          </>
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <Text style={{ color: palette.muted, textAlign: 'center', marginTop: 28 }}>Tidak ada laporan terbuka. Semua aman!</Text>
          ) : (
            reports.map((rp) => (
              <View key={rp.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 12 }}>{String(rp.target_type).toUpperCase()} REPORT</Text>
                <Text style={{ color: palette.text, fontWeight: '700', marginTop: 4 }}>{rp.reason}</Text>
                <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>Dilaporkan oleh @{rp.reporter_username}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <Pressable onPress={() => resolveReport(rp.id, 'delete_target')} style={[styles.miniBtn, { backgroundColor: palette.dangerSoft }]}>
                    <Text style={{ color: palette.danger, fontWeight: '700', fontSize: 12 }}>Hapus Konten</Text>
                  </Pressable>
                  <Pressable onPress={() => resolveReport(rp.id, 'resolve')} style={[styles.miniBtn, { backgroundColor: palette.mintSoft }]}>
                    <Text style={{ color: palette.mint, fontWeight: '700', fontSize: 12 }}>Selesai</Text>
                  </Pressable>
                  <Pressable onPress={() => resolveReport(rp.id, 'dismiss')} style={[styles.miniBtn, { backgroundColor: palette.elevated }]}>
                    <Text style={{ color: palette.muted, fontWeight: '700', fontSize: 12 }}>Abaikan</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )
        ) : (
          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16, marginBottom: 12 }}>Pengaturan Sistem</Text>
            <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>Nama Platform</Text>
            <TextInput value={platformName} onChangeText={setPlatformName} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
            <Text style={{ color: palette.muted, fontSize: 12, marginTop: 12, marginBottom: 4 }}>Tagline</Text>
            <TextInput value={tagline} onChangeText={setTagline} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
              <Text style={{ color: palette.text, fontWeight: '700' }}>Izinkan Pendaftaran Pengguna Baru</Text>
              <Switch value={regOpen} onValueChange={setRegOpen} trackColor={{ true: palette.violet }} />
            </View>
            <Pressable onPress={saveSettings} style={[styles.saveBtn, { backgroundColor: palette.violet }]}>
              <Text style={{ color: '#FFF', fontWeight: '800' }}>Simpan Pengaturan</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8, paddingHorizontal: 6, borderBottomWidth: 1 },
  tabBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 99 },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 14, marginBottom: 10 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48.2%', borderRadius: Radius.lg, borderWidth: 1, padding: 16 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44, borderRadius: Radius.pill, borderWidth: 1, marginBottom: 12 },
  miniBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99 },
  input: { borderRadius: Radius.md, padding: 11, fontSize: 14 },
  saveBtn: { marginTop: 18, borderRadius: Radius.pill, paddingVertical: 13, alignItems: 'center' },
});
