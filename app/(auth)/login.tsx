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
import { Eye, EyeOff, Globe } from 'lucide-react-native';
import Svg, { Circle, ClipPath, Defs, G, Polygon, Rect } from 'react-native-svg';
import { apiRequest, getApiBaseUrl } from '@/api/client';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { Elevation, Radius, useNuvoraTheme } from '@/theme/tokens';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const { login, loginWithGoogle, theme, locale } = useAppStore();
  const palette = useNuvoraTheme(theme);

  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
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
    setFormError(null);
    if (!identity.trim() || !password) {
      setFormError('Masukkan email atau username beserta kata sandi Anda.');
      return;
    }
    setLoading(true);
    try {
      await login(identity.trim(), password);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal masuk. Periksa kembali kredensial Anda.');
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
          <View style={styles.logoBox}>
            <Svg width={64} height={64} viewBox="0 0 180 180">
              <Defs>
                <ClipPath id="nuLoginLogoClip">
                  <Circle cx="90" cy="90" r="84" />
                </ClipPath>
              </Defs>
              <Circle cx="90" cy="90" r="86" fill="#000000" stroke="#2A2E3B" strokeWidth="3" />
              <G clipPath="url(#nuLoginLogoClip)">
                <Rect x="54" y="54" width="14" height="72" fill="#FFFFFF" />
                <Polygon points="54,54 70,54 157,166 141,166" fill="#FFFFFF" />
                <Polygon points="112,54 126,54 126,114 112,96" fill="#FFFFFF" />
              </G>
            </Svg>
          </View>
          <Text style={[styles.title, { color: palette.text }]}>NUVORA</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>{t(locale, 'tagline')}</Text>
        </View>

        <View style={[styles.card, palette.mode === 'light' && Elevation.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          {formError && (
            <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft, borderColor: palette.danger }]} accessibilityRole="alert">
              <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '600' }}>{formError}</Text>
            </View>
          )}

          <Text style={[styles.label, { color: palette.text }]}>Email atau Username</Text>
          <TextInput
            value={identity}
            onChangeText={(v) => { setIdentity(v); if (formError) setFormError(null); }}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            placeholder="you@mierunai.dev"
            placeholderTextColor={palette.muted}
            style={[styles.input, { backgroundColor: palette.elevated, color: palette.text, borderColor: palette.border }]}
          />

          <Text style={[styles.label, { color: palette.text, marginTop: 14 }]}>Kata Sandi</Text>
          <View style={[styles.pwWrap, { backgroundColor: palette.elevated, borderColor: palette.border }]}>
            <TextInput
              value={password}
              onChangeText={(v) => { setPassword(v); if (formError) setFormError(null); }}
              secureTextEntry={!showPw}
              autoComplete="current-password"
              textContentType="password"
              placeholder="Masukkan kata sandi"
              placeholderTextColor={palette.muted}
              style={[styles.pwInput, { color: palette.text }]}
            />
            <Pressable
              onPress={() => setShowPw((v) => !v)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              style={styles.pwToggle}
            >
              {showPw ? <EyeOff size={19} color={palette.muted} /> : <Eye size={19} color={palette.muted} />}
            </Pressable>
          </View>

          <Pressable
            onPress={handleSubmit}
            disabled={loading}
            android_ripple={{ color: 'rgba(255,255,255,0.22)' }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primaryBtn, { backgroundColor: palette.violet, opacity: loading ? 0.7 : pressed ? 0.88 : 1 }]}
          >
            {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryBtnText}>{t(locale, 'signIn')}</Text>}
          </Pressable>

          <Pressable
            onPress={handleGooglePress}
            disabled={loading || !request}
            android_ripple={{ color: palette.ripple }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.googleBtn, { backgroundColor: palette.elevated, borderColor: palette.border, opacity: pressed ? 0.85 : 1 }]}
          >
            <Globe size={18} color={palette.text} />
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14 }}>Continue with Google</Text>
          </Pressable>

          <View style={styles.footerRow}>
            <Text style={{ color: palette.muted }}>Baru di NUVORA? </Text>
            <Link href="/(auth)/register" asChild>
              <Pressable hitSlop={8}>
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
  card: { borderRadius: 20, borderWidth: 1, padding: 20 },
  errorBanner: { padding: 12, borderRadius: Radius.md, borderWidth: 1, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 48, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  pwWrap: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: Radius.md, borderWidth: 1, paddingLeft: 14, paddingRight: 4 },
  pwInput: { flex: 1, fontSize: 15, paddingVertical: 12 },
  pwToggle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  primaryBtn: { marginTop: 20, minHeight: 50, borderRadius: Radius.pill, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  googleBtn: {
    marginTop: 12,
    minHeight: 48,
    borderRadius: Radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 18 },
  serverHint: { textAlign: 'center', fontSize: 11, marginTop: 18 },
});
