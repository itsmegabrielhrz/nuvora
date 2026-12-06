import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, Crown, Download, Lock, Shield, UserCog } from 'lucide-react-native';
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
    logout,
  } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const [checkingUpd, setCheckingUpd] = useState(false);
  const [dlPct, setDlPct] = useState(0);
  const [testingPush, setTestingPush] = useState(false);
  const [pushDiag, setPushDiag] = useState(() => getPushDiagnostics());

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

  const freeThemes = THEME_OPTIONS.filter((t) => !t.isPaid);
  const paidThemes = THEME_OPTIONS.filter((t) => t.isPaid);
  const cardBorderW = palette.themeKey === 'cartoon' || palette.themeKey === 'cartoon_dark' ? 2 : 1;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 46 }}>
      {/* Pengaturan Akun & Privasi (Consolidated Hub) */}
      <Pressable
        onPress={() => router.push('/account-settings' as any)}
        style={[
          styles.card,
          {
            backgroundColor: palette.surface,
            borderColor: palette.violet,
            borderWidth: cardBorderW,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          },
        ]}
      >
        <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: palette.violetSoft, alignItems: 'center', justifyContent: 'center' }}>
          <UserCog size={20} color={palette.violet} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.text, fontWeight: '800', fontSize: 15 }}>Pengaturan Akun &amp; Privasi</Text>
          <Text style={{ color: palette.muted, fontSize: 12, marginTop: 2 }}>
            Username, verifikasi email, kata sandi, privasi Messenger &amp; blokir
          </Text>
        </View>
        <ChevronRight size={20} color={palette.muted} />
      </Pressable>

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

      {/* Effect & Shimeji Toggles */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <Text style={[styles.title, { color: palette.text }]}>Kontrol Efek &amp; Shimeji</Text>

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
                    <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '800', fontSize: 13 }}>{n}x</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={[styles.toggleRow, { borderTopWidth: 1, borderTopColor: palette.border }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Efek Emoji &amp; Partikel</Text>
            <Text style={{ color: palette.muted, fontSize: 12 }}>Ledakan emoji melayang saat bereaksi</Text>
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
            <Text style={{ color: palette.muted, fontSize: 12 }}>Animasi TitleFx &amp; efek khusus pada nama</Text>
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

      {/* Real-Time Background Push Notifications */}
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: cardBorderW }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <Shield size={15} color={palette.mint} />
          <Text style={[styles.title, { color: palette.text, marginBottom: 0 }]}>Notifikasi Real-Time Background</Text>
        </View>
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

      {/* Language */}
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
});
