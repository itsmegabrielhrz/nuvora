import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiRequest } from '@/api/client';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

/**
 * Unified Account & Privacy Settings (Pengaturan -> Pengaturan Akun)
 * Consolidates Identity, Email Verification, Email/Password Change,
 * NUVORA Messenger Privacy, and all Privacy Center & Blocked Users controls.
 */
export default function AccountSettingsScreen() {
  const { user, theme, refreshMe } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [loading, setLoading] = useState(true);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  // Account Identity & Security
  const [accDisplay, setAccDisplay] = useState(user?.display_name || '');
  const [accUsername, setAccUsername] = useState(user?.username || '');
  const [savingUser, setSavingUser] = useState(false);

  const [verifyCode, setVerifyCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [confirmingCode, setConfirmingCode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);

  const [newEmail, setNewEmail] = useState(user?.email || '');
  const [emailPw, setEmailPw] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  // Messenger Privacy
  const [showRR, setShowRR] = useState(user?.show_read_receipts !== 0 && user?.show_read_receipts !== false);
  const [showLS, setShowLS] = useState(user?.show_last_seen !== 0 && user?.show_last_seen !== false);
  const [allowMR, setAllowMR] = useState(user?.allow_message_requests !== 0 && user?.allow_message_requests !== false);

  // Privacy Center Controls
  const [profileVis, setProfileVis] = useState<'public' | 'friends' | 'private'>('public');
  const [closeFriendReq, setCloseFriendReq] = useState(false);
  const [allowFollowers, setAllowFollowers] = useState(false);
  const [msgPolicy, setMsgPolicy] = useState<'everyone' | 'friends' | 'nobody'>('everyone');
  const [showOnline, setShowOnline] = useState(true);
  const [showLikes, setShowLikes] = useState(true);
  const [saveMemory, setSaveMemory] = useState(true);
  const [blocked, setBlocked] = useState<any[]>([]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ settings: any; blocked: any[] }>('/settings', { fresh: true });
      const s = res.settings || {};
      setProfileVis(s.profile_visibility || 'public');
      setCloseFriendReq(s.friend_request_policy === 'nobody');
      setAllowFollowers(Boolean(Number(s.allow_followers ?? 0)));
      setMsgPolicy(s.message_policy || 'everyone');
      setShowOnline(Boolean(Number(s.show_online_status ?? 1)));
      setShowLikes(Boolean(Number(s.show_likes_tab ?? 1)));
      setSaveMemory(Boolean(Number(s.save_memory_lane ?? 1)));
      if (s.show_read_receipts !== undefined) setShowRR(Boolean(Number(s.show_read_receipts)));
      if (s.show_last_seen !== undefined) setShowLS(Boolean(Number(s.show_last_seen)));
      if (s.allow_message_requests !== undefined) setAllowMR(Boolean(Number(s.allow_message_requests)));
      setBlocked(res.blocked || []);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const saveQuickPref = async (patch: Record<string, any>) => {
    try {
      await apiRequest('/settings', { method: 'POST', body: patch });
      await refreshMe().catch(() => {});
    } catch (err: any) {
      Alert.alert('Gagal Menyimpan', err?.message || 'Tidak dapat memperbarui pengaturan.');
    }
  };

  const handleSaveUsername = async () => {
    if (savingUser || !accUsername.trim()) return;
    setSavingUser(true);
    try {
      await apiRequest('/account/username', {
        method: 'POST',
        body: { username: accUsername.trim(), display_name: accDisplay.trim() || accUsername.trim() },
      });
      await refreshMe().catch(() => {});
      Alert.alert('Tersimpan', 'Nama tampilan dan username berhasil diperbarui.');
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat mengubah username.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleSendVerifyEmail = async () => {
    if (sendingCode) return;
    setSendingCode(true);
    try {
      await apiRequest('/email-verify/send', { method: 'POST' });
      setCodeSent(true);
      Alert.alert('Kode Terkirim', 'Silakan periksa kotak masuk email Anda untuk kode 6 digit.');
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat mengirim kode verifikasi.');
    } finally {
      setSendingCode(false);
    }
  };

  const handleConfirmVerifyEmail = async () => {
    if (confirmingCode || verifyCode.trim().length < 6) return;
    setConfirmingCode(true);
    try {
      await apiRequest('/email-verify/confirm', { method: 'POST', body: { code: verifyCode.trim() } });
      setVerifyCode('');
      await refreshMe().catch(() => {});
      Alert.alert('Berhasil', 'Email Anda telah terverifikasi.');
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Kode verifikasi salah atau kedaluwarsa.');
    } finally {
      setConfirmingCode(false);
    }
  };

  const handleSaveEmail = async () => {
    if (savingEmail || !newEmail.trim() || !emailPw) {
      Alert.alert('Lengkapi Data', 'Masukkan email baru dan kata sandi saat ini.');
      return;
    }
    setSavingEmail(true);
    try {
      await apiRequest('/account/email', {
        method: 'POST',
        body: { email: newEmail.trim(), current_password: emailPw },
      });
      setEmailPw('');
      await refreshMe().catch(() => {});
      Alert.alert('Berhasil', 'Alamat email Anda telah diperbarui.');
    } catch (err: any) {
      Alert.alert('Gagal Ganti Email', err?.message || 'Tidak dapat mengubah email.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSavePassword = async () => {
    if (savingPw || !currPw || newPw.length < 8) {
      Alert.alert('Lengkapi Data', 'Masukkan kata sandi saat ini dan kata sandi baru minimal 8 karakter.');
      return;
    }
    setSavingPw(true);
    try {
      await apiRequest('/account/password', {
        method: 'POST',
        body: { current_password: currPw, new_password: newPw },
      });
      setCurrPw('');
      setNewPw('');
      Alert.alert('Berhasil', 'Kata sandi Anda telah diperbarui.');
    } catch (err: any) {
      Alert.alert('Gagal Ganti Password', err?.message || 'Tidak dapat mengubah kata sandi.');
    } finally {
      setSavingPw(false);
    }
  };

  const handleSaveAllPrivacy = async () => {
    setSavingPrivacy(true);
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
          show_read_receipts: showRR ? 1 : 0,
          show_last_seen: showLS ? 1 : 0,
          allow_message_requests: allowMR ? 1 : 0,
        },
      });
      await refreshMe().catch(() => {});
      Alert.alert('Tersimpan', 'Seluruh pengaturan privasi berhasil disimpan.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Gagal menyimpan privasi.');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const unblock = async (uid: string) => {
    try {
      await apiRequest('/block', { method: 'POST', body: { user_id: uid, unblock: true } });
      loadSettings();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Gagal membuka blokir.');
    }
  };

  const cardBorderW = palette.themeKey === 'cartoon' || palette.themeKey === 'cartoon_dark' ? 2 : 1;

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={palette.violet} />
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      {/* 1. Identitas & Username */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Identitas Akun</Text>
        <Text style={[styles.label, { color: palette.muted }]}>Nama Tampilan</Text>
        <TextInput
          value={accDisplay}
          onChangeText={setAccDisplay}
          placeholder="Nama tampilan"
          placeholderTextColor={palette.muted}
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
        />
        <Text style={[styles.label, { color: palette.muted, marginTop: 10 }]}>Username</Text>
        <TextInput
          value={accUsername}
          onChangeText={setAccUsername}
          autoCapitalize="none"
          placeholder="username"
          placeholderTextColor={palette.muted}
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
        />
        <Pressable
          onPress={handleSaveUsername}
          disabled={savingUser}
          style={[styles.btn, { backgroundColor: palette.violet, marginTop: 12, opacity: savingUser ? 0.6 : 1 }]}
        >
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{savingUser ? 'Menyimpan...' : 'Simpan Nama & Username'}</Text>
        </Pressable>
      </View>

      {/* 2. Verifikasi Email & Keamanan Login */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={[styles.title, { color: palette.text, marginBottom: 2 }]}>Verifikasi Email</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }} numberOfLines={1}>{user?.email || ''}</Text>
          </View>
          {user?.email_verified_at ? (
            <View style={{ backgroundColor: palette.mintSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 }}>
              <Text style={{ color: palette.mint, fontWeight: '800', fontSize: 11 }}>Terverifikasi</Text>
            </View>
          ) : (
            <Pressable
              onPress={handleSendVerifyEmail}
              disabled={sendingCode}
              style={[styles.chip, { backgroundColor: palette.violetSoft, borderColor: palette.violet, opacity: sendingCode ? 0.6 : 1 }]}
            >
              <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 12 }}>
                {sendingCode ? 'Mengirim...' : codeSent ? 'Terkirim' : 'Kirim Kode'}
              </Text>
            </Pressable>
          )}
        </View>
        {!user?.email_verified_at && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <TextInput
              value={verifyCode}
              onChangeText={setVerifyCode}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Kode 6 digit"
              placeholderTextColor={palette.muted}
              style={[styles.inputBox, { flex: 1, backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
            />
            <Pressable
              onPress={handleConfirmVerifyEmail}
              disabled={confirmingCode || verifyCode.trim().length < 6}
              style={{
                backgroundColor: palette.violet,
                paddingHorizontal: 16,
                paddingVertical: 11,
                borderRadius: 12,
                opacity: confirmingCode || verifyCode.trim().length < 6 ? 0.5 : 1,
              }}
            >
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>Konfirmasi</Text>
            </Pressable>
          </View>
        )}

        <View style={[styles.divider, { backgroundColor: palette.border }]} />
        <Text style={[styles.subTitle, { color: palette.text }]}>Ganti Email</Text>
        <TextInput
          value={newEmail}
          onChangeText={setNewEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Email baru"
          placeholderTextColor={palette.muted}
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
        />
        <TextInput
          value={emailPw}
          onChangeText={setEmailPw}
          secureTextEntry
          placeholder="Konfirmasi kata sandi saat ini"
          placeholderTextColor={palette.muted}
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border, marginTop: 8 }]}
        />
        <Pressable
          onPress={handleSaveEmail}
          disabled={savingEmail}
          style={[styles.btn, { backgroundColor: palette.elevated, marginTop: 10, opacity: savingEmail ? 0.6 : 1 }]}
        >
          <Text style={{ color: palette.text, fontWeight: '700' }}>{savingEmail ? 'Menyimpan...' : 'Perbarui Email'}</Text>
        </Pressable>

        <View style={[styles.divider, { backgroundColor: palette.border }]} />
        <Text style={[styles.subTitle, { color: palette.text }]}>Ganti Kata Sandi</Text>
        <TextInput
          value={currPw}
          onChangeText={setCurrPw}
          secureTextEntry
          placeholder="Kata sandi saat ini"
          placeholderTextColor={palette.muted}
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
        />
        <TextInput
          value={newPw}
          onChangeText={setNewPw}
          secureTextEntry
          placeholder="Kata sandi baru (minimal 8 karakter)"
          placeholderTextColor={palette.muted}
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border, marginTop: 8 }]}
        />
        <Pressable
          onPress={handleSavePassword}
          disabled={savingPw}
          style={[styles.btn, { backgroundColor: palette.elevated, marginTop: 10, opacity: savingPw ? 0.6 : 1 }]}
        >
          <Text style={{ color: palette.text, fontWeight: '700' }}>{savingPw ? 'Menyimpan...' : 'Perbarui Kata Sandi'}</Text>
        </Pressable>
      </View>

      {/* 3. Privasi NUVORA Messenger */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Privasi NUVORA Messenger</Text>
        <View style={styles.toggleRow}>
          <Text style={{ color: palette.text, fontWeight: '700', flex: 1 }}>Tanda Dibaca (Read Receipts ✓✓)</Text>
          <Switch value={showRR} onValueChange={(v) => { setShowRR(v); saveQuickPref({ show_read_receipts: v ? 1 : 0 }); }} trackColor={{ true: palette.violet }} />
        </View>
        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '700', flex: 1 }}>Tampilkan Terakhir Dilihat</Text>
          <Switch value={showLS} onValueChange={(v) => { setShowLS(v); saveQuickPref({ show_last_seen: v ? 1 : 0 }); }} trackColor={{ true: palette.violet }} />
        </View>
        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '700', flex: 1 }}>Izinkan Permintaan Pesan</Text>
          <Switch value={allowMR} onValueChange={(v) => { setAllowMR(v); saveQuickPref({ allow_message_requests: v ? 1 : 0 }); }} trackColor={{ true: palette.violet }} />
        </View>
      </View>

      {/* 4. Privasi Profil & Interaksi (eks Privacy Center) */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Privasi Profil &amp; Interaksi</Text>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Tutup Permintaan Pertemanan</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Orang lain tidak bisa mengirim permintaan pertemanan</Text>
          </View>
          <Switch value={closeFriendReq} onValueChange={setCloseFriendReq} trackColor={{ true: palette.violet }} />
        </View>

        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Aktifkan Fitur Pengikut (Follower)</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Tampilkan tombol Ikuti / Batal Mengikuti di profil Anda</Text>
          </View>
          <Switch value={allowFollowers} onValueChange={setAllowFollowers} trackColor={{ true: palette.violet }} />
        </View>

        <Text style={[styles.label, { color: palette.muted, marginTop: 14 }]}>Visibilitas Profil</Text>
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

        <Text style={[styles.label, { color: palette.muted, marginTop: 14 }]}>Siapa yang Bisa Mengirim Pesan (DM)</Text>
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

        <View style={[styles.toggleRow, { marginTop: 12, borderTopWidth: 1, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '600', flex: 1 }}>Tampilkan Status Online</Text>
          <Switch value={showOnline} onValueChange={setShowOnline} trackColor={{ true: palette.mint }} />
        </View>
        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '600', flex: 1 }}>Tampilkan Tab Likes di Profil</Text>
          <Switch value={showLikes} onValueChange={setShowLikes} trackColor={{ true: palette.mint }} />
        </View>
        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '600', flex: 1 }}>Simpan Story ke Memory Lane</Text>
          <Switch value={saveMemory} onValueChange={setSaveMemory} trackColor={{ true: palette.mint }} />
        </View>

        <Pressable
          onPress={handleSaveAllPrivacy}
          disabled={savingPrivacy}
          style={[styles.btn, { backgroundColor: palette.violet, marginTop: 12, opacity: savingPrivacy ? 0.6 : 1 }]}
        >
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{savingPrivacy ? 'Menyimpan...' : 'Simpan Pengaturan Privasi'}</Text>
        </Pressable>
      </View>

      {/* 5. Akun yang Diblokir */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Akun yang Diblokir ({blocked.length})</Text>
        {blocked.length === 0 ? (
          <Text style={{ color: palette.muted, fontSize: 13 }}>Tidak ada pengguna yang sedang Anda blokir.</Text>
        ) : (
          blocked.map((b) => (
            <View key={b.user_id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: palette.border }}>
              <Text style={{ color: palette.text, flex: 1 }} numberOfLines={1}>{b.display_name} (@{b.username})</Text>
              <Pressable onPress={() => unblock(b.user_id)} style={[styles.chip, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Buka Blokir</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 14 },
  title: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  subTitle: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  divider: { height: 1, marginVertical: 14 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { paddingVertical: 12, borderRadius: Radius.pill, alignItems: 'center' },
  inputBox: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
});
