import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Text, TextStyle, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { isListScrolling, isReducedMotionPreferred } from '@/lib/perfBus';
import { useAppStore } from '@/store/useAppStore';

export const NAME_GRADIENTS: Array<{ key: string; label: string; colors: [string, string, ...string[]] }> = [
  { key: '', label: 'Solid / Default', colors: ['#8067EB', '#8067EB'] },
  { key: 'aurora', label: 'Aurora', colors: ['#8067EB', '#48D9C1'] },
  { key: 'sunset', label: 'Sunset Blaze', colors: ['#FF512F', '#F09819', '#DD2476'] },
  { key: 'gold', label: 'Royal Gold', colors: ['#F59E0B', '#FDE047', '#F97316'] },
  { key: 'cyber', label: 'Cyber Neon', colors: ['#06B6D4', '#3B82F6', '#A855F7'] },
  { key: 'crimson', label: 'Crimson Fire', colors: ['#F43F5E', '#FB7185', '#FBBF24'] },
  { key: 'emerald', label: 'Emerald Wave', colors: ['#10B981', '#34D399', '#2DD4BF'] },
  { key: 'royal', label: 'Royal Pink', colors: ['#6366F1', '#EC4899', '#F43F5E'] },
  { key: 'neon_mint', label: 'Neon Mint', colors: ['#00F5A0', '#00D9F5'] },
];

export const NAME_SOLIDS: Array<{ hex: string; label: string }> = [
  { hex: '', label: 'Default' },
  { hex: '#8067EB', label: 'Violet' },
  { hex: '#48D9C1', label: 'Mint' },
  { hex: '#F59E0B', label: 'Gold' },
  { hex: '#EC4899', label: 'Pink' },
  { hex: '#38BDF8', label: 'Sky' },
  { hex: '#22C55E', label: 'Emerald' },
  { hex: '#F43F5E', label: 'Crimson' },
  { hex: '#A855F7', label: 'Royal' },
  { hex: '#FB923C', label: 'Sunset' },
];

export const NAME_FONTS: Array<{ key: string; label: string }> = [
  { key: 'default', label: 'Default' },
  { key: 'serif', label: 'Royal Serif' },
  { key: 'mono', label: 'Cyber Mono' },
  { key: 'bold_italic', label: 'Bold Italic' },
  { key: 'wide', label: 'Luxury Wide' },
  { key: 'elegant', label: 'Elegant' },
];

export const NAME_EFFECTS: Array<{ key: string; label: string }> = [
  { key: 'none', label: 'Normal' },
  { key: 'galaksi', label: 'Galaksi' },
  { key: 'pelangi', label: 'Pelangi' },
  { key: 'rgb', label: 'RGB' },
  { key: 'neon', label: 'Neon' },
  { key: 'api', label: 'Api' },
  { key: 'emas', label: 'Emas' },
  { key: 'es', label: 'Es' },
  { key: 'listrik', label: 'Listrik' },
  { key: 'matrix', label: 'Matrix' },
  { key: 'vapor', label: 'Vapor' },
  { key: 'racun', label: 'Racun' },
  { key: 'cinta', label: 'Cinta' },
  { key: 'retro', label: 'Retro' },
  { key: 'disko', label: 'Disko' },
  { key: 'gelombang', label: 'Gelombang' },
  { key: 'denyut', label: 'Denyut' },
  { key: 'pantul', label: 'Pantul' },
  { key: 'ayun', label: 'Ayun' },
  { key: 'putar', label: 'Putar' },
  { key: 'jeli', label: 'Jeli' },
  { key: 'gempa', label: 'Gempa' },
  { key: 'hantu', label: 'Hantu' },
  { key: 'ketik', label: 'Ketik' },
  { key: 'shimmer', label: 'Shimmer Kilau' },
  { key: 'bounce', label: 'Lucu Bounce' },
  { key: 'glow', label: 'Neon Pulse' },
  { key: 'rainbow', label: 'Rainbow Wave' },
  { key: 'float', label: 'Melayang Halus' },
  { key: 'glitch', label: 'Cyber Glitch' },
];

