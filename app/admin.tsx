import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BadgeCheck, Crown, Flag, Search, Settings, Shield, Users, X } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

const SUB_PLANS: Array<{ code: 'free' | 'plus' | 'creator'; label: string; desc: string; color: string }> = [
  { code: 'free', label: 'NUVORA Free (Cabut Subs)', desc: 'Kembalikan ke akun standar gratis', color: '#94A3B8' },
  { code: 'plus', label: 'NUVORA Plus', desc: 'Style warna/font/gradient nama, tema studio & analitik', color: '#48D9C1' },
  { code: 'creator', label: 'Creator Pro', desc: 'Semua fitur Plus + Spotlight, lencana kreator & prioritas', color: '#F59E0B' },
];

const SUB_DURATIONS: Array<{ days: number; label: string }> = [
  { days: 30, label: '30 Hari' },
  { days: 90, label: '90 Hari' },
  { days: 365, label: '1 Tahun' },
  { days: 0, label: 'Lifetime' },
];

export default function MobileAdminPanelScreen() {
  const { user, theme, refreshMe } = useAppStore();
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

  // Manage User Subscription Modal
  const [subTarget, setSubTarget] = useState<any | null>(null);
  const [subPlan, setSubPlan] = useState<'free' | 'plus' | 'creator'>('plus');
  const [subDays, setSubDays] = useState<number>(365);
  const [savingSub, setSavingSub] = useState(false);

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

  const runUserAction = async (userId: string, action: string, label: string, extra: Record<string, any> = {}) => {
    try {
      await apiRequest(`/admin/users/${userId}/action`, { method: 'POST', body: { action, ...extra } });
      Alert.alert('Berhasil', `${label} berhasil diterapkan.`);
      load(q);
      if (userId === user.id) refreshMe().catch(() => {});
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const openSubModal = (u: any) => {
    const cur = (u.plan_code === 'creator' || u.plan_code === 'plus') ? u.plan_code : 'free';
    setSubTarget(u);
    setSubPlan(cur);
    setSubDays(365);
  };

  const saveUserSubscription = async () => {
    if (!subTarget) return;
    setSavingSub(true);
    try {
      await apiRequest(`/admin/users/${subTarget.id}/action`, {
        method: 'POST',
        body: {
          action: 'set_subscription',
          plan_code: subPlan,
          duration_days: subDays,
        },
      });
      const targetId = subTarget.id;
      const targetName = subTarget.display_name;
      setSubTarget(null);
      Alert.alert('Langganan Diperbarui', `Paket ${targetName} kini diatur ke ${subPlan.toUpperCase()}.`);
      load(q);
      if (targetId === user.id) refreshMe().catch(() => {});
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menyimpan langganan.');
    } finally {
      setSavingSub(false);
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
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>Server Engine v{stats.version || '1.8.2'}</Text>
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
            {users.map((u) => {
              const pCode = String(u.plan_code || 'free');
              const subColor = pCode === 'creator' ? '#F59E0B' : pCode === 'plus' ? palette.mint : palette.muted;
              const subText =
                pCode === 'creator'
                  ? 'CREATOR PRO'
                  : pCode === 'plus'
                    ? 'NUVORA PLUS'
                    : 'FREE';
              const expText = pCode === 'free' ? '' : (u.sub_ends_at ? ` · s/d ${String(u.sub_ends_at).slice(0, 10)}` : ' · Lifetime');
              return (
                <View key={u.id} style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Avatar uri={u.avatar_url} name={u.display_name} size={40} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <Text style={{ color: palette.text, fontWeight: '700' }}>{u.display_name}</Text>
                        {Boolean(u.is_verified) && <BadgeCheck size={15} color={palette.mint} />}
                        <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: `${subColor}22` }}>
                          <Text style={{ color: subColor, fontSize: 10, fontWeight: '800' }}>{subText}{expText}</Text>
                        </View>
                      </View>
                      <Text style={{ color: palette.muted, fontSize: 12 }}>
                        @{u.username} · {u.status}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    <Pressable
                      onPress={() => openSubModal(u)}
                      style={[styles.miniBtn, { backgroundColor: 'rgba(245,158,11,0.2)', borderWidth: 1, borderColor: '#F59E0B' }]}
                    >
                      <Crown size={12} color="#F59E0B" />
                      <Text style={{ color: '#F59E0B', fontSize: 11, fontWeight: '800' }}>Atur Subs</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => runUserAction(u.id, u.is_verified ? 'unverify' : 'verify', u.is_verified ? 'Cabut Verified' : 'Verifikasi')}
                      style={[styles.miniBtn, { backgroundColor: palette.violetSoft }]}
                    >
                      <Text style={{ color: palette.violet, fontSize: 11, fontWeight: '700' }}>{u.is_verified ? 'Unverify' : 'Verify'}</Text>
                    </Pressable>
                    {pCode !== 'free' && (
                      <Pressable
                        onPress={() => runUserAction(u.id, 'revoke_sub', 'Cabut Langganan')}
                        style={[styles.miniBtn, { backgroundColor: palette.elevated }]}
                      >
                        <Text style={{ color: palette.muted, fontSize: 11, fontWeight: '700' }}>Cabut Subs</Text>
                      </Pressable>
                    )}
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
              );
            })}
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

      {/* Manage User Subscription Modal */}
      <Modal visible={Boolean(subTarget)} animationType="slide" transparent onRequestClose={() => setSubTarget(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSubTarget(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: palette.surface }]} onPress={() => {}}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Atur Langganan User</Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>
                  {subTarget?.display_name} (@{subTarget?.username})
                </Text>
              </View>
              <Pressable onPress={() => setSubTarget(null)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>

            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>Pilih Paket Langganan</Text>
            {SUB_PLANS.map((pl) => {
              const active = subPlan === pl.code;
              return (
                <Pressable
                  key={pl.code}
                  onPress={() => setSubPlan(pl.code)}
                  style={[
                    styles.planChoice,
                    {
                      backgroundColor: active ? `${pl.color}20` : palette.elevated,
                      borderColor: active ? pl.color : palette.border,
                    },
                  ]}
                >
                  <Crown size={18} color={pl.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: active ? pl.color : palette.text, fontWeight: '800', fontSize: 14 }}>{pl.label}</Text>
                    <Text style={{ color: palette.muted, fontSize: 11, marginTop: 2 }}>{pl.desc}</Text>
                  </View>
                </Pressable>
              );
            })}

            {subPlan !== 'free' && (
              <>
                <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 8 }}>Durasi Aktif</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {SUB_DURATIONS.map((d) => {
                    const active = subDays === d.days;
                    return (
                      <Pressable
                        key={d.days}
                        onPress={() => setSubDays(d.days)}
                        style={[
                          styles.durPill,
                          {
                            backgroundColor: active ? palette.violetSoft : palette.elevated,
                            borderColor: active ? palette.violet : palette.border,
                          },
                        ]}
                      >
                        <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{d.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <Pressable
              onPress={saveUserSubscription}
              disabled={savingSub}
              style={[styles.saveBtn, { backgroundColor: palette.violet, opacity: savingSub ? 0.6 : 1 }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '800' }}>{savingSub ? 'Menyimpan...' : 'Terapkan Paket Langganan'}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,20,0.75)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  planChoice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.5, marginBottom: 8 },
  durPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, borderWidth: 1 },
});
