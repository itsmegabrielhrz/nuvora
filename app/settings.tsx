import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { apiRequest } from '@/api/client';
import { checkAppUpdate } from '@/services/appUpdater';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function SettingsScreen() {
  const { theme, locale, setTheme, setLocale, logout } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const [vis, setVis] = useState<'public' | 'friends' | 'private'>('public');

  const savePrefs = async (nextTheme = theme, nextLocale = locale, nextVis = vis) => {
    try {
      await apiRequest('/settings', { method: 'POST', body: { theme: nextTheme, locale: nextLocale, profile_visibility: nextVis } });
      Alert.alert('Saved', 'Your preferences have been updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14 }}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Appearance Theme</Text>
        <View style={styles.row}>
          {(['system', 'dark', 'light'] as const).map((th) => (
            <Pressable
              key={th}
              onPress={() => { setTheme(th); savePrefs(th, locale, vis); }}
              style={[styles.chip, { backgroundColor: theme === th ? palette.violetSoft : palette.elevated, borderColor: theme === th ? palette.violet : palette.border }]}
            >
              <Text style={{ color: theme === th ? palette.violet : palette.text, fontWeight: '700' }}>{th.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.title, { color: palette.text, marginTop: 18 }]}>Language</Text>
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

        <Text style={[styles.title, { color: palette.text, marginTop: 18 }]}>Profile Visibility</Text>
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

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>NUVORA App v{Constants.expoConfig?.version || '1.3.0'}</Text>
        <Pressable onPress={() => checkAppUpdate(true)} style={[styles.btn, { backgroundColor: palette.violet, marginTop: 10 }]}>
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Check for App Updates</Text>
        </Pressable>
        <Pressable onPress={logout} style={[styles.btn, { backgroundColor: palette.dangerSoft, marginTop: 10 }]}>
          <Text style={{ color: palette.danger, fontWeight: '700' }}>Sign Out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, borderWidth: 1, padding: 16, marginBottom: 14 },
  title: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.pill, borderWidth: 1 },
  btn: { paddingVertical: 12, borderRadius: Radius.pill, alignItems: 'center' },
});
