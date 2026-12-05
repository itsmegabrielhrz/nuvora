import React, { useMemo } from 'react';
import { PanResponder, View } from 'react-native';
import { useRouter } from 'expo-router';

const TAB_ORDER = [
  '/(tabs)',
  '/(tabs)/reels',
  '/(tabs)/friends-tab',
  '/(tabs)/menu',
] as const;

interface SwipeTabViewProps {
  currentIndex: number;
  children: React.ReactNode;
}

/**
 * Smooth horizontal swipe navigation across the 4 primary tabs:
 * Home <-> Reels <-> Friends <-> Menu
 */
export function SwipeTabView({ currentIndex, children }: SwipeTabViewProps) {
  const router = useRouter();

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, g) =>
          Math.abs(g.dx) > 36 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
        onPanResponderRelease: (_evt, g) => {
          if (Math.abs(g.dx) < 72) return;
          if (g.dx < 0 && currentIndex < TAB_ORDER.length - 1) {
            router.navigate(TAB_ORDER[currentIndex + 1] as any);
          } else if (g.dx > 0 && currentIndex > 0) {
            router.navigate(TAB_ORDER[currentIndex - 1] as any);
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
