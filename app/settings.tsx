import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Crown, Download, Lock } from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { checkAppUpdate, getAppVersionLabel } from '@/services/appUpdater';
import { getPushDiagnostics, registerForPushNotificationsAsync } from '@/services/pushNotifications';
import { useAppStore } from '@/store/useAppStore';
import { PAID_THEMES, Radius, THEME_OPTIONS, ThemePreference, useNuvoraTheme } from '@/theme/tokens';

export default function SettingsScreen() {
  const {
    user,
    theme,
    locale,
    showShimeji,
    shimejiCount,
    showEmojiEffects,
    showNameEffects,
    setTheme,
    setLocale,
    setShowShimeji,
    setShimejiCount,
    setShowEmojiEffects,
    setShowNameEffects,
    refreshMe,
    logout,
  } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [vis, setVis] = useState<'public' | 'friends' | 'private'>(user?.profile_visibility || 'public');
  const [dlPct, setDlPct] = useState<number>(0);
  const [checkingUpd, setCheckingUpd] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [sendingCode, setSendingCode] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [confirmingCode, setConfirmingCode] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [pushDiag, setPushDiag] = useState(() => getPushDiagnostics());

  // Account Settings (Change Username/Display Name, Email, Password)
  const [accDisplay, setAccDisplay] = useState(user?.display_name || '');
  const [accUsername, setAccUsername] = useState(user?.username || '');
  const [savingUser, setSavingUser] = useState(false);

  const [newEmail, setNewEmail] = useState(user?.email || '');
  const [emailPw, setEmailPw] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  // Messenger Privacy toggles
  const [showRR, setShowRR] = useState(user?.show_read_receipts !== 0 && user?.show_read_receipts !== false);
  const [showLS, setShowLS] = useState(user?.show_last_seen !== 0 && user?.show_last_seen !== false);
  const [allowMR, setAllowMR] = useState(user?.allow_message_requests !== 0 && user?.allow_message_requests !== false);

  const isPrem = Boolean(
    user?.admin_role ||
    user?.subscription_tier === 'plus' ||
    user?.subscription_tier === 'creator'
  );

  const savePrefs = async (patch: Record<string, any>) => {
    try {
      await apiRequest('/settings', { method: 'POST', body: patch });
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  const handleSelectTheme = (next: ThemePreference) => {
    if (PAID_THEMES.includes(next) && !isPrem) {
      Alert.alert(
        'Tema Eksklusif Plus / Creator Pro',
        'Tema Shimeji ini khusus anggota NUVORA Plus & Creator Pro. Buka halaman langganan?',
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Lihat Paket', onPress: () => router.push('/subscription') },
        ]
      );
      return;
    }
    setTheme(next);
    savePrefs({ theme: next });
  };

  const handleCheckUpdate = async () => {
    if (checkingUpd) return;
    setCheckingUpd(true);
    setDlPct(0);
    try {
      await checkAppUpdate(true, (pct) => setDlPct(pct));
    } finally {
      setCheckingUpd(false);
    }
  };

  const handleSendVerifyEmail = async () => {
    if (sendingCode) return;
    setSendingCode(true);
    try {
      await apiRequest('/email-verify/send', { method: 'POST' });
      setCodeSent(true);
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
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Kode verifikasi salah atau kedaluwarsa.');
    } finally {
      setConfirmingCode(false);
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
    } catch (err: any) {
      Alert.alert('Gagal', err?.message || 'Tidak dapat mengubah username.');
    } finally {
      setSavingUser(false);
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
    } catch (err: any) {
      Alert.alert('Gagal Ganti Password', err?.message || 'Tidak dapat mengubah kata sandi.');
    } finally {
      setSavingPw(false);
    }
  };

  const freeThemes = THEME_OPTIONS.filter((t) => !t.isPaid);
  const paidThemes = THEME_OPTIONS.filter((t) => t.isPaid);
  const cardBorderW = palette.themeKey === 'cartoon' || palette.themeKey === 'cartoon_dark' ? 2 : 1;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 46 }}>
      {/* Free & Paid Themes */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Tema Gratis (Free)</Text>
        <View style={styles.themeGrid}>
          {freeThemes.map((opt) => {
            const active = theme === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => handleSelectTheme(opt.key)}
                style={[
                  styles.themeCard,
                  {
                    backgroundColor: active ? palette.violetSoft : palette.elevated,
                    borderColor: active ? palette.violet : palette.border,
                    borderWidth: active ? 2 : 1,
                  },
                ]}
              >
                <View style={[styles.swatchDot, { backgroundColor: opt.previewBg, borderColor: opt.previewAccent }]} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '800', fontSize: 12 }} numberOfLines={1}>{opt.label}</Text>
                  <Text style={{ color: palette.muted, fontSize: 10 }} numberOfLines={1}>{opt.desc}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18, marginBottom: 10 }}>
          <Crown size={16} color="#F59E0B" />
          <Text style={[styles.title, { color: palette.text, marginBottom: 0 }]}>Tema Shimeji Premium (Paid Only)</Text>
        </View>
        <View style={styles.themeGrid}>
          {paidThemes.map((opt) => {
            const active = theme === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => handleSelectTheme(opt.key)}
                style={[
                  styles.themeCard,
                  {
                    backgroundColor: active ? palette.violetSoft : palette.elevated,
                    borderColor: active ? palette.violet : palette.border,
                    borderWidth: active ? 2 : 1,
                    opacity: isPrem ? 1 : 0.78,
                  },
                ]}
              >
                <View style={[styles.swatchDot, { backgroundColor: opt.previewBg, borderColor: opt.previewAccent }]} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '800', fontSize: 12 }} numberOfLines={1}>{opt.label}</Text>
                    {!isPrem && <Lock size={11} color="#F59E0B" />}
                  </View>
                  <Text style={{ color: palette.muted, fontSize: 10 }} numberOfLines={1}>{opt.desc}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Effect & Shimeji Toggles (On / Off) */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Kontrol Efek &amp; Shimeji (On / Off)</Text>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Multi-Shimeji Interaktif</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Berjalan, memanjat pinggir layar, disentuh &amp; digeser</Text>
          </View>
          <Switch
            value={showShimeji}
            onValueChange={(v) => {
              setShowShimeji(v);
              savePrefs({ show_shimeji: v ? 1 : 0 });
            }}
            trackColor={{ true: palette.violet }}
          />
        </View>

        {showShimeji && (
          <View style={{ paddingBottom: 12 }}>
            <Text style={{ color: palette.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>
              Jumlah Shimeji di Layar ({shimejiCount} Karakter)
            </Text>
            <View style={styles.row}>
              {[1, 2, 3, 4, 5].map((n) => {
                const active = shimejiCount === n;
                return (
                  <Pressable
                    key={n}
                    onPress={() => {
                      setShimejiCount(n);
                      savePrefs({ shimeji_count: n });
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? palette.violetSoft : palette.elevated,
                        borderColor: active ? palette.violet : palette.border,
                        minWidth: 48,
                        alignItems: 'center',
                      },
                    ]}
                  >
                    <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '800', fontSize: 13 }}>
                      {n}x
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Efek Emoji &amp; Partikel</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Ledakan emoji melayang saat bereaksi di postingan &amp; reels</Text>
          </View>
          <Switch
            value={showEmojiEffects}
            onValueChange={(v) => {
              setShowEmojiEffects(v);
              savePrefs({ show_emoji_effects: v ? 1 : 0 });
            }}
            trackColor={{ true: palette.violet }}
          />
        </View>

        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Efek Animasi Display Name</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Animasi shimmer, bounce, glow, rainbow &amp; glitch pada nama</Text>
          </View>
          <Switch
            value={showNameEffects}
            onValueChange={(v) => {
              setShowNameEffects(v);
              savePrefs({ show_name_effects: v ? 1 : 0 });
            }}
            trackColor={{ true: palette.violet }}
          />
        </View>
      </View>

      {/* Real-Time Background Push Notifications Diagnostic & Test */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text, marginBottom: 4 }]}>Notifikasi Real-Time Background</Text>
        <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 10 }}>
          Status: {pushDiag.registered ? (pushDiag.fcmToken ? 'FCM Aktif (Masuk saat app ditutup)' : 'Expo Push Aktif') : (pushDiag.lastError || 'Belum terdaftar — tekan tombol di bawah')}
        </Text>
        <Pressable
          disabled={testingPush}
          onPress={async () => {
            setTestingPush(true);
            try {
              await registerForPushNotificationsAsync();
              const d = getPushDiagnostics();
              setPushDiag(d);
              const res = await apiRequest<{ push_result?: { ok?: boolean; sent?: number; errors?: string[] } }>('/devices/test-push', { method: 'POST' });
              if (res?.push_result?.ok) {
                Alert.alert('Push Terkirim', `Berhasil mengirim notifikasi tes ke ${res.push_result.sent || 1} perangkat.`);
              } else {
                const msg = res?.push_result?.errors?.join('\n') || d.lastError || 'Pastikan Firebase Service Account & google-services.json sudah dipasang.';
                Alert.alert('Info Push', msg);
              }
            } catch (err: any) {
              Alert.alert('Tes Push', err?.message || 'Gagal menjalankan tes push.');
            } finally {
              setTestingPush(false);
            }
          }}
          style={[styles.btn, { backgroundColor: palette.violetSoft, borderWidth: 1, borderColor: palette.violet, opacity: testingPush ? 0.6 : 1 }]}
        >
          <Text style={{ color: palette.violet, fontWeight: '800', fontSize: 13 }}>
            {testingPush ? 'Mendaftarkan & Mengirim Tes...' : 'Daftar Ulang & Kirim Tes Push'}
          </Text>
        </Pressable>
      </View>

      {/* Email Verification */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: user?.email_verified_at ? 0 : 10 }}>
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              value={verifyCode}
              onChangeText={setVerifyCode}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Kode 6 digit"
              placeholderTextColor={palette.muted}
              style={{
                flex: 1,
                backgroundColor: palette.elevated,
                color: palette.text,
                borderColor: palette.border,
                borderWidth: 1,
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 9,
                fontSize: 14,
              }}
            />
            <Pressable
              onPress={handleConfirmVerifyEmail}
              disabled={confirmingCode || verifyCode.trim().length < 6}
              style={{
                backgroundColor: palette.violet,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 12,
                opacity: confirmingCode || verifyCode.trim().length < 6 ? 0.5 : 1,
              }}
            >
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>
                {confirmingCode ? '...' : 'Verifikasi'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Account Settings: Username, Email & Password */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Pengaturan Akun</Text>

        <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 4 }}>Display Name</Text>
        <TextInput
          value={accDisplay}
          onChangeText={setAccDisplay}
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
        />
        <Text style={{ color: palette.muted, fontSize: 12, marginTop: 8, marginBottom: 4 }}>Username</Text>
        <TextInput
          value={accUsername}
          onChangeText={setAccUsername}
          autoCapitalize="none"
          style={[styles.inputBox, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
        />
        <Pressable
          onPress={handleSaveUsername}
          disabled={savingUser}
          style={[styles.btn, { backgroundColor: palette.violet, marginTop: 10, opacity: savingUser ? 0.6 : 1 }]}
        >
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{savingUser ? 'Menyimpan...' : 'Simpan Nama & Username'}</Text>
        </Pressable>

        <View style={{ height: 1, backgroundColor: palette.border, marginVertical: 14 }} />
        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 14, marginBottom: 8 }}>Ganti Email</Text>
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

        <View style={{ height: 1, backgroundColor: palette.border, marginVertical: 14 }} />
        <Text style={{ color: palette.text, fontWeight: '800', fontSize: 14, marginBottom: 8 }}>Ganti Kata Sandi</Text>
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

      {/* Messenger Privacy */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Privasi NUVORA Messenger</Text>
        <View style={styles.toggleRow}>
          <Text style={{ color: palette.text, fontWeight: '700', flex: 1 }}>Tanda Dibaca (Read Receipts ✓✓)</Text>
          <Switch value={showRR} onValueChange={(v) => { setShowRR(v); savePrefs({ show_read_receipts: v ? 1 : 0 }); }} trackColor={{ true: palette.violet }} />
        </View>
        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '700', flex: 1 }}>Tampilkan Terakhir Dilihat</Text>
          <Switch value={showLS} onValueChange={(v) => { setShowLS(v); savePrefs({ show_last_seen: v ? 1 : 0 }); }} trackColor={{ true: palette.violet }} />
        </View>
        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '700', flex: 1 }}>Izinkan Permintaan Pesan</Text>
          <Switch value={allowMR} onValueChange={(v) => { setAllowMR(v); savePrefs({ allow_message_requests: v ? 1 : 0 }); }} trackColor={{ true: palette.violet }} />
        </View>
      </View>

      {/* Language & Privacy */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Bahasa</Text>
        <View style={styles.row}>
          {(['en', 'id'] as const).map((lc) => (
            <Pressable
              key={lc}
              onPress={() => { setLocale(lc); savePrefs({ locale: lc }); }}
              style={[styles.chip, { backgroundColor: locale === lc ? palette.violetSoft : palette.elevated, borderColor: locale === lc ? palette.violet : palette.border }]}
            >
              <Text style={{ color: locale === lc ? palette.violet : palette.text, fontWeight: '700' }}>{lc === 'en' ? 'English' : 'Bahasa Indonesia'}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.title, { color: palette.text, marginTop: 16 }]}>Visibilitas Profil</Text>
        <View style={styles.row}>
          {(['public', 'friends', 'private'] as const).map((v) => (
            <Pressable
              key={v}
              onPress={() => { setVis(v); savePrefs({ profile_visibility: v }); }}
              style={[styles.chip, { backgroundColor: vis === v ? palette.violetSoft : palette.elevated, borderColor: vis === v ? palette.violet : palette.border }]}
            >
              <Text style={{ color: vis === v ? palette.violet : palette.text, fontWeight: '700' }}>{v.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* App Version & Direct In-App Update Installer */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>NUVORA Edisi {getAppVersionLabel()}</Text>
        {dlPct > 0 && dlPct < 100 && (
          <View style={{ marginBottom: 10 }}>
            <Text style={{ color: palette.muted, fontSize: 12, marginBottom: 5 }}>Mengunduh pembaruan APK... {dlPct}%</Text>
            <View style={{ height: 8, borderRadius: 99, backgroundColor: palette.elevated, overflow: 'hidden' }}>
              <View style={{ height: 8, width: `${dlPct}%`, backgroundColor: palette.mint }} />
            </View>
          </View>
        )}
        <Pressable
          onPress={handleCheckUpdate}
          disabled={checkingUpd}
          style={[styles.btn, { backgroundColor: palette.violet, flexDirection: 'row', justifyContent: 'center', gap: 8, opacity: checkingUpd ? 0.7 : 1 }]}
        >
          <Download size={16} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '700' }}>
            {dlPct > 0 && dlPct < 100
              ? `Mengunduh ${dlPct}%...`
              : checkingUpd
                ? 'Memeriksa API Update...'
                : 'Periksa & Install Update Langsung'}
          </Text>
        </Pressable>
        <Pressable onPress={logout} style={[styles.btn, { backgroundColor: palette.dangerSoft, marginTop: 10 }]}>
          <Text style={{ color: palette.danger, fontWeight: '700' }}>Keluar (Sign Out)</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 14 },
  title: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeCard: {
    width: '48.2%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: Radius.md,
  },
  swatchDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 3 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { paddingVertical: 12, borderRadius: Radius.pill, alignItems: 'center' },
  inputBox: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
});
