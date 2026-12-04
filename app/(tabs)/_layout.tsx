import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Bell, Film, Home, Menu, MessageCircle, Radio, Users } from 'lucide-react-native';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

export default function TabsLayout() {
  const { theme, locale, unreadMessages, unreadNotifs } = useAppStore();
  const palette = useNuvoraTheme(theme);
  const router = useRouter();

  const HeaderActions = () => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 14 }}>
      <Pressable
        onPress={() => router.push('/live')}
        style={{ position: 'relative', padding: 6 }}
        accessibilityLabel="Live Studio"
      >
        <Radio size={22} color={palette.danger} />
      </Pressable>
      <Pressable
        onPress={() => router.push('/(tabs)/alerts')}
        style={{ position: 'relative', padding: 6 }}
        accessibilityLabel="Notifications"
      >
        <Bell size={22} color={palette.text} />
        {unreadNotifs > 0 && (
          <View style={{ position: 'absolute', top: 1, right: 1, backgroundColor: palette.violet, borderRadius: 9, minWidth: 17, height: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>{unreadNotifs}</Text>
          </View>
        )}
      </Pressable>
      <Pressable
        onPress={() => router.push('/(tabs)/messages')}
        style={{ position: 'relative', padding: 6 }}
        accessibilityLabel="Messages"
      >
        <MessageCircle size={22} color={palette.text} />
        {unreadMessages > 0 && (
          <View style={{ position: 'absolute', top: 1, right: 1, backgroundColor: palette.mint, borderRadius: 9, minWidth: 17, height: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ color: '#11131B', fontSize: 10, fontWeight: '800' }}>{unreadMessages}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.text,
        headerShadowVisible: false,
        headerRight: () => <HeaderActions />,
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
