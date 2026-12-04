import React, { useMemo } from 'react';
import { PanResponder, View } from 'react-native';
import { useRouter } from 'expo-router';

const TAB_ORDER = [
  '/(tabs)',
  '/(tabs)/reels',
  '/(tabs)/communities',
  '/(tabs)/messages',
  '/(tabs)/explore',
  '/(tabs)/alerts',
  '/(tabs)/profile',
] as const;

interface SwipeTabViewProps {
  currentIndex: number;
  children: React.ReactNode;
}

/**
 * Enables smooth horizontal swipe navigation across primary tabs:
 * Home <-> Reels <-> Groups <-> Messages <-> Explore <-> Alerts <-> Profile
 */
export function SwipeTabView({ currentIndex, children }: SwipeTabViewProps) {
  const router = useRouter();

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, g) =>
          Math.abs(g.dx) > 28 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onPanResponderRelease: (_evt, g) => {
          if (Math.abs(g.dx) < 68) return;
          if (g.dx < 0 && currentIndex < TAB_ORDER.length - 1) {
            router.replace(TAB_ORDER[currentIndex + 1] as any);
          } else if (g.dx > 0 && currentIndex > 0) {
            router.replace(TAB_ORDER[currentIndex - 1] as any);
          }
        },
      }),
    [currentIndex, router]
  );

  return (
    <View style={{ flex: 1 }} {...panResponder.panHandlers}>
      {children}
    </View>
  );
}
