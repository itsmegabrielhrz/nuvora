import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function RegisterScreen() {
  const { register, theme, locale } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dobDay, setDobDay] = useState('15');
  const [dobMonth, setDobMonth] = useState('01');
  const [dobYear, setDobYear] = useState('2004');
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (loading) return;
    const cleanEmail = email.replace(/\s+/g, '').toLowerCase();
    const cleanUser = username.trim();
    if (!cleanUser || !cleanEmail || password.length < 8) {
      Alert.alert('Form Belum Lengkap', 'Isi username, email valid, dan kata sandi minimal 8 karakter.');
      return;
    }

    const d = parseInt(dobDay.replace(/\D+/g, ''), 10);
    const m = parseInt(dobMonth.replace(/\D+/g, ''), 10);
    const y = parseInt(dobYear.replace(/\D+/g, ''), 10);
    const maxY = new Date().getFullYear();
    if (!d || !m || !y || d < 1 || d > 31 || m < 1 || m > 12 || y < 1900 || y > maxY) {
      Alert.alert('Tanggal Lahir Tidak Valid', 'Masukkan Tanggal (1-31), Bulan (1-12), dan Tahun (4 digit, mis. 2004).');
      return;
    }

    const dobIso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    setLoading(true);
    try {
      await register({
        username: cleanUser,
        display_name: displayName.trim() || cleanUser,
        email: cleanEmail,
        password,
        date_of_birth: dobIso,
        dob_day: d,
        dob_month: m,
        dob_year: y,
        ...(referralCode.trim() ? { referral_code: referralCode.trim() } : {}),
      });
    } catch (err: any) {
      Alert.alert('Registrasi Gagal', err?.message || 'Tidak dapat membuat akun.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={[styles.heading, { color: palette.text }]}>{t(locale, 'createAccount')}</Text>
          <Text style={[styles.sub, { color: palette.muted }]}>Join NUVORA on Android &amp; iOS</Text>

          <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            {[
              { label: 'Username', val: username, set: setUsername, placeholder: 'alex_nova', autoCap: 'none' as const, kb: 'default' as const },
              { label: 'Display Name', val: displayName, set: setDisplayName, placeholder: 'Alex Nova', autoCap: 'words' as const, kb: 'default' as const },
              { label: 'Email', val: email, set: setEmail, placeholder: 'alex@mierunai.dev', autoCap: 'none' as const, kb: 'email-address' as const },
            ].map((f) => (
              <View key={f.label} style={{ marginBottom: 12 }}>
                <Text style={[styles.label, { color: palette.text }]}>{f.label}</Text>
                <TextInput
                  value={f.val}
                  onChangeText={f.set}
                  autoCapitalize={f.autoCap}
                  autoCorrect={false}
                  keyboardType={f.kb}
                  placeholder={f.placeholder}
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
                />
              </View>
            ))}

            <View style={{ marginBottom: 12 }}>
              <Text style={[styles.label, { color: palette.text }]}>Tanggal Lahir (Tgl / Bln / Tahun)</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={dobDay}
                  onChangeText={setDobDay}
                  keyboardType="number-pad"
                  maxLength={2}
                  placeholder="DD"
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { flex: 1, textAlign: 'center', backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
                />
                <TextInput
                  value={dobMonth}
                  onChangeText={setDobMonth}
                  keyboardType="number-pad"
                  maxLength={2}
                  placeholder="MM"
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { flex: 1, textAlign: 'center', backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
                />
                <TextInput
                  value={dobYear}
                  onChangeText={setDobYear}
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="YYYY"
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { flex: 1.6, textAlign: 'center', backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
                />
              </View>
            </View>

            <Text style={[styles.label, { color: palette.text }]}>Password (min 8 chars)</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Minimum 8 characters"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
            />

            <Text style={[styles.label, { color: palette.text, marginTop: 12 }]}>Kode Undangan Teman (Opsional)</Text>
            <TextInput
              value={referralCode}
              onChangeText={setReferralCode}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={24}
              placeholder="Contoh: NV8K3P2A"
              placeholderTextColor={palette.muted}
              style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
            />

            <Pressable
              onPress={handleSubmit}
              disabled={loading}
              style={[styles.btn, { backgroundColor: palette.violet, opacity: loading ? 0.7 : 1 }]}
            >
              {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnText}>{t(locale, 'createAccount')}</Text>}
            </Pressable>

            <View style={styles.footerRow}>
              <Text style={{ color: palette.muted }}>Already have an account? </Text>
              <Link href="/(auth)/login" asChild>
                <Pressable>
                  <Text style={{ color: palette.mint, fontWeight: '700' }}>{t(locale, 'signIn')}</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  heading: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  sub: { fontSize: 14, textAlign: 'center', marginTop: 4, marginBottom: 20 },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 20 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 5 },
  input: { borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  btn: { marginTop: 18, borderRadius: Radius.pill, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 16 },
});
