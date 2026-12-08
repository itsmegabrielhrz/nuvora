import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BadgeCheck, Crown, Flag, Globe, Mail, Search, Settings, Shield, SlidersHorizontal, Users, X } from 'lucide-react-native';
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

  // SMTP Settings State
  const [smtpEnabled, setSmtpEnabled] = useState(false);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpEnc, setSmtpEnc] = useState<'tls' | 'ssl' | 'none'>('tls');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFromEmail, setSmtpFromEmail] = useState('');
  const [smtpFromName, setSmtpFromName] = useState('NUVORA');
  const [smtpTestTo, setSmtpTestTo] = useState(user?.email || '');
  const [testingSmtp, setTestingSmtp] = useState(false);

  // SEO & Google Indexing State
  const [seoTitle, setSeoTitle] = useState('NUVORA — Your world. Your connections.');
  const [seoDesc, setSeoDesc] = useState('');
  const [seoKeywords, setSeoKeywords] = useState('nuvora, social media, komunitas');
  const [seoCanonical, setSeoCanonical] = useState('https://mierunai.dev');
  const [seoOgImage, setSeoOgImage] = useState('https://mierunai.dev/assets/img/og-banner.jpg');
  const [seoGoogleVer, setSeoGoogleVer] = useState('');
  const [seoRobots, setSeoRobots] = useState<'index, follow' | 'noindex, nofollow'>('index, follow');

  // Auto-Follow Target Username(s) State
  const [autoFollowUsernames, setAutoFollowUsernames] = useState('');
  const [autoFollowOnGenerate, setAutoFollowOnGenerate] = useState(true);
  const [autoFollowOnRegister, setAutoFollowOnRegister] = useState(true);

  // Manage User Subscription Modal
  const [subTarget, setSubTarget] = useState<any | null>(null);
  const [subPlan, setSubPlan] = useState<'free' | 'plus' | 'creator'>('plus');
  const [subDays, setSubDays] = useState<number>(365);
  const [savingSub, setSavingSub] = useState(false);

  // Setting User Modal (Full Admin User Editor)
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [euDisplayName, setEuDisplayName] = useState('');
  const [euUsername, setEuUsername] = useState('');
  const [euEmail, setEuEmail] = useState('');
  const [euBio, setEuBio] = useState('');
  const [euPassword, setEuPassword] = useState('');
  const [euStatus, setEuStatus] = useState<'active' | 'suspended' | 'banned'>('active');
  const [euRole, setEuRole] = useState<string>('');
  const [euVerified, setEuVerified] = useState(false);
  const [euEmailVer, setEuEmailVer] = useState(false);
  const [savingUser, setSavingUser] = useState(false);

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
        setSmtpEnabled((res.settings.smtp_enabled ?? '0') === '1');
        setSmtpHost(res.settings.smtp_host || '');
        setSmtpPort(res.settings.smtp_port || '587');
        const enc = String(res.settings.smtp_encryption || 'tls').toLowerCase();
        setSmtpEnc(enc === 'ssl' || enc === 'none' ? enc : 'tls');
        setSmtpUser(res.settings.smtp_username || '');
        setSmtpFromEmail(res.settings.smtp_from_email || '');
        setSmtpFromName(res.settings.smtp_from_name || 'NUVORA');
        setSeoTitle(res.settings.seo_site_title || 'NUVORA — Your world. Your connections.');
        setSeoDesc(res.settings.seo_meta_description || '');
        setSeoKeywords(res.settings.seo_meta_keywords || '');
        setSeoCanonical(res.settings.seo_canonical_url || 'https://mierunai.dev');
        setSeoOgImage(res.settings.seo_og_image || 'https://mierunai.dev/assets/img/og-banner.jpg');
        setSeoGoogleVer(res.settings.seo_google_verification || '');
        setSeoRobots(res.settings.seo_robots_index === 'noindex, nofollow' ? 'noindex, nofollow' : 'index, follow');
        setAutoFollowUsernames(res.settings.auto_follow_usernames || '');
        setAutoFollowOnGenerate((res.settings.auto_follow_on_generate ?? '1') !== '0');
        setAutoFollowOnRegister((res.settings.auto_follow_on_register ?? '1') !== '0');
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

  const openUserSettingsModal = (u: any) => {
    setEditTarget(u);
    setEuDisplayName(u.display_name || '');
    setEuUsername(u.username || '');
    setEuEmail(u.email || '');
    setEuBio(u.bio || '');
    setEuPassword('');
    setEuStatus(u.status === 'suspended' || u.status === 'banned' ? u.status : 'active');
    setEuRole(u.admin_role || '');
    setEuVerified(Boolean(u.is_verified));
    setEuEmailVer(Boolean(u.email_verified_at));
  };

  const saveUserSettings = async () => {
    if (!editTarget || savingUser) return;
    setSavingUser(true);
    try {
      await apiRequest(`/admin/users/${editTarget.id}/settings`, {
        method: 'POST',
        body: {
          display_name: euDisplayName.trim(),
          username: euUsername.trim(),
          email: euEmail.trim(),
          bio: euBio.trim(),
          new_password: euPassword,
          status: euStatus,
          admin_role: euRole,
          is_verified: euVerified ? 1 : 0,
          email_verified: euEmailVer ? 1 : 0,
        },
      });
      const tid = editTarget.id;
      setEditTarget(null);
      load(q);
      if (tid === user.id) refreshMe().catch(() => {});
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat menyimpan pengaturan user.');
    } finally {
      setSavingUser(false);
    }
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
      setSubTarget(null);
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
      load(q);
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const saveSettings = async () => {
    try {
      const res = await apiRequest<any>('/admin/settings', {
        method: 'POST',
        body: {
          platform_name: platformName.trim() || 'NUVORA',
          platform_tagline: tagline.trim(),
          registration_open: regOpen ? '1' : '0',
          smtp_enabled: smtpEnabled ? '1' : '0',
          smtp_host: smtpHost.trim(),
          smtp_port: smtpPort.trim() || '587',
          smtp_encryption: smtpEnc,
          smtp_username: smtpUser.trim(),
          smtp_password: smtpPass,
          smtp_from_email: smtpFromEmail.trim(),
          smtp_from_name: smtpFromName.trim() || 'NUVORA',
          seo_site_title: seoTitle.trim(),
          seo_meta_description: seoDesc.trim(),
          seo_meta_keywords: seoKeywords.trim(),
          seo_canonical_url: seoCanonical.trim() || 'https://mierunai.dev',
          seo_og_image: seoOgImage.trim(),
          seo_google_verification: seoGoogleVer.trim(),
          seo_robots_index: seoRobots,
          auto_follow_usernames: autoFollowUsernames.trim(),
          auto_follow_on_generate: autoFollowOnGenerate ? '1' : '0',
          auto_follow_on_register: autoFollowOnRegister ? '1' : '0',
        },
      });
      setSmtpPass('');
      if (res?.auto_follow && typeof res.auto_follow.usernames === 'string') {
        setAutoFollowUsernames(res.auto_follow.usernames);
      }
      const missing: string[] = Array.isArray(res?.auto_follow?.missing) ? res.auto_follow.missing : [];
      if (missing.length > 0) {
        Alert.alert(
          'Tersimpan (Catatan Auto-Follow)',
          `Pengaturan disimpan, tetapi username berikut belum ditemukan aktif: @${missing.join(', @')}.`
        );
      } else {
        Alert.alert('Tersimpan', 'Pengaturan Sistem, Auto-Follow, SMTP & SEO berhasil disimpan.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const handleTestSmtp = async () => {
    if (testingSmtp) return;
    setTestingSmtp(true);
    try {
      await apiRequest('/admin/smtp-test', {
        method: 'POST',
        body: { to: smtpTestTo.trim() || user.email },
      });
      Alert.alert('SMTP Terhubung', `Email tes terkirim ke ${smtpTestTo.trim() || user.email}.`);
    } catch (err: any) {
      Alert.alert('Tes SMTP Gagal', err?.message || 'Periksa konfigurasi host/port/password SMTP.');
    } finally {
      setTestingSmtp(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 64}
    >
      {/* Responsive Horizontally Scrollable Admin Tab Switcher */}
      <View style={{ backgroundColor: palette.surface, borderBottomWidth: 1, borderBottomColor: palette.border }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 8, gap: 6, alignItems: 'center' }}
        >
          {[
            ['overview', 'Overview', Shield],
            ['users', 'Users', Users],
            ['reports', `Reports (${reports.length})`, Flag],
            ['system', 'System & SEO', Settings],
          ].map(([k, lbl, Icon]: any) => {
            const active = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => setTab(k)}
                style={[styles.tabBtn, active && { backgroundColor: palette.violetSoft }]}
              >
                <Icon size={14} color={active ? palette.violet : palette.muted} />
                <Text style={{ color: active ? palette.violet : palette.muted, fontWeight: '700', fontSize: 12.5 }}>{lbl}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 14, paddingBottom: 70 }}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(q)} tintColor={palette.violet} />}
      >
        {loading && !stats.version ? (
          <ActivityIndicator size="large" color={palette.violet} style={{ marginTop: 32 }} />
        ) : tab === 'overview' ? (
          <>
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.violet }]}>
              <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 12 }}>NUVORA ADMIN MOBILE · {user.admin_role.toUpperCase()}</Text>
              <Text style={{ color: palette.text, fontWeight: '800', fontSize: 18, marginTop: 4 }}>Platform Overview</Text>
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>Server Engine {stats.version || 'KuroFrost 1.1'}</Text>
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
                      onPress={() => openUserSettingsModal(u)}
                      style={[styles.miniBtn, { backgroundColor: palette.violetSoft, borderWidth: 1, borderColor: palette.violet }]}
                    >
                      <SlidersHorizontal size={12} color={palette.violet} />
                      <Text style={{ color: palette.violet, fontSize: 11, fontWeight: '800' }}>Setting User</Text>
                    </Pressable>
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
          <>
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
            </View>

            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Users size={17} color={palette.violet} />
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Auto-Follow Target Username</Text>
              </View>
              <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>
                Username target (pisahkan dengan koma, maks 15 akun)
              </Text>
              <TextInput
                value={autoFollowUsernames}
                onChangeText={setAutoFollowUsernames}
                autoCapitalize="none"
                placeholder="mis. nuvora, admin_official"
                placeholderTextColor={palette.muted}
                style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]}
              />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8 }}>
                  Auto-follow saat Generate Akun
                </Text>
                <Switch value={autoFollowOnGenerate} onValueChange={setAutoFollowOnGenerate} trackColor={{ true: palette.violet }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8 }}>
                  Auto-follow saat Pendaftaran Baru
                </Text>
                <Switch value={autoFollowOnRegister} onValueChange={setAutoFollowOnRegister} trackColor={{ true: palette.mint }} />
              </View>
              <Pressable onPress={saveSettings} style={[styles.saveBtn, { backgroundColor: palette.violet }]}>
                <Text style={{ color: '#FFF', fontWeight: '800' }}>Simpan Pengaturan Auto-Follow</Text>
              </Pressable>
            </View>

            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Mail size={17} color={palette.mint} />
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>SMTP Email Verification</Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={{ color: palette.text, fontWeight: '700' }}>Aktifkan SMTP</Text>
                <Switch value={smtpEnabled} onValueChange={setSmtpEnabled} trackColor={{ true: palette.violet }} />
              </View>
              <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>SMTP Host</Text>
              <TextInput value={smtpHost} onChangeText={setSmtpHost} placeholder="smtp.gmail.com / mail.mierunai.dev" placeholderTextColor={palette.muted} autoCapitalize="none" style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>Port</Text>
                  <TextInput value={smtpPort} onChangeText={setSmtpPort} keyboardType="number-pad" placeholder="587" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
                </View>
                <View style={{ flex: 1.8 }}>
                  <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>Enkripsi</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {(['tls', 'ssl', 'none'] as const).map((enc) => (
                      <Pressable
                        key={enc}
                        onPress={() => setSmtpEnc(enc)}
                        style={[styles.durPill, { flex: 1, alignItems: 'center', backgroundColor: smtpEnc === enc ? palette.violetSoft : palette.elevated, borderColor: smtpEnc === enc ? palette.violet : palette.border }]}
                      >
                        <Text style={{ color: smtpEnc === enc ? palette.violet : palette.text, fontWeight: '700', fontSize: 11 }}>{enc.toUpperCase()}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>SMTP Username</Text>
              <TextInput value={smtpUser} onChangeText={setSmtpUser} autoCapitalize="none" placeholder="noreply@mierunai.dev" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>SMTP Password (kosongkan jika tidak diubah)</Text>
              <TextInput value={smtpPass} onChangeText={setSmtpPass} secureTextEntry placeholder="App Password / SMTP Password" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>From Email</Text>
              <TextInput value={smtpFromEmail} onChangeText={setSmtpFromEmail} autoCapitalize="none" placeholder="noreply@mierunai.dev" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>From Name</Text>
              <TextInput value={smtpFromName} onChangeText={setSmtpFromName} placeholder="NUVORA" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

              <Pressable onPress={saveSettings} style={[styles.saveBtn, { backgroundColor: palette.violet }]}>
                <Text style={{ color: '#FFF', fontWeight: '800' }}>Simpan Pengaturan, SMTP &amp; SEO</Text>
              </Pressable>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TextInput
                  value={smtpTestTo}
                  onChangeText={setSmtpTestTo}
                  autoCapitalize="none"
                  placeholder="Email tujuan tes..."
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { flex: 1, backgroundColor: palette.elevated, color: palette.text }]}
                />
                <Pressable
                  onPress={handleTestSmtp}
                  disabled={testingSmtp}
                  style={{ backgroundColor: palette.mintSoft, borderWidth: 1, borderColor: palette.mint, borderRadius: Radius.md, paddingHorizontal: 14, justifyContent: 'center', opacity: testingSmtp ? 0.6 : 1 }}
                >
                  <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 12 }}>{testingSmtp ? '...' : 'Tes SMTP'}</Text>
                </Pressable>
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Globe size={17} color={palette.violet} />
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>SEO &amp; Google Search Console</Text>
              </View>
              <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>SEO Site Title</Text>
              <TextInput value={seoTitle} onChangeText={setSeoTitle} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Meta Description (Google)</Text>
              <TextInput value={seoDesc} onChangeText={setSeoDesc} multiline placeholder="Deskripsi singkat website..." placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 62, textAlignVertical: 'top' }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Meta Keywords</Text>
              <TextInput value={seoKeywords} onChangeText={setSeoKeywords} placeholder="nuvora, media sosial, komunitas" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Canonical Base URL</Text>
              <TextInput value={seoCanonical} onChangeText={setSeoCanonical} autoCapitalize="none" placeholder="https://mierunai.dev" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>OG Image (Global) · 1200×630 px</Text>
              <TextInput value={seoOgImage} onChangeText={setSeoOgImage} autoCapitalize="none" placeholder="https://mierunai.dev/assets/img/og-banner.jpg" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Google Site Verification Code</Text>
              <TextInput value={seoGoogleVer} onChangeText={setSeoGoogleVer} autoCapitalize="none" placeholder="Kode google-site-verification" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Izinkan Google Indexing (index, follow)</Text>
                <Switch
                  value={seoRobots === 'index, follow'}
                  onValueChange={(v) => setSeoRobots(v ? 'index, follow' : 'noindex, nofollow')}
                  trackColor={{ true: palette.mint }}
                />
              </View>
              <Text style={{ color: palette.muted, fontSize: 11.5, marginTop: 8 }}>
                Sitemap aktif: https://mierunai.dev/sitemap.xml · Robots: /robots.txt
              </Text>
              <Pressable onPress={saveSettings} style={[styles.saveBtn, { backgroundColor: palette.violet }]}>
                <Text style={{ color: '#FFF', fontWeight: '800' }}>Simpan Pengaturan SEO</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>

      {/* Setting User Modal (Full Admin User Editor) */}
      <Modal visible={Boolean(editTarget)} animationType="slide" transparent onRequestClose={() => setEditTarget(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: palette.surface, maxHeight: '90%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>Setting User</Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>@{editTarget?.username}</Text>
              </View>
              <Pressable onPress={() => setEditTarget(null)}>
                <X size={22} color={palette.muted} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
              <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>Display Name</Text>
              <TextInput value={euDisplayName} onChangeText={setEuDisplayName} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Username</Text>
              <TextInput value={euUsername} onChangeText={setEuUsername} autoCapitalize="none" style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Email</Text>
              <TextInput value={euEmail} onChangeText={setEuEmail} autoCapitalize="none" keyboardType="email-address" style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Bio</Text>
              <TextInput value={euBio} onChangeText={setEuBio} multiline style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, minHeight: 60, textAlignVertical: 'top' }]} />

              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 10, marginBottom: 4 }}>Reset Password Baru (opsional)</Text>
              <TextInput value={euPassword} onChangeText={setEuPassword} secureTextEntry placeholder="Kosongkan jika tidak diubah" placeholderTextColor={palette.muted} style={[styles.input, { backgroundColor: palette.elevated, color: palette.text }]} />

              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 12, marginBottom: 6 }}>Status Akun</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['active', 'suspended', 'banned'] as const).map((st) => (
                  <Pressable
                    key={st}
                    onPress={() => setEuStatus(st)}
                    style={[styles.durPill, { backgroundColor: euStatus === st ? palette.violetSoft : palette.elevated, borderColor: euStatus === st ? palette.violet : palette.border }]}
                  >
                    <Text style={{ color: euStatus === st ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>{st.toUpperCase()}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={{ color: palette.muted, fontSize: 12, marginTop: 12, marginBottom: 6 }}>Role</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(user.admin_role === 'super_admin'
                  ? [['', 'Member'], ['moderator', 'Moderator'], ['admin', 'Admin'], ['super_admin', 'Super Admin']]
                  : [['', 'Member'], ['moderator', 'Moderator']]
                ).map(([rk, rl]) => (
                  <Pressable
                    key={rk || 'member'}
                    onPress={() => setEuRole(rk)}
                    style={[styles.durPill, { backgroundColor: euRole === rk ? palette.mintSoft : palette.elevated, borderColor: euRole === rk ? palette.mint : palette.border }]}
                  >
                    <Text style={{ color: euRole === rk ? palette.mint : palette.text, fontWeight: '700', fontSize: 12 }}>{rl}</Text>
                  </Pressable>
                ))}
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                <Text style={{ color: palette.text, fontWeight: '700' }}>Lencana Verified</Text>
                <Switch value={euVerified} onValueChange={setEuVerified} trackColor={{ true: palette.violet }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                <Text style={{ color: palette.text, fontWeight: '700' }}>Email Terverifikasi</Text>
                <Switch value={euEmailVer} onValueChange={setEuEmailVer} trackColor={{ true: palette.mint }} />
              </View>

              <Pressable
                onPress={saveUserSettings}
                disabled={savingUser}
                style={[styles.saveBtn, { backgroundColor: palette.violet, opacity: savingUser ? 0.6 : 1, marginBottom: 14 }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '800' }}>{savingUser ? 'Menyimpan...' : 'Simpan Setting User'}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  tabBar: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: 1 },
  tabBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.sm },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kpiCard: { width: '48%', borderRadius: Radius.lg, borderWidth: 1, padding: 16 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44, borderRadius: Radius.md, borderWidth: 1, marginBottom: 12 },
  miniBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.sm },
  input: { borderRadius: Radius.md, padding: 12, fontSize: 14 },
  saveBtn: { marginTop: 16, borderRadius: Radius.md, paddingVertical: 12, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(9,11,16,0.72)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  planChoice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 8 },
  durPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.sm, borderWidth: 1 },
});
