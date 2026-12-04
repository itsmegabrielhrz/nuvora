import React, { useEffect, useState } from 'react';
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
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Globe, Sparkles } from 'lucide-react-native';
import { apiRequest, getApiBaseUrl } from '@/api/client';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const { login, loginWithGoogle, theme, locale } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleCfg, setGoogleCfg] = useState({ web: '', android: '', ios: '' });

  useEffect(() => {
    apiRequest<{ web_client_id: string; android_client_id: string; ios_client_id: string }>('/auth/google-config')
      .then((c) => setGoogleCfg({ web: c.web_client_id || '', android: c.android_client_id || '', ios: c.ios_client_id || '' }))
      .catch(() => {});
  }, []);

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: googleCfg.web || 'placeholder-web-client-id.apps.googleusercontent.com',
    androidClientId: googleCfg.android || googleCfg.web || undefined,
    iosClientId: googleCfg.ios || googleCfg.web || undefined,
  });

  useEffect(() => {
    if (response?.type === 'success' && response.params?.id_token) {
      setLoading(true);
      loginWithGoogle(response.params.id_token)
        .catch((err: any) => Alert.alert('Google Sign-In Failed', err?.message || 'Unable to sign in with Google.'))
        .finally(() => setLoading(false));
    }
  }, [response, loginWithGoogle]);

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

  const handleGooglePress = () => {
    if (!googleCfg.web && !googleCfg.android && !googleCfg.ios) {
      Alert.alert(
        'Google Sign-In Setup Needed',
        'Admin needs to add Google OAuth Client ID in Web Admin Panel -> Platform Settings.'
      );
      return;
    }
    promptAsync();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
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
            placeholder="Enter your password"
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

          <Pressable
            onPress={handleGooglePress}
            disabled={loading || !request}
            style={[styles.googleBtn, { backgroundColor: palette.elevated, borderColor: palette.border }]}
          >
            <Globe size={18} color={palette.text} />
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Continue with Google</Text>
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
  googleBtn: {
    marginTop: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 18 },
  serverHint: { textAlign: 'center', fontSize: 11, marginTop: 18 },
});
