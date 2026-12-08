import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Image, Keyboard, PanResponder, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Polygon, Rect } from 'react-native-svg';
import { getSiteOrigin } from '@/api/client';
import { isListScrolling, isReducedMotionPreferred } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';
import { SHIMEJI_THEMES, ThemePalette, ThemePreference, useNuvoraTheme } from '@/theme/tokens';

const PET_SIZE = 72;

const KUROMI_SEQ: Record<string, string[]> = {
  stand: ['0000'],
  walk: ['0001', '0003', '0005', '0007', '0009'],
  climb: ['0041', '0045', '0049'],
  bounce: ['0097', '0100', '0103', '0106'],
  drag: ['0118', '0121', '0124'],
  fall: ['0117'],
  idle: ['0158', '0162', '0166'],
};

const QUOTES: Record<string, string[]> = {
  kuromi: ['Baku! 💜', 'Hehe~ 🖤', 'Kuromi Squad!', 'Geser aku yuk!', 'Manjat yuk!'],
  neko: ['Meow~ 🐾', 'Purr~', 'Main bareng yuk!'],
  cinnamoroll: ['Fluffy~ ☁️', 'Terbang yuk!'],
  pikachu: ['Pika Pika! ⚡', 'Chu~ ✨'],
  hatsune: ['39! ♪', 'Miku-Miku! 💎'],
  winter: ['Dingin~ ❄️', 'Salju turun!'],
  cartoon: ['POW! 💥', 'Halo teman!'],
  cartoon_dark: ['ZAP! ⚡', 'Dark Comic!'],
  cyber: ['NEON SYNC', 'SYSTEM OK'],
};

