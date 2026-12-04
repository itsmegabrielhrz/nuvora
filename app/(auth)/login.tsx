import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Sparkles } from 'lucide-react-native';
import { getApiBaseUrl } from '@/api/client';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function LoginScreen() {
  const { login, theme, locale } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!identity.trim() || !password) {
      Alert.alert('Missing fields', 'Enter your email/username and password.');
      return;
    }
    setLoading(true);
    try {
      await login(identity.trim(), password);
    } catch (err: any) {
      Alert.alert('Sign In Failed', err?.message || 'Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View style={styles.brandHeader}>
          <View style={[styles.logoBox, { backgroundColor: palette.violet }]}>
            <Sparkles size={28} color="#FFFFFF" />
          </View>
          <Text style={[styles.title, { color: palette.text }]}>NUVORA</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>{t(locale, 'tagline')}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.label, { color: palette.text }]}>Email or Username</Text>
          <TextInput
            value={identity}
            onChangeText={setIdentity}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="you@mierunai.dev"
            placeholderTextColor={palette.muted}
            style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
          />

          <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Password</Text>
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
            style={[styles.primaryBtn, { backgroundColor: palette.violet, opacity: loading ? 0.7 : 1 }]}
          >
            {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryBtnText}>{t(locale, 'signIn')}</Text>}
          </Pressable>

          <View style={styles.footerRow}>
            <Text style={{ color: palette.muted }}>New to NUVORA? </Text>
            <Link href="/(auth)/register" asChild>
              <Pressable>
                <Text style={{ color: palette.mint, fontWeight: '700' }}>{t(locale, 'createAccount')}</Text>
              </Pressable>
            </Link>
          </View>
        </View>

        <Text style={[styles.serverHint, { color: palette.muted }]}>Server: {getApiBaseUrl()}</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, justifyContent: 'center', padding: 20 },
  brandHeader: { alignItems: 'center', marginBottom: 24 },
  logoBox: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: 1.5 },
  subtitle: { fontSize: 14, marginTop: 4 },
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 20 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  primaryBtn: { marginTop: 20, borderRadius: Radius.pill, paddingVertical: 14, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 18 },
  serverHint: { textAlign: 'center', fontSize: 11, marginTop: 18 },
});