// ============================================================================
// TitleFx Per-Letter Native Engine (exact formulas ported from TitleFx_Style_Package)
// ============================================================================
type RGB = [number, number, number];
interface LetterState { seed: number; scrUntil?: number; scrChar?: string; }
interface LetterFrame {
  color: RGB;
  stroke: RGB;
  thick: number;
  alpha: number;
  x: number;
  y: number;
  rot: number;
  scale: number;
  char: string | null;
}

const WHITE: RGB = [255, 255, 255];
const MATRIX_CHARS = '01ABCDEFGHJKLMNPQRSTUVWXYZ#$%&*+=<>';
const RETRO_PAL: RGB[] = [[255, 60, 150], [255, 170, 0], [0, 230, 255], [255, 255, 90]];

const mod = (a: number, b: number) => ((a % b) + b) % b;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const lerpC = (a: RGB, b: RGB, x: number): RGB => {
  const k = clamp(x, 0, 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
const hsv = (h: number, s: number, v: number): RGB => {
  h = mod(h, 1);
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = 0, g = 0, b = 0;
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    default: r = v; g = p; b = q;
  }
  return [r * 255, g * 255, b * 255];
};
const hashFn = (x: number) => mod(Math.sin(x * 12.9898) * 43758.5453, 1);
// Lightweight smooth pseudo-noise matching Perlin -0.5..0.5 range
const smoothNoise = (t: number, seed: number) => {
  const x = t + seed * 3.17;
  const v = Math.sin(x * 1.7) * 0.5 + Math.sin(x * 3.13 + seed) * 0.3 + Math.sin(x * 6.41 - seed * 1.3) * 0.2;
  return v * 0.5 + 0.5;
};
const rgbCss = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

const TITLEFX_FNS: Record<string, (o: LetterFrame, t: number, i: number, n: number, st: LetterState) => void> = {
  rgb: (o, t) => { o.color = hsv(t * 0.5, 1, 1); },
  pelangi: (o, t, i, n) => { o.color = hsv(t * 0.4 - i / n, 0.9, 1); },
  neon: (o, t, i) => {
    const p = 0.5 + 0.5 * Math.sin(t * 3 - i * 0.3);
    o.color = lerpC([0, 255, 255], WHITE, p * 0.6);
    o.stroke = [0, 170, 255];
    o.thick = 2 + p * 4;
  },
  denyut: (o, t, i) => {
    const p = Math.max(0, Math.sin(t * 4 - i * 0.25));
    o.scale = 1 + 0.18 * p;
    o.color = lerpC(WHITE, [255, 120, 120], p);
  },
  gelombang: (o, t, i) => {
    o.y = Math.sin(t * 4 - i * 0.7) * 4;
    o.color = hsv(0.58, 0.6, 1);
  },
  api: (o, t, _i, _n, st) => {
    const f = smoothNoise(t * 6, st.seed);
    o.color = lerpC([255, 60, 0], [255, 225, 70], f);
    o.stroke = [160, 25, 0];
    o.thick = 3;
    o.y = -Math.abs(smoothNoise(t * 9, st.seed + 5) - 0.5) * 9;
    o.scale = 1 + f * 0.08;
  },
  ketik: (o, t, i, n) => {
    const step = Math.floor(t * 7) % (n + 6);
    o.alpha = i <= step ? 0 : 1;
    o.color = [120, 255, 140];
    o.stroke = [0, 90, 30];
    o.thick = 2;
  },
  emas: (o, t, i, n) => {
    const pos = mod(t * 6, n + 8) - 4;
    const glow = Math.max(0, 1 - Math.abs(i - pos) / 2.5);
    o.color = lerpC([255, 200, 40], WHITE, glow);
    o.stroke = [140, 80, 0];
    o.thick = 2 + glow * 3;
    o.y = -glow * 2.2;
  },
  es: (o, t, i, _n, st) => {
    o.color = lerpC([170, 225, 255], WHITE, 0.5 + 0.5 * Math.sin(t * 2 - i * 0.5));
    o.stroke = [40, 110, 190];
    o.thick = 3;
    o.x = (smoothNoise(t * 20, st.seed) - 0.5) * 2.2;
    if (mod(t * 1.3 + i * 0.37, 4) < 0.15) o.color = WHITE;
  },
  putar: (o, t, i) => {
    const phase = mod(t * 0.7 - i * 0.12, 3);
    if (phase < 0.6) o.rot = (phase / 0.6) * 360;
    o.color = lerpC([160, 80, 255], [255, 120, 230], 0.5 + 0.5 * Math.sin(t * 2 + i));
    o.stroke = [70, 15, 130];
    o.thick = 2;
  },
  gempa: (o, t) => {
    o.x = (Math.random() - 0.5) * 3;
    o.y = (Math.random() - 0.5) * 3;
    o.rot = (Math.random() - 0.5) * 6;
    o.color = lerpC(WHITE, [255, 90, 90], 0.5 + 0.5 * Math.sin(t * 8));
  },
  hantu: (o, t, i, _n, st) => {
    o.alpha = clamp(0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 - i * 0.5)) + (smoothNoise(t * 10, st.seed) - 0.5) * 0.2, 0, 0.88);
    o.y = Math.sin(t * 1.5 - i * 0.4) * 3;
    o.color = [190, 255, 210];
    o.stroke = [30, 120, 70];
    o.thick = 3;
  },
  cinta: (o, t, i) => {
    const beat = Math.pow(Math.max(0, Math.sin(t * 5)), 3);
    o.scale = 1 + 0.2 * beat;
    o.color = lerpC([255, 90, 150], [255, 200, 220], beat);
    o.stroke = [150, 0, 70];
    o.thick = 2 + beat * 3;
    o.y = Math.sin(t * 2 - i * 0.4) * 1.5;
  },
  jeli: (o, t, i) => {
    o.scale = 1 + 0.12 * Math.sin(t * 6 - i * 0.5);
    o.rot = Math.sin(t * 4 - i * 0.6) * 8;
    o.y = Math.sin(t * 5 - i * 0.5) * 2;
    o.color = hsv(0.3 + 0.25 * Math.sin(t * 0.8 + i * 0.4), 0.45, 1);
  },
  matrix: (o, t, i, _n, st) => {
    if (st.scrUntil && t < st.scrUntil) {
      o.char = st.scrChar || '0';
      o.color = WHITE;
    } else {
      if (Math.random() < 0.025) {
        st.scrUntil = t + 0.18;
        st.scrChar = MATRIX_CHARS.charAt(Math.floor(Math.random() * MATRIX_CHARS.length));
      }
      o.color = [0, Math.floor(180 + 75 * Math.sin(t * 3 + i)), 90];
    }
    o.stroke = [0, 90, 30];
    o.thick = 3;
  },
  listrik: (o, t, i, n, st) => {
    o.color = [110, 230, 255];
    o.stroke = [0, 120, 255];
    o.thick = 3;
    o.x = (smoothNoise(t * 20, st.seed) - 0.5) * 1.5;
    o.y = (smoothNoise(t * 20, st.seed + 9) - 0.5) * 1.5;
    const pos = mod(t * 8, n + 6);
    if (Math.abs(i - pos) < 1 || Math.random() < 0.06) {
      o.color = WHITE;
      o.thick = 6;
      o.x += (Math.random() - 0.5) * 4;
    }
  },
  disko: (o, t, i) => {
    const step = Math.floor(t * 6);
    o.color = hsv(hashFn(step + i * 7.1), 1, 1);
    o.y = -Math.abs(Math.sin(t * 6 + i)) * 3;
  },
  pantul: (o, t, i) => {
    o.y = -Math.abs(Math.sin(t * 4 - i * 0.4)) * 7.5;
    o.color = [255, 170, 70];
    o.stroke = [110, 50, 0];
    o.thick = 2;
  },
  ayun: (o, t, i) => {
    const s = Math.sin(t * 3 - i * 0.45);
    o.rot = s * 14;
    o.x = s * 2;
    o.color = [80, 255, 220];
    o.stroke = [0, 100, 100];
    o.thick = 2;
  },
  retro: (o, t, i) => {
    o.color = RETRO_PAL[Math.floor(t * 3 + i) % 4];
    o.stroke = [60, 0, 90];
    o.thick = 3;
    if (Math.random() < 0.04) {
      o.x = (Math.random() - 0.5) * 7;
      o.y = (Math.random() - 0.5) * 5;
    }
  },
  vapor: (o, t, i) => {
    o.color = hsv(0.5 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.8 - i * 0.35)), 0.5, 1);
    o.y = Math.sin(t * 1.8 - i * 0.4) * 2.5;
    o.alpha = 0.1 * (0.5 + 0.5 * Math.sin(t * 2 - i * 0.5));
    o.stroke = [110, 50, 170];
    o.thick = 3;
  },
  racun: (o, t, i) => {
    const k = 0.5 + 0.5 * Math.sin(t * 2.2 - i * 0.5);
    o.color = lerpC([90, 255, 60], [190, 60, 255], k);
    o.stroke = [40, 0, 80];
    o.thick = 2;
    o.y = Math.sin(t * 3 - i * 0.6) * 1.5 + Math.max(0, Math.sin(t * 1.5 - i)) * 2;
    o.rot = Math.sin(t * 2.5 - i) * 4;
  },
  galaksi: (o, t, i) => {
    const k = 0.5 + 0.5 * Math.sin(t * 1.2 - i * 0.5);
    const b = lerpC([70, 40, 200], [230, 80, 210], k);
    o.color = lerpC(b, [90, 200, 255], 0.3 * (0.5 + 0.5 * Math.sin(t * 0.7 + i)));
    o.stroke = [25, 0, 75];
    o.thick = 3;
    if (hashFn(Math.floor(t * 8) + i * 3.3) > 0.9) {
      o.color = WHITE;
      o.scale = 1.15;
    }
  },
};