const MascotVector = React.memo(function MascotVector({ theme }: { theme: ThemePreference }) {
  if (theme === 'cinnamoroll') {
    return (
      <Svg width={PET_SIZE} height={PET_SIZE} viewBox="0 0 80 80">
        <Ellipse cx="14" cy="46" rx="13" ry="7" fill="#FFF" stroke="#38BDF8" strokeWidth="2.5" />
        <Ellipse cx="66" cy="46" rx="13" ry="7" fill="#FFF" stroke="#38BDF8" strokeWidth="2.5" />
        <Circle cx="40" cy="44" r="22" fill="#FFF" stroke="#38BDF8" strokeWidth="2.5" />
        <Circle cx="32" cy="42" r="3.2" fill="#0EA5E9" />
        <Circle cx="48" cy="42" r="3.2" fill="#0EA5E9" />
        <Ellipse cx="26" cy="48" rx="4" ry="2.5" fill="#FBCFE8" />
        <Ellipse cx="54" cy="48" rx="4" ry="2.5" fill="#FBCFE8" />
        <Path d="M36 47 Q40 51 44 47" fill="none" stroke="#16304A" strokeWidth="2" strokeLinecap="round" />
      </Svg>
    );
  }
  if (theme === 'pikachu') {
    return (
      <Svg width={PET_SIZE} height={PET_SIZE} viewBox="0 0 80 80">
        <Polygon points="22,30 16,6 34,24" fill="#FACC15" stroke="#1C1917" strokeWidth="2.5" />
        <Polygon points="58,30 64,6 46,24" fill="#FACC15" stroke="#1C1917" strokeWidth="2.5" />
        <Circle cx="40" cy="46" r="22" fill="#FACC15" stroke="#1C1917" strokeWidth="2.5" />
        <Circle cx="32" cy="43" r="3.2" fill="#1C1917" />
        <Circle cx="48" cy="43" r="3.2" fill="#1C1917" />
        <Circle cx="24" cy="50" r="4.5" fill="#EF4444" />
        <Circle cx="56" cy="50" r="4.5" fill="#EF4444" />
        <Path d="M36 50 Q40 53 44 50" fill="none" stroke="#1C1917" strokeWidth="2" />
      </Svg>
    );
  }
  if (theme === 'hatsune') {
    return (
      <Svg width={PET_SIZE} height={PET_SIZE} viewBox="0 0 80 80">
        <Path d="M16 32 Q6 56 14 72" stroke="#00D2C6" strokeWidth="10" strokeLinecap="round" fill="none" />
        <Path d="M64 32 Q74 56 66 72" stroke="#00D2C6" strokeWidth="10" strokeLinecap="round" fill="none" />
        <Circle cx="40" cy="42" r="22" fill="#FFF3EB" stroke="#00D2C6" strokeWidth="3" />
        <Path d="M18 38 Q40 16 62 38" fill="#00D2C6" />
        <Circle cx="32" cy="44" r="3.4" fill="#0D9488" />
        <Circle cx="48" cy="44" r="3.4" fill="#0D9488" />
        <Circle cx="25" cy="49" r="3" fill="#FF3B8D" opacity={0.65} />
        <Circle cx="55" cy="49" r="3" fill="#FF3B8D" opacity={0.65} />
      </Svg>
    );
  }
  if (theme === 'winter') {
    return (
      <Svg width={PET_SIZE} height={PET_SIZE} viewBox="0 0 80 80">
        <Circle cx="40" cy="54" r="18" fill="#FFF" stroke="#38BDF8" strokeWidth="2.5" />
        <Circle cx="40" cy="30" r="14" fill="#FFF" stroke="#38BDF8" strokeWidth="2.5" />
        <Rect x="28" y="39" width="24" height="5" rx="2.5" fill="#0284C7" />
        <Circle cx="35" cy="28" r="2.2" fill="#0F233C" />
        <Circle cx="45" cy="28" r="2.2" fill="#0F233C" />
        <Polygon points="40,31 48,33 40,35" fill="#FB923C" />
      </Svg>
    );
  }
  if (theme === 'cartoon' || theme === 'cartoon_dark') {
    const isDark = theme === 'cartoon_dark';
    return (
      <Svg width={PET_SIZE} height={PET_SIZE} viewBox="0 0 80 80">
        <Rect x="18" y="18" width="44" height="44" rx="16" fill={isDark ? '#7C4DFF' : '#FFD84D'} stroke={isDark ? '#05050A' : '#161622'} strokeWidth="3.5" />
        <Circle cx="32" cy="38" r="4" fill={isDark ? '#FFE047' : '#161622'} />
        <Circle cx="48" cy="38" r="4" fill={isDark ? '#FFE047' : '#161622'} />
        <Path d="M31 49 Q40 57 49 49" fill="none" stroke={isDark ? '#FFE047' : '#161622'} strokeWidth="3" strokeLinecap="round" />
      </Svg>
    );
  }
  if (theme === 'cyber') {
    return (
      <Svg width={PET_SIZE} height={PET_SIZE} viewBox="0 0 80 80">
        <Rect x="16" y="20" width="48" height="40" rx="12" fill="#0D1326" stroke="#00E5FF" strokeWidth="3" />
        <Rect x="25" y="31" width="30" height="12" rx="6" fill="#00E5FF" opacity={0.25} />
        <Circle cx="33" cy="37" r="3.5" fill="#00E5FF" />
        <Circle cx="47" cy="37" r="3.5" fill="#FF2E93" />
        <Line x1="40" y1="20" x2="40" y2="10" stroke="#00E5FF" strokeWidth="3" />
        <Circle cx="40" cy="9" r="3.5" fill="#FF2E93" />
      </Svg>
    );
  }
  // Default cute Mochi Neko
  return (
    <Svg width={PET_SIZE} height={PET_SIZE} viewBox="0 0 80 80">
      <Circle cx="40" cy="46" r="24" fill="#FFF" stroke="#EC4899" strokeWidth="3" />
      <Polygon points="20,30 26,12 36,24" fill="#FFF" stroke="#EC4899" strokeWidth="3" />
      <Polygon points="60,30 54,12 44,24" fill="#FFF" stroke="#EC4899" strokeWidth="3" />
      <Circle cx="31" cy="44" r="3.5" fill="#2A1B1E" />
      <Circle cx="49" cy="44" r="3.5" fill="#2A1B1E" />
      <Ellipse cx="24" cy="50" rx="4" ry="2.5" fill="#F9A8D4" />
      <Ellipse cx="56" cy="50" rx="4" ry="2.5" fill="#F9A8D4" />
      <Path d="M36 50 Q40 54 44 50" fill="none" stroke="#2A1B1E" strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
});

function ShimejiBuddy({
  index,
  total,
  theme,
  palette,
}: {
  index: number;
  total: number;
  theme: ThemePreference;
  palette: ThemePalette;
}) {
  const dims = useWindowDimensions();
  const floorY = Math.max(120, dims.height - 114);
  const usableW = Math.max(80, dims.width - PET_SIZE - 16);
  const startX = Math.round(8 + (usableW * (index + 0.5)) / Math.max(1, total));
  const baseSpeed = 2.0 + (index % 3) * 0.55;

  const posX = useRef(startX);
  const posY = useRef(floorY);
  const velX = useRef(index % 2 === 0 ? -baseSpeed : baseSpeed);
  const modeRef = useRef<'walk' | 'idle' | 'bounce' | 'drag' | 'fall' | 'climb'>('walk');
  const wallSideRef = useRef<'left' | 'right'>('left');
  const climbTicksRef = useRef(0);
  const dragOrigin = useRef({ x: 0, y: 0 });
  const movedRef = useRef(false);
  const lastFrameRef = useRef('0000');

  const animPos = useRef(new Animated.ValueXY({ x: posX.current, y: posY.current })).current;
  const bobAnim = useRef(new Animated.Value(0)).current;
  const winRef = useRef(dims);
  winRef.current = dims;
  const [facingRight, setFacingRight] = useState(velX.current > 0);
  const [kuromiFrame, setKuromiFrame] = useState('0000');
  const [speech, setSpeech] = useState<string | null>(null);

  useEffect(() => {
    let tick = index * 11;
    let frameIdx = index * 2;
    let appActive = AppState.currentState === 'active';
    let keyboardOpen = false;
    const appSub = AppState.addEventListener('change', (st) => {
      appActive = st === 'active';
    });
    const kbShowSub = Keyboard.addListener('keyboardDidShow', () => {
      keyboardOpen = true;
    });
    const kbHideSub = Keyboard.addListener('keyboardDidHide', () => {
      keyboardOpen = false;
    });

    const id = setInterval(() => {
      // Zero JS work while app is backgrounded, keyboard is open, reduced motion is enabled, or user is scrolling
      if (!appActive || keyboardOpen || isListScrolling() || isReducedMotionPreferred()) return;
      tick++;
      const win = winRef.current;
      const w = win.width;
      const curFloor = Math.max(120, win.height - 114);
      const m = modeRef.current;

      if (m === 'fall') {
        posY.current = Math.min(curFloor, posY.current + 14);
        animPos.setValue({ x: posX.current, y: posY.current });
        if (posY.current >= curFloor) {
          modeRef.current = 'bounce';
          setTimeout(() => {
            if (modeRef.current === 'bounce') modeRef.current = 'walk';
          }, 700);
        }
      } else if (m === 'climb') {
        posY.current = Math.max(82, posY.current - 5);
        climbTicksRef.current += 1;
        animPos.setValue({ x: posX.current, y: posY.current });
        bobAnim.setValue(tick % 2 === 0 ? -3 : 0);
        if (posY.current <= 94 || climbTicksRef.current > 30) {
          modeRef.current = 'fall';
          velX.current = wallSideRef.current === 'left' ? Math.abs(velX.current) : -Math.abs(velX.current);
          setFacingRight(velX.current > 0);
        }
      } else if (m === 'walk') {
        posX.current += velX.current;
        if (posX.current <= 8) {
          posX.current = 8;
          if (Math.random() < 0.32) {
            modeRef.current = 'climb';
            wallSideRef.current = 'left';
            climbTicksRef.current = 0;
            setFacingRight(false);
          } else {
            velX.current = Math.abs(velX.current);
            setFacingRight(true);
          }
        } else if (posX.current >= w - PET_SIZE - 8) {
          posX.current = w - PET_SIZE - 8;
          if (Math.random() < 0.32) {
            modeRef.current = 'climb';
            wallSideRef.current = 'right';
            climbTicksRef.current = 0;
            setFacingRight(true);
          } else {
            velX.current = -Math.abs(velX.current);
            setFacingRight(false);
          }
        }
        animPos.setValue({ x: posX.current, y: posY.current });
        bobAnim.setValue(tick % 2 === 0 ? -4 : 0);
        if (tick % 48 === 0) {
          modeRef.current = 'idle';
          bobAnim.setValue(0);
        }
      } else if (m === 'idle') {
        if (tick % 24 === 0) {
          modeRef.current = 'walk';
          if (Math.random() < 0.5) {
            velX.current = -velX.current;
            setFacingRight(velX.current > 0);
          }
        }
      } else if (m === 'bounce') {
        bobAnim.setValue(tick % 2 === 0 ? -12 : 0);
      }

      if (theme === 'kuromi') {
        const seq = KUROMI_SEQ[modeRef.current] || KUROMI_SEQ.stand;
        frameIdx = (frameIdx + 1) % seq.length;
        const nextFrame = seq[frameIdx];
        if (nextFrame !== lastFrameRef.current) {
          lastFrameRef.current = nextFrame;
          setKuromiFrame(nextFrame);
        }
      }
    }, 280);

    return () => {
      clearInterval(id);
      appSub.remove();
      kbShowSub.remove();
      kbHideSub.remove();
    };
  }, [index, theme, animPos, bobAnim]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
      onPanResponderGrant: () => {
        modeRef.current = 'drag';
        movedRef.current = false;
        dragOrigin.current = { x: posX.current, y: posY.current };
      },
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4) movedRef.current = true;
        const win = winRef.current;
        posX.current = Math.max(4, Math.min(win.width - PET_SIZE - 4, dragOrigin.current.x + g.dx));
        posY.current = Math.max(54, Math.min(win.height - PET_SIZE - 36, dragOrigin.current.y + g.dy));
        animPos.setValue({ x: posX.current, y: posY.current });
      },
      onPanResponderRelease: () => {
        if (!movedRef.current) {
          modeRef.current = 'bounce';
          const curTheme = useAppStore.getState().theme;
          const list = QUOTES[curTheme] || ['Halo!'];
          setSpeech(list[Math.floor(Math.random() * list.length)]);
          setTimeout(() => setSpeech(null), 1700);
          setTimeout(() => {
            if (modeRef.current === 'bounce') modeRef.current = 'walk';
          }, 1100);
        } else {
          modeRef.current = 'fall';
        }
      },
      onPanResponderTerminate: () => {
        modeRef.current = 'fall';
      },
    })
  ).current;

  const kuromiUrl = `${getSiteOrigin()}/assets/shimeji/kuromi/${kuromiFrame}.webp`;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.petWrap,
        {
          transform: [
            { translateX: animPos.x },
            { translateY: animPos.y },
          ],
        },
      ]}
    >
      {speech && (
        <View style={[styles.speechBubble, { backgroundColor: palette.surface, borderColor: palette.violet }]}>
          <Text style={{ color: palette.text, fontSize: 11, fontWeight: '800' }}>{speech}</Text>
        </View>
      )}
      <Animated.View
        style={{
          width: PET_SIZE,
          height: PET_SIZE,
          transform: [{ translateY: bobAnim }, { scaleX: facingRight ? -1 : 1 }],
        }}
      >
        {theme === 'kuromi' ? (
          <Image source={{ uri: kuromiUrl }} style={{ width: PET_SIZE, height: PET_SIZE }} resizeMode="contain" />
        ) : (
          <MascotVector theme={theme} />
        )}
      </Animated.View>
    </Animated.View>
  );
}

