import React, { useCallback } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, Film, Home, Menu, MessageCircle, Radio, Users } from 'lucide-react-native';
import { Avatar } from '@/components/Avatar';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

function formatBadge(n: number): string {
  return n > 99 ? '99+' : String(n);
}

function NavIcon({
  focused,
  pillBg,
  children,
}: {
  focused: boolean;
  pillBg: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.navPill, focused && { backgroundColor: pillBg }]}>
      {children}
    </View>
  );
}

// Memoized external header component so Tabs never unmount/remount header or Avatar on tab switch or badge poll
const HeaderActions = React.memo(function HeaderActions() {
  const theme = useAppStore((s) => s.theme);
  const avatarUrl = useAppStore((s) => s.user?.avatar_url ?? null);
  const displayName = useAppStore((s) => s.user?.display_name ?? '');
  const hasUser = useAppStore((s) => Boolean(s.user));
  const unreadNotifs = useAppStore((s) => s.unreadNotifs);
  const unreadMessages = useAppStore((s) => s.unreadMessages);
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  return (
    <View style={styles.headerActions}>
      <Pressable
        onPress={() => router.push('/live')}
        android_ripple={{ color: palette.ripple, borderless: true, radius: 22 }}
        hitSlop={4}
        style={({ pressed }) => [styles.headerBtn, { opacity: pressed ? 0.72 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Live Studio"
      >
        <Radio size={21} color={palette.danger} strokeWidth={2.1} />
      </Pressable>
      <Pressable
        onPress={() => router.navigate('/(tabs)/alerts')}
        android_ripple={{ color: palette.ripple, borderless: true, radius: 22 }}
        hitSlop={4}
        style={({ pressed }) => [styles.headerBtn, { opacity: pressed ? 0.72 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Notifications"
      >
        <Bell size={21} color={palette.text} strokeWidth={2} />
        {unreadNotifs > 0 && (
          <View style={[styles.badge, { backgroundColor: palette.violet, borderColor: palette.surface }]}>
            <Text style={styles.badgeTextLight}>{formatBadge(unreadNotifs)}</Text>
          </View>
        )}
      </Pressable>
      <Pressable
        onPress={() => router.navigate('/(tabs)/messages')}
        android_ripple={{ color: palette.ripple, borderless: true, radius: 22 }}
        hitSlop={4}
        style={({ pressed }) => [styles.headerBtn, { opacity: pressed ? 0.72 : 1 }]}
        accessibilityRole="button"
        accessibilityLabel="Messages"
      >
        <MessageCircle size={21} color={palette.text} strokeWidth={2} />
        {unreadMessages > 0 && (
          <View style={[styles.badge, { backgroundColor: palette.mint, borderColor: palette.surface }]}>
            <Text style={styles.badgeTextDark}>{formatBadge(unreadMessages)}</Text>
          </View>
        )}
      </Pressable>
      {hasUser && (
        <Pressable
          onPress={() => router.navigate('/(tabs)/profile')}
          android_ripple={{ color: palette.ripple, borderless: true, radius: 22 }}
          hitSlop={4}
          style={({ pressed }) => [
            styles.avatarBtn,
            { borderColor: palette.violet, opacity: pressed ? 0.8 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="My Profile"
        >
          <Avatar uri={avatarUrl} name={displayName} size={30} />
        </Pressable>
      )}
    </View>
  );
});

export default function TabsLayout() {
  const theme = useAppStore((s) => s.theme);
  const locale = useAppStore((s) => s.locale);
  const triggerHomeRefresh = useAppStore((s) => s.triggerHomeRefresh);
  const palette = useNuvoraTheme(theme);
  const insets = useSafeAreaInsets();

  const renderHeaderRight = useCallback(() => <HeaderActions />, []);
  const bottomPad = Math.max(8, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        lazy: true,
        freezeOnBlur: true,
        animation: 'none',
        headerStyle: {
          backgroundColor: palette.surface,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: palette.border,
        },
        headerTitleStyle: {
          fontWeight: '800',
          fontSize: 19,
          letterSpacing: 0.4,
        },
        headerTintColor: palette.text,
        headerShadowVisible: false,
        headerRight: renderHeaderRight,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: (Platform.OS === 'android' ? 66 : 62) + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 8,
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2,
        },
        tabBarActiveTintColor: palette.violet,
        tabBarInactiveTintColor: palette.muted,
      }}
    >
      {/* 4 Clean Primary Bottom Tabs: Home, Reels, Friends, Menu */}
      <Tabs.Screen
        name="index"
        listeners={({ navigation }) => ({
          tabPress: () => {
            // Only reload Home when tapping Home while already on Home; switching from another tab is instant
            if (navigation.isFocused()) {
              triggerHomeRefresh();
            }
          },
        })}
        options={{
          title: t(locale, 'home'),
          headerTitle: 'NUVORA',
          headerTitleStyle: { fontWeight: '900', fontSize: 20, letterSpacing: 1.2 },
          tabBarIcon: ({ color, focused }) => (
            <NavIcon focused={focused} pillBg={palette.violetSoft}>
              <Home color={color} size={21} strokeWidth={focused ? 2.4 : 1.9} />
            </NavIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="reels"
        options={{
          title: t(locale, 'reels'),
          headerShown: false,
          tabBarIcon: ({ color, focused }) => (
            <NavIcon focused={focused} pillBg={palette.violetSoft}>
              <Film color={color} size={21} strokeWidth={focused ? 2.4 : 1.9} />
            </NavIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="friends-tab"
        options={{
          title: t(locale, 'friends'),
          headerTitle: t(locale, 'friends'),
          tabBarIcon: ({ color, focused }) => (
            <NavIcon focused={focused} pillBg={palette.violetSoft}>
              <Users color={color} size={21} strokeWidth={focused ? 2.4 : 1.9} />
            </NavIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: 'Menu',
          headerTitle: 'Menu',
          tabBarIcon: ({ color, focused }) => (
            <NavIcon focused={focused} pillBg={palette.violetSoft}>
              <Menu color={color} size={21} strokeWidth={focused ? 2.4 : 1.9} />
            </NavIcon>
          ),
        }}
      />

      {/* Secondary routes accessible from Menu & Top Header (hidden from bottom tab bar) */}
      <Tabs.Screen name="communities" options={{ href: null, title: t(locale, 'groups') }} />
      <Tabs.Screen name="messages" options={{ href: null, title: t(locale, 'messages') }} />
      <Tabs.Screen name="explore" options={{ href: null, title: t(locale, 'explore') }} />
      <Tabs.Screen name="alerts" options={{ href: null, title: t(locale, 'alerts') }} />
      <Tabs.Screen name="profile" options={{ href: null, title: t(locale, 'profile') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 10 },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarBtn: {
    marginLeft: 4,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 3,
    right: 2,
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
  },
  badgeTextLight: { color: '#FFF', fontSize: 9, fontWeight: '800' },
  badgeTextDark: { color: '#0B0C10', fontSize: 9, fontWeight: '800' },
  navPill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