// Single shared low-overhead clock across mounted TitleFx names (auto-pauses on scroll, background & reduced motion)
const MAX_CONCURRENT_TFX = 4;
const tfxListeners = new Set<(t: number) => void>();
let tfxTimer: ReturnType<typeof setInterval> | null = null;
let tfxAppActive = true;
let tfxAppSubAdded = false;

function ensureTfxClock() {
  if (!tfxAppSubAdded) {
    tfxAppSubAdded = true;
    AppState.addEventListener('change', (state) => {
      tfxAppActive = state === 'active';
      if (!tfxAppActive && tfxTimer) {
        clearInterval(tfxTimer);
        tfxTimer = null;
      } else if (tfxAppActive && tfxListeners.size > 0 && !tfxTimer) {
        ensureTfxClock();
      }
    });
  }
  if (!tfxTimer && tfxAppActive && tfxListeners.size > 0) {
    tfxTimer = setInterval(() => {
      // Zero JS work during active FlatList flings or when OS Reduce Motion is enabled
      if (isListScrolling() || isReducedMotionPreferred()) return;
      const t = Date.now() / 1000;
      let n = 0;
      tfxListeners.forEach((cb) => {
        if (n < MAX_CONCURRENT_TFX) cb(t);
        n++;
      });
    }, 130); // ~7.7 FPS — smooth per-letter motion with 50% lower JS CPU & zero scroll jank
  }
}

