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
  const [dob, setDob] = useState('2000-01-15');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!username.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Invalid Form', 'Enter username, valid email, and password (min 8 characters).');
      return;
    }
    setLoading(true);
    try {
      await register({
        username: username.trim(),
        display_name: displayName.trim() || username.trim(),
        email: email.trim(),
        password,
        date_of_birth: dob.trim() || '2000-01-01',
      });
    } catch (err: any) {
      Alert.alert('Registration Failed', err?.message || 'Unable to create account.');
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
              { label: 'Username', val: username, set: setUsername, placeholder: 'alex_nova', autoCap: 'none' as const },
              { label: 'Display Name', val: displayName, set: setDisplayName, placeholder: 'Alex Nova', autoCap: 'words' as const },
              { label: 'Email', val: email, set: setEmail, placeholder: 'alex@mierunai.dev', autoCap: 'none' as const },
              { label: 'Date of Birth (YYYY-MM-DD)', val: dob, set: setDob, placeholder: '2000-01-15', autoCap: 'none' as const },
            ].map((f) => (
              <View key={f.label} style={{ marginBottom: 12 }}>
                <Text style={[styles.label, { color: palette.text }]}>{f.label}</Text>
                <TextInput
                  value={f.val}
                  onChangeText={f.set}
                  autoCapitalize={f.autoCap}
                  placeholder={f.placeholder}
                  placeholderTextColor={palette.muted}
                  style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
                />
              </View>
            ))}

            <Text style={[styles.label, { color: palette.text }]}>Password (min 8 chars)</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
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
