import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder } from 'react-native';
import { useRouter } from 'expo-router';
import { isListScrolling } from '@/lib/perfBus';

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
 * Zero-latency horizontal swipe navigation across the 4 primary tabs:
 * Home <-> Reels <-> Friends <-> Menu
 * - Guarded against vertical scroll hijacking (perfBus + 2.1x axis ratio)
 * - Velocity-aware flick commit + GPU-driven micro edge-pull feedback
 */
export function SwipeTabView({ currentIndex, children }: SwipeTabViewProps) {
  const router = useRouter();
  const dragX = useRef(new Animated.Value(0)).current;
  const indexRef = useRef(currentIndex);
  indexRef.current = currentIndex;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, g) => {
          if (isListScrolling()) return false;
          if (g.numberActiveTouches !== 1) return false;
          const idx = indexRef.current;
          // Never steal outward swipes at edge tabs so OS back-gesture / horizontal carousels work cleanly
          if (idx === 0 && g.dx > 0) return false;
          if (idx === TAB_ORDER.length - 1 && g.dx < 0) return false;
          const absX = Math.abs(g.dx);
          const absY = Math.abs(g.dy);
          return absX > 18 && absX > absY * 2.1;
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_evt, g) => {
          // Subtle GPU-composited drag feedback clamped to +-26px
          const clamped = Math.max(-26, Math.min(26, g.dx * 0.24));
          dragX.setValue(clamped);
        },
        onPanResponderRelease: (_evt, g) => {
          const idx = indexRef.current;
          const absX = Math.abs(g.dx);
          const absVx = Math.abs(g.vx);
          const triggered = absX >= 64 || (absVx >= 0.45 && absX >= 24);

          if (triggered) {
            if (g.dx < 0 && idx < TAB_ORDER.length - 1) {
              dragX.setValue(0);
              router.navigate(TAB_ORDER[idx + 1] as any);
              return;
            }
            if (g.dx > 0 && idx > 0) {
              dragX.setValue(0);
              router.navigate(TAB_ORDER[idx - 1] as any);
              return;
            }
          }

          Animated.spring(dragX, {
            toValue: 0,
            useNativeDriver: true,
            speed: 28,
            bounciness: 0,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragX, {
            toValue: 0,
            useNativeDriver: true,
            speed: 28,
            bounciness: 0,
          }).start();
        },
      }),
    [dragX, router]
  );

  return (
    <Animated.View
      style={{ flex: 1, transform: [{ translateX: dragX }] }}
      {...panResponder.panHandlers}
    >
      {children}
    </Animated.View>
  );
}