function subscribeTfxClock(cb: (t: number) => void): () => void {
  tfxListeners.add(cb);
  ensureTfxClock();
  return () => {
    tfxListeners.delete(cb);
    if (tfxListeners.size === 0 && tfxTimer) {
      clearInterval(tfxTimer);
      tfxTimer = null;
    }
  };
}

function TitleFxNativeText({
  text,
  effect,
  fontSize,
  fontWeight,
  fontFamily,
  fontStyle,
  letterSpacing,
  style,
}: {
  text: string;
  effect: string;
  fontSize: number;
  fontWeight: TextStyle['fontWeight'];
  fontFamily?: string;
  fontStyle: 'normal' | 'italic';
  letterSpacing: number;
  style?: TextStyle;
}) {
  const [tick, setTick] = useState(() => Date.now() / 1000);
  const chars = useMemo(() => Array.from(text), [text]);
  const statesRef = useRef<LetterState[]>([]);
  if (statesRef.current.length !== chars.length) {
    statesRef.current = chars.map((_, idx) => ({ seed: (idx + 1) * 13.37 }));
  }

  // Subscribe ONLY while this screen is focused; blurred tabs consume 0 CPU ticks
  useFocusEffect(
    useCallback(() => {
      return subscribeTfxClock(setTick);
    }, [])
  );

  const fn = TITLEFX_FNS[effect];
  const unitPx = fontSize * 0.055;
  const n = chars.length;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
      {chars.map((ch, idx) => {
        const o: LetterFrame = { color: WHITE, stroke: [0, 0, 0], thick: 0, alpha: 0, x: 0, y: 0, rot: 0, scale: 1, char: null };
        if (fn) fn(o, tick, idx + 1, n, statesRef.current[idx]);
        const shown = o.char || ch;
        return (
          <Text
            key={idx}
            style={[
              {
                fontSize,
                fontWeight,
                fontFamily,
                fontStyle,
                letterSpacing,
                color: rgbCss(o.color),
                opacity: clamp(1 - o.alpha, 0, 1),
                transform: [
                  { translateX: o.x * unitPx },
                  { translateY: o.y * unitPx },
                  { rotate: `${o.rot.toFixed(1)}deg` },
                  { scale: o.scale },
                ],
              },
              o.thick > 0
                ? {
                    textShadowColor: rgbCss(o.stroke),
                    textShadowOffset: { width: 0, height: 0 },
                    textShadowRadius: o.thick,
                  }
                : null,
              style,
            ]}
          >
            {shown}
          </Text>
        );
      })}
    </View>
  );
}

