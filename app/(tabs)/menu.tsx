import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Archive,
  BadgeCheck,
  BarChart3,
  Bell,
  Briefcase,
  ChevronRight,
  Compass,
  Crown,
  Layers,
  Lock,
  LogOut,
  MessageCircle,
  Palette,
  Radio,
  Settings,
  Shield,
  Sun,
  Wallet,
} from 'lucide-react-native';
import { apiRequest } from '@/api/client';
import { Avatar } from '@/components/Avatar';
import { StyledName } from '@/components/StyledName';
import { SwipeTabView } from '@/components/SwipeTabView';
import { useAppStore } from '@/store/useAppStore';
import { Elevation, PAID_THEMES, Radius, THEME_OPTIONS, ThemePreference, useNuvoraTheme } from '@/theme/tokens';

export default function MenuHubScreen() {
  const user = useAppStore((s) => s.user);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const unreadNotifs = useAppStore((s) => s.unreadNotifs);
  const unreadMessages = useAppStore((s) => s.unreadMessages);
  const logout = useAppStore((s) => s.logout);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  if (!user) return null;

  const isPrem = Boolean(user.admin_role || user.subscription_tier === 'plus' || user.subscription_tier === 'creator');

  const pickTheme = (next: ThemePreference) => {
    if (PAID_THEMES.includes(next) && !isPrem) {
      router.push('/subscription');
      return;
    }
    setTheme(next);
    apiRequest('/settings', { method: 'POST', body: { theme: next } }).catch(() => {});
  };

  const sections = [
    {
      title: 'Jelajah & Sosial',
      items: [
        { label: 'Live Studio', desc: 'Live Kamera & Game', Icon: Radio, route: '/live', badge: 0 },
        { label: 'Halaman (Pages)', desc: 'Kreator, brand & bisnis', Icon: Briefcase, route: '/pages', badge: 0 },
        { label: 'Groups', desc: 'Grup publik & privat', Icon: Layers, route: '/(tabs)/communities', badge: 0 },
        { label: 'Explore', desc: 'Cari orang & tren', Icon: Compass, route: '/(tabs)/explore', badge: 0 },
        { label: 'Alerts', desc: 'Notifikasi aktivitas', Icon: Bell, route: '/(tabs)/alerts', badge: unreadNotifs },
        { label: 'Messages', desc: 'Pesan langsung & grup', Icon: MessageCircle, route: '/(tabs)/messages', badge: unreadMessages },
      ],
    },
    {
      title: 'Studio & Fitur NUVORA',
      items: [
        { label: 'Identity Studio', desc: 'Foto, cover & bio', Icon: Palette, route: '/identity-studio', badge: 0 },
        { label: 'MoodSpace', desc: 'Bagikan mood 24 jam', Icon: Sun, route: '/moodspace', badge: 0 },
        { label: 'Time Capsule', desc: 'Kapsul waktu digital', Icon: Lock, route: '/time-capsule', badge: 0 },
        { label: 'Memory Lane', desc: 'Arsip kenangan privat', Icon: Archive, route: '/memory-lane', badge: 0 },
        { label: 'Creator Space', desc: 'Analitik & XP Level', Icon: BarChart3, route: '/creator-space', badge: 0 },
      ],
    },
    {
      title: 'Akun & Pengaturan',
      items: [
        { label: 'NUVORA Plus & QRIS', desc: 'Paket, Dompet & Monetisasi', Icon: Wallet, route: '/subscription', badge: 0 },
        { label: 'Privacy Center', desc: 'Pengikut & privasi DM', Icon: Shield, route: '/privacy', badge: 0 },
        { label: 'Settings', desc: 'Tema, bahasa & update', Icon: Settings, route: '/settings', badge: 0 },
        ...(user.admin_role ? [{ label: 'Admin Panel', desc: 'Kelola user & sistem', Icon: Shield, route: '/admin', badge: 0 }] : []),
      ],
    },
  ];

  return (
    <SwipeTabView currentIndex={3}>
      <ScrollView style={{ flex: 1, backgroundColor: palette.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {/* Profile Shortcut Card */}
        <Pressable
          onPress={() => router.navigate('/(tabs)/profile')}
          android_ripple={{ color: palette.ripple }}
          style={({ pressed }) => [
            styles.profileCard,
            palette.mode === 'light' && Elevation.card,
            { backgroundColor: palette.surface, borderColor: palette.border, opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <Avatar uri={user.avatar_url} name={user.display_name} size={54} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <StyledName
                name={user.display_name}
                nameColor={user.name_color}
                nameGradient={user.name_gradient}
                nameFont={user.name_font}
                nameEffect={user.name_effect}
                fallbackColor={palette.text}
                fontSize={16}
                fontWeight="800"
              />
              {Boolean(user.is_verified) && <BadgeCheck size={16} color={palette.mint} />}
            </View>
            <Text style={{ color: palette.muted, fontSize: 13, marginTop: 2 }}>@{user.username} · Level {user.level}</Text>
          </View>
          <ChevronRight size={20} color={palette.muted} />
        </Pressable>

        {/* Quick Theme Switcher */}
        <View style={{ marginBottom: 18 }}>
          <Text style={[styles.sectionTitle, { color: palette.muted }]}>Tema Tampilan</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => pickTheme(opt.key)}
                  android_ripple={{ color: palette.ripple }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 7,
                    paddingHorizontal: 13,
                    minHeight: 40,
                    borderRadius: Radius.pill,
                    backgroundColor: active ? palette.violetSoft : palette.surface,
                    borderWidth: active ? 1.5 : 1,
                    borderColor: active ? palette.violet : palette.border,
                    opacity: pressed ? 0.85 : 1,
                    overflow: 'hidden',
                  })}
                >
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: opt.previewBg, borderWidth: 2.5, borderColor: opt.previewAccent }} />
                  <Text style={{ color: active ? palette.violet : palette.text, fontWeight: '700', fontSize: 12 }}>
                    {opt.label}
                  </Text>
                  {opt.isPaid && !isPrem && <Crown size={12} color="#F59E0B" />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Grouped 2-Column Feature Sections */}
        {sections.map((sec) => (
          <View key={sec.title} style={{ marginBottom: 18 }}>
            <Text style={[styles.sectionTitle, { color: palette.muted }]}>{sec.title}</Text>
            <View style={styles.grid}>
              {sec.items.map(({ label, desc, Icon, route, badge }) => (
                <Pressable
                  key={route}
                  onPress={() => (route.startsWith('/(tabs)/') ? router.navigate(route as any) : router.push(route as any))}
                  android_ripple={{ color: palette.ripple }}
                  style={({ pressed }) => [
                    styles.tile,
                    palette.mode === 'light' && Elevation.card,
                    { backgroundColor: palette.surface, borderColor: palette.border, opacity: pressed ? 0.88 : 1 },
                  ]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={[styles.tileIconBox, { backgroundColor: palette.violetSoft }]}>
                      <Icon size={20} color={palette.violet} />
                    </View>
                    {badge > 0 && (
                      <View style={{ backgroundColor: palette.violet, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2 }}>
                        <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>{badge > 99 ? '99+' : badge}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 14, marginTop: 12 }}>{label}</Text>
                  <Text style={{ color: palette.muted, fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>{desc}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}

        <Pressable
          onPress={logout}
          android_ripple={{ color: palette.dangerSoft }}
          accessibilityRole="button"
          accessibilityLabel="Sign Out"
          style={({ pressed }) => [styles.logoutBtn, { backgroundColor: palette.dangerSoft, opacity: pressed ? 0.85 : 1 }]}
        >
          <LogOut size={18} color={palette.danger} />
          <Text style={{ color: palette.danger, fontWeight: '800', fontSize: 15 }}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SwipeTabView>
  );
}

const styles = StyleSheet.create({
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, borderWidth: 1, marginBottom: 18, overflow: 'hidden' },
  sectionTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 10, marginLeft: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48.2%', padding: 14, borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  tileIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  logoutBtn: { marginTop: 8, minHeight: 48, borderRadius: Radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
});