export const ShimejiOverlay = React.memo(function ShimejiOverlay() {
  const hasUser = useAppStore((s) => Boolean(s.user));
  const theme = useAppStore((s) => s.theme);
  const showShimeji = useAppStore((s) => s.showShimeji);
  const shimejiCount = useAppStore((s) => s.shimejiCount);
  const showEmojiEffects = useAppStore((s) => s.showEmojiEffects);
  const emojiBurst = useAppStore((s) => s.emojiBurst);
  const palette = useNuvoraTheme(theme);
  const dims = useWindowDimensions();

  // Floating Emoji Burst state
  const [burstItems, setBurstItems] = useState<Array<{ id: number; symbol: string; left: number }>>([]);
  const burstAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!showEmojiEffects || !emojiBurst) return;
    const baseLeft = dims.width * 0.25;
    const items = Array.from({ length: 5 }).map((_, i) => ({
      id: emojiBurst.id + i,
      symbol: emojiBurst.symbol,
      left: baseLeft + i * (dims.width * 0.12),
    }));
    setBurstItems(items);
    burstAnim.setValue(0);
    Animated.timing(burstAnim, {
      toValue: 1,
      duration: 950,
      useNativeDriver: true,
    }).start(() => setBurstItems([]));
  }, [emojiBurst, showEmojiEffects, burstAnim, dims.width]);

  const activeShimeji = Boolean(hasUser && showShimeji && SHIMEJI_THEMES.includes(theme));
  const count = Math.max(1, Math.min(5, shimejiCount || 1));

  // Preload Kuromi frames once when Kuromi theme is active
  useEffect(() => {
    if (!activeShimeji || theme !== 'kuromi') return;
    const origin = getSiteOrigin();
    Object.values(KUROMI_SEQ)
      .flat()
      .forEach((f) => {
        Image.prefetch(`${origin}/assets/shimeji/kuromi/${f}.webp`).catch(() => {});
      });
  }, [activeShimeji, theme]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Floating Emoji Burst Particles */}
      {showEmojiEffects && burstItems.length > 0 && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {burstItems.map((it, idx) => (
            <Animated.Text
              key={it.id}
              style={{
                position: 'absolute',
                left: it.left,
                bottom: 130 + idx * 14,
                fontSize: 28,
                opacity: burstAnim.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.9, 0] }),
                transform: [
                  { translateY: burstAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -140 - idx * 16] }) },
                  { scale: burstAnim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.6, 1.35, 1.1] }) },
                ],
              }}
            >
              {it.symbol}
            </Animated.Text>
          ))}
        </View>
      )}

      {/* Interactive Draggable Multi-Shimeji Buddies (1..5) */}
      {activeShimeji &&
        Array.from({ length: count }).map((_, idx) => (
          <ShimejiBuddy key={`${theme}-${idx}`} index={idx} total={count} theme={theme} palette={palette} />
        ))}
    </View>
  );
});

const styles = StyleSheet.create({
  petWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: PET_SIZE,
    height: PET_SIZE,
    zIndex: 999,
    elevation: 16,
  },
  speechBubble: {
    position: 'absolute',
    bottom: PET_SIZE + 2,
    left: -14,
    minWidth: 96,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    elevation: 6,
  },
});
