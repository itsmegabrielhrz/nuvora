import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { apiRequest } from '@/api/client';
import { checkAppUpdate } from '@/services/appUpdater';
import { useAppStore } from '@/store/useAppStore';
import { Radius, THEME_OPTIONS, ThemePreference, useNuvoraTheme } from '@/theme/tokens';

export default function SettingsScreen() {
  const { user, theme, locale, setTheme, setLocale, logout } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const [vis, setVis] = useState<'public' | 'friends' | 'private'>(user?.profile_visibility || 'public');

  const savePrefs = async (nextTheme: ThemePreference = theme, nextLocale = locale, nextVis = vis) => {
    try {
      await apiRequest('/settings', { method: 'POST', body: { theme: nextTheme, locale: nextLocale, profile_visibility: nextVis } });
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 36 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: palette.themeKey === 'cartoon' ? 2 : 1 }]}>
        <Text style={[styles.title, { color: palette.text }]}>Tema Tampilan</Text>
        <View style={styles.themeGrid}>
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  setTheme(opt.key);
                  savePrefs(opt.key, locale, vis);
                }}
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
                  <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '800', fontSize: 13 }}>{opt.label}</Text>
                  <Text style={{ color: palette.muted, fontSize: 11 }} numberOfLines={1}>{opt.desc}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.title, { color: palette.text, marginTop: 18 }]}>Bahasa</Text>
        <View style={styles.row}>
          {(['en', 'id'] as const).map((lc) => (
            <Pressable
              key={lc}
              onPress={() => { setLocale(lc); savePrefs(theme, lc, vis); }}
              style={[styles.chip, { backgroundColor: locale === lc ? palette.violetSoft : palette.elevated, borderColor: locale === lc ? palette.violet : palette.border }]}
            >
              <Text style={{ color: locale === lc ? palette.violet : palette.text, fontWeight: '700' }}>{lc === 'en' ? 'English' : 'Bahasa Indonesia'}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.title, { color: palette.text, marginTop: 18 }]}>Visibilitas Profil</Text>
        <View style={styles.row}>
          {(['public', 'friends', 'private'] as const).map((v) => (
            <Pressable
              key={v}
              onPress={() => { setVis(v); savePrefs(theme, locale, v); }}
              style={[styles.chip, { backgroundColor: vis === v ? palette.violetSoft : palette.elevated, borderColor: vis === v ? palette.violet : palette.border }]}
            >
              <Text style={{ color: vis === v ? palette.violet : palette.text, fontWeight: '700' }}>{v.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: palette.themeKey === 'cartoon' ? 2 : 1 }]}>
        <Text style={[styles.title, { color: palette.text }]}>NUVORA App v{Constants.expoConfig?.version || '1.9.0'}</Text>
        <Pressable onPress={() => checkAppUpdate(true)} style={[styles.btn, { backgroundColor: palette.violet, marginTop: 10 }]}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Periksa Pembaruan Aplikasi</Text>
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
    gap: 10,
    padding: 10,
    borderRadius: Radius.md,
  },
  swatchDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 3 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { paddingVertical: 12, borderRadius: Radius.pill, alignItems: 'center' },
});