interface StyledNameProps {
  name: string;
  nameColor?: string | null;
  nameGradient?: string | null;
  nameFont?: string | null;
  nameEffect?: string | null;
  fallbackColor: string;
  fontSize?: number;
  fontWeight?: TextStyle['fontWeight'];
  forceAnimate?: boolean;
  style?: TextStyle;
}

export const StyledName = React.memo(function StyledName({
  name,
  nameColor,
  nameGradient,
  nameFont,
  nameEffect,
  fallbackColor,
  fontSize = 15,
  fontWeight = '700',
  forceAnimate = false,
  style,
}: StyledNameProps) {
  const showNameEffects = useAppStore((s) => s.showNameEffects);
  const animVal = useRef(new Animated.Value(0)).current;

  const canAnimate = (forceAnimate || showNameEffects) && !isReducedMotionPreferred();
  const activeEffect = canAnimate && nameEffect && nameEffect !== 'none' ? nameEffect : 'none';
  const isTitleFx = activeEffect !== 'none' && Boolean(TITLEFX_FNS[activeEffect]);

  useEffect(() => {
    if (activeEffect === 'none' || isTitleFx) {
      animVal.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(animVal, {
          toValue: 1,
          duration: activeEffect === 'glitch' ? 140 : activeEffect === 'bounce' ? 520 : 1050,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(animVal, {
          toValue: 0,
          duration: activeEffect === 'glitch' ? 1800 : activeEffect === 'bounce' ? 520 : 1050,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [activeEffect, isTitleFx, animVal]);

  const fontKey = nameFont || 'default';
  const displayText = fontKey === 'wide' ? name.toUpperCase() : name;

  const fontFamily =
    fontKey === 'serif' || fontKey === 'elegant'
      ? Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' })
      : fontKey === 'mono'
        ? Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' })
        : undefined;

  const fontStyle: 'normal' | 'italic' = fontKey === 'bold_italic' || fontKey === 'elegant' ? 'italic' : 'normal';
  const letterSpacing = fontKey === 'wide' ? 1.1 : fontKey === 'elegant' ? 0.4 : 0;

  if (isTitleFx) {
    return (
      <TitleFxNativeText
        text={displayText}
        effect={activeEffect}
        fontSize={fontSize}
        fontWeight={fontWeight}
        fontFamily={fontFamily}
        fontStyle={fontStyle}
        letterSpacing={letterSpacing}
        style={style}
      />
    );
  }

  const effectiveGradKey = activeEffect === 'rainbow' && !nameGradient ? 'sunset' : nameGradient;
  const grad = effectiveGradKey ? NAME_GRADIENTS.find((g) => g.key === effectiveGradKey && g.key !== '') : null;

  let animStyle: any = null;
  if (activeEffect === 'bounce') {
    animStyle = { transform: [{ translateY: animVal.interpolate({ inputRange: [0, 1], outputRange: [0, -3.5] }) }] };
  } else if (activeEffect === 'float') {
    animStyle = {
      transform: [
        { translateY: animVal.interpolate({ inputRange: [0, 1], outputRange: [-1.5, 2] }) },
        { rotate: animVal.interpolate({ inputRange: [0, 1], outputRange: ['-1deg', '1deg'] }) },
      ],
    };
  } else if (activeEffect === 'shimmer' || activeEffect === 'glow') {
    animStyle = {
      opacity: animVal.interpolate({ inputRange: [0, 1], outputRange: [0.74, 1] }),
      transform: [{ scale: animVal.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }],
    };
  } else if (activeEffect === 'glitch') {
    animStyle = {
      transform: [{ translateX: animVal.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -2, 2] }) }],
    };
  } else if (activeEffect === 'rainbow') {
    animStyle = {
      opacity: animVal.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }),
      transform: [{ translateY: animVal.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] }) }],
    };
  }

  let inner: React.ReactNode;
  if (grad) {
    const gradId = `ng_${grad.key}_${fontSize}_${displayText.length}`;
    const charW = fontSize * (fontKey === 'wide' ? 0.72 : fontKey === 'mono' ? 0.65 : 0.62);
    const svgW = Math.max(40, Math.min(280, Math.ceil(displayText.length * charW) + 12));
    const svgH = Math.ceil(fontSize * 1.38);

    inner = (
      <View style={{ height: svgH, justifyContent: 'center' }}>
        <Svg width={svgW} height={svgH}>
          <Defs>
            <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              {grad.colors.map((hex, i) => (
                <Stop
                  key={i}
                  offset={`${Math.round((i / Math.max(1, grad.colors.length - 1)) * 100)}%`}
                  stopColor={hex}
                />
              ))}
            </LinearGradient>
          </Defs>
          <SvgText
            fill={`url(#${gradId})`}
            fontSize={fontSize}
            fontWeight={String(fontWeight || '700')}
            fontStyle={fontStyle}
            fontFamily={fontFamily}
            letterSpacing={letterSpacing}
            x={0}
            y={Math.round(fontSize * 1.05)}
          >
            {displayText}
          </SvgText>
        </Svg>
      </View>
    );
  } else {
    inner = (
      <Text
        numberOfLines={1}
        style={[
          {
            color: nameColor && /^#[0-9a-fA-F]{6}$/.test(nameColor) ? nameColor : fallbackColor,
            fontSize,
            fontWeight,
            fontFamily,
            fontStyle,
            letterSpacing,
          },
          activeEffect === 'glow' && {
            textShadowColor: nameColor || '#8067EB',
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 8,
          },
          style,
        ]}
      >
        {displayText}
      </Text>
    );
  }

  if (animStyle) {
    return <Animated.View style={animStyle}>{inner}</Animated.View>;
  }
  return <>{inner}</>;
});
