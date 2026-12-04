import React from 'react';
import { Tabs } from 'expo-router';
import { Compass, Home, Layers, MessageCircle, User } from 'lucide-react-native';
import { t } from '@/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useNuvoraTheme } from '@/theme/tokens';

export default function TabsLayout() {
  const { theme, locale, unreadMessages } = useAppStore();
  const palette = useNuvoraTheme(theme);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.text,
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
        },
        tabBarActiveTintColor: palette.violet,
        tabBarInactiveTintColor: palette.muted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t(locale, 'home'),
          headerTitle: 'NUVORA',
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t(locale, 'explore'),
          tabBarIcon: ({ color, size }) => <Compass color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="communities"
        options={{
          title: t(locale, 'communities'),
          tabBarIcon: ({ color, size }) => <Layers color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: t(locale, 'messages'),
          tabBarBadge: unreadMessages > 0 ? unreadMessages : undefined,
          tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t(locale, 'profile'),
          tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
