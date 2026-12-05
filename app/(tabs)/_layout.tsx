import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Bell, Film, Home, Menu, MessageCircle, Radio, Users } from 'lucide-react-native';
import { Avatar } from '@/components/Avatar';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 12 }}>
      <Pressable
        onPress={() => router.push('/live')}
        style={{ position: 'relative', padding: 5 }}
        accessibilityLabel="Live Studio"
      >
        <Radio size={21} color={palette.danger} />
      </Pressable>
      <Pressable
        onPress={() => router.navigate('/(tabs)/alerts')}
        style={{ position: 'relative', padding: 5 }}
        accessibilityLabel="Notifications"
      >
        <Bell size={21} color={palette.text} />
        {unreadNotifs > 0 && (
          <View style={{ position: 'absolute', top: 0, right: 0, backgroundColor: palette.violet, borderRadius: 9, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>{unreadNotifs}</Text>
          </View>
        )}
      </Pressable>
      <Pressable
        onPress={() => router.navigate('/(tabs)/messages')}
        style={{ position: 'relative', padding: 5 }}
        accessibilityLabel="Messages"
      >
        <MessageCircle size={21} color={palette.text} />
        {unreadMessages > 0 && (
          <View style={{ position: 'absolute', top: 0, right: 0, backgroundColor: palette.mint, borderRadius: 9, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ color: '#11131B', fontSize: 10, fontWeight: '800' }}>{unreadMessages}</Text>
          </View>
        )}
      </Pressable>
      {hasUser && (
        <Pressable
          onPress={() => router.navigate('/(tabs)/profile')}
          style={{ marginLeft: 2, borderRadius: 99, borderWidth: 1.5, borderColor: palette.violet, padding: 1 }}
          accessibilityLabel="My Profile"
        >
          <Avatar uri={avatarUrl} name={displayName} size={28} />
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

  const renderHeaderRight = useCallback(() => <HeaderActions />, []);

  return (
    <Tabs
      screenOptions={{
        lazy: true,
        freezeOnBlur: true,
        animation: 'none',
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.text,
        headerShadowVisible: false,
        headerRight: renderHeaderRight,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
          height: 60,
          paddingBottom: 6,
          paddingTop: 6,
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
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="reels"
        options={{
          title: t(locale, 'reels'),
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Film color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="friends-tab"
        options={{
          title: t(locale, 'friends'),
          headerTitle: t(locale, 'friends'),
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: 'Menu',
          headerTitle: 'Menu',
          tabBarIcon: ({ color, size }) => <Menu color={color} size={size} />,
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
