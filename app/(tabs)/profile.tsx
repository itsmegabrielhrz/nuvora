import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Archive,
  BadgeCheck,
  BarChart3,
  Bell,
  ChevronRight,
  Clock,
  Crown,
  Globe,
  LogOut,
  Moon,
  Palette,
  Settings,
  Shield,
  Sun,
  Users,
} from 'lucide-react-native';
import { resolveMediaUrl } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { Radius, useNuvoraTheme } from '@/theme/tokens';

export default function ProfileScreen() {
  const { user, theme, locale, setTheme, setLocale, logout } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  if (!user) return null;

  const accent = user.accent_color || palette.violet;
  const xpPct = Math.min(100, Math.round(((user.total_xp % 150) / 150) * 100));

  const menuItems = [
    { label: t(locale, 'friends'), Icon: Users, route: '/(tabs)/friends-tab' },
    { label: 'Time Capsule', Icon: Clock, route: '/time-capsule' },
    { label: 'Privacy Center', Icon: Shield, route: '/privacy' },
    { label: t(locale, 'identityStudio'), Icon: Palette, route: '/identity-studio' },
    { label: t(locale, 'moodspace'), Icon: Sun, route: '/moodspace' },
    { label: t(locale, 'memoryLane'), Icon: Archive, route: '/memory-lane' },
    { label: t(locale, 'creatorSpace'), Icon: BarChart3, route: '/creator-space' },
    { label: t(locale, 'subscription'), Icon: Crown, route: '/subscription' },
    { label: t(locale, 'notifications'), Icon: Bell, route: '/(tabs)/alerts' },
    { label: t(locale, 'settings'), Icon: Settings, route: '/settings' },
  ];

  const cycleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark');
  };

  const coverUri = resolveMediaUrl(user.cover_url);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }}>
      <View style={[styles.profileCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        {coverUri ? (
          <Image source={{ uri: coverUri }} style={styles.banner} resizeMode="cover" />
        ) : (
          <View style={[styles.banner, { backgroundColor: accent }]} />
        )}
        <View style={styles.profileBody}>
          <View style={[styles.avatarWrap, { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }]}>
            <Avatar uri={user.avatar_url} name={user.display_name} size={74} />
            <Pressable
              onPress={() => router.push('/identity-studio')}
              style={{ backgroundColor: palette.violet, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}
            >
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Edit Profile &amp; Photos</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.name, { color: palette.text }]}>{user.display_name}</Text>
            {Boolean(user.is_verified) && <BadgeCheck size={18} color={palette.mint} />}
          </View>
          <Text style={{ color: palette.muted }}>@{user.username} · Level {user.level}</Text>
          {user.bio ? <Text style={{ color: palette.text, marginTop: 8 }}>{user.bio}</Text> : null}

          <View style={styles.statsRow}>
            {[
              ['Posts', user.posts_count],
              ['Friends', user.friends_count],
            ].map(([lbl, val]) => (
              <View key={String(lbl)} style={{ alignItems: 'center' }}>
                <Text style={{ color: palette.text, fontWeight: '800', fontSize: 16 }}>{val}</Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>{lbl}</Text>
              </View>
            ))}
          </View>

          <View style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ color: palette.muted, fontSize: 12 }}>Social Journey ({user.total_xp} XP)</Text>
              <Text style={{ color: palette.mint, fontSize: 12, fontWeight: '700' }}>{xpPct}%</Text>
            </View>
            <View style={[styles.progressBg, { backgroundColor: palette.elevated }]}>
              <View style={[styles.progressFill, { width: `${xpPct}%`, backgroundColor: accent }]} />
            </View>
          </View>
        </View>
      </View>

      <View style={[styles.menuCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        {menuItems.map(({ label, Icon, route }) => (
          <Pressable key={route} onPress={() => router.push(route as any)} style={[styles.menuRow, { borderBottomColor: palette.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon size={19} color={palette.violet} />
              <Text style={{ color: palette.text, fontWeight: '600', fontSize: 15 }}>{label}</Text>
            </View>
            <ChevronRight size={18} color={palette.muted} />
          </Pressable>
        ))}

        <Pressable onPress={cycleTheme} style={[styles.menuRow, { borderBottomColor: palette.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Moon size={19} color={palette.mint} />
            <Text style={{ color: palette.text, fontWeight: '600', fontSize: 15 }}>Theme: {theme.toUpperCase()}</Text>
          </View>
          <ChevronRight size={18} color={palette.muted} />
        </Pressable>

        <Pressable onPress={() => setLocale(locale === 'en' ? 'id' : 'en')} style={[styles.menuRow, { borderBottomColor: palette.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Globe size={19} color={palette.mint} />
            <Text style={{ color: palette.text, fontWeight: '600', fontSize: 15 }}>Language: {locale.toUpperCase()}</Text>
          </View>
          <ChevronRight size={18} color={palette.muted} />
        </Pressable>

        <Pressable onPress={logout} style={[styles.menuRow, { borderBottomWidth: 0 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <LogOut size={19} color={palette.danger} />
            <Text style={{ color: palette.danger, fontWeight: '700', fontSize: 15 }}>{t(locale, 'signOut')}</Text>
          </View>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  profileCard: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden', marginBottom: 14 },
  banner: { height: 96 },
  profileBody: { padding: 16, paddingTop: 0 },
  avatarWrap: { marginTop: -36, marginBottom: 8 },
  name: { fontSize: 20, fontWeight: '800' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.18)' },
  progressBg: { height: 8, borderRadius: 99, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 99 },
  menuCard: { borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderBottomWidth: 1 },
});
