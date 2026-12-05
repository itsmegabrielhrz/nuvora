import { useColorScheme } from 'react-native';

export type ThemePreference =
  | 'system'
  | 'dark'
  | 'light'
  | 'cyber'
  | 'cartoon'
  | 'cartoon_dark'
  | 'winter'
  | 'neko'
  | 'kuromi'
  | 'cinnamoroll'
  | 'pikachu'
  | 'hatsune';

export const PAID_THEMES: ThemePreference[] = ['kuromi', 'cinnamoroll', 'pikachu', 'hatsune'];
export const SHIMEJI_THEMES: ThemePreference[] = ['kuromi', 'neko', 'cinnamoroll', 'pikachu', 'hatsune', 'winter', 'cartoon', 'cartoon_dark', 'cyber'];

export const BrandColors = {
  midnight: '#0B0C10',
  surfaceDark: '#14161D',
  surfaceDarkElevated: '#1E212C',
  violet: '#5B5BD6',
  violetDark: '#8282F0',
  violetSoft: 'rgba(91, 91, 214, 0.14)',
  mint: '#0F9D8A',
  mintDark: '#38C9B5',
  mintSoft: 'rgba(15, 157, 138, 0.14)',
  lightBg: '#F4F5F8',
  lightSurface: '#FFFFFF',
  lightElevated: '#ECEEF3',
  textDark: '#111318',
  textLight: '#F3F5F8',
  mutedDark: '#9498A8',
  mutedLight: '#5E6270',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.12)',
  success: '#16A34A',
} as const;

export const THEME_OPTIONS: Array<{
  key: ThemePreference;
  label: string;
  desc: string;
  previewBg: string;
  previewAccent: string;
  isPaid?: boolean;
  hasShimeji?: boolean;
}> = [
  { key: 'system', label: 'System', desc: 'Ikuti perangkat', previewBg: '#202432', previewAccent: '#8067EB' },
  { key: 'dark', label: 'Dark', desc: 'Midnight elegan', previewBg: '#11131B', previewAccent: '#8067EB' },
  { key: 'light', label: 'Light', desc: 'Cerah bersih', previewBg: '#F7F7FB', previewAccent: '#8067EB' },
  { key: 'cyber', label: 'Cyber', desc: 'Neon + Shimeji', previewBg: '#070914', previewAccent: '#00E5FF', hasShimeji: true },
  { key: 'cartoon', label: 'Cartoon', desc: 'Komik + Shimeji', previewBg: '#FFF6DB', previewAccent: '#6C3BFF', hasShimeji: true },
  { key: 'cartoon_dark', label: 'Cartoon Dark', desc: 'Komik gelap + Shimeji', previewBg: '#12121D', previewAccent: '#FFE047', hasShimeji: true },
  { key: 'winter', label: 'Winter', desc: 'Salju + Shimeji', previewBg: '#EAF5FF', previewAccent: '#0284C7', hasShimeji: true },
  { key: 'neko', label: 'Mochi Neko', desc: 'Kucing + Shimeji', previewBg: '#FFF5F0', previewAccent: '#EC4899', hasShimeji: true },
  { key: 'kuromi', label: 'Kuromi', desc: 'Goth + Shimeji Asli', previewBg: '#110A18', previewAccent: '#D946EF', isPaid: true, hasShimeji: true },
  { key: 'cinnamoroll', label: 'Cinnamoroll', desc: 'Awan + Shimeji', previewBg: '#EBF8FF', previewAccent: '#0EA5E9', isPaid: true, hasShimeji: true },
  { key: 'pikachu', label: 'Pikachu Volt', desc: 'Petir + Shimeji', previewBg: '#171409', previewAccent: '#EAB308', isPaid: true, hasShimeji: true },
  { key: 'hatsune', label: 'Miku Teal', desc: 'Idol + Shimeji', previewBg: '#071418', previewAccent: '#0D9488', isPaid: true, hasShimeji: true },
];

export interface ThemePalette {
  themeKey: Exclude<ThemePreference, 'system'>;
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  elevated: string;
  text: string;
  muted: string;
  border: string;
  ripple: string;
  violet: string;
  violetSoft: string;
  mint: string;
  mintSoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
}

type RawPalette = Omit<ThemePalette, 'ripple'>;

function resolveBasePalette(pref: ThemePreference, systemScheme: 'dark' | 'light' | null | undefined): RawPalette {
  if (pref === 'cyber') {
    return {
      themeKey: 'cyber',
      mode: 'dark',
      bg: '#070914',
      surface: '#0E152B',
      elevated: '#16203E',
      text: '#EAF7FF',
      muted: '#89A6D0',
      border: '#1F4B75',
      violet: '#0891B2',
      violetSoft: 'rgba(0, 229, 255, 0.18)',
      mint: '#FF2E93',
      mintSoft: 'rgba(255, 46, 147, 0.18)',
      danger: '#FF3B5C',
      dangerSoft: 'rgba(255, 59, 92, 0.18)',
      success: '#00F5A0',
    };
  }

  if (pref === 'cartoon') {
    return {
      themeKey: 'cartoon',
      mode: 'light',
      bg: '#FFF6DB',
      surface: '#FFFFFF',
      elevated: '#FFE8A3',
      text: '#141420',
      muted: '#4A4E69',
      border: '#141420',
      violet: '#6C3BFF',
      violetSoft: 'rgba(108, 59, 255, 0.15)',
      mint: '#00A88F',
      mintSoft: 'rgba(0, 168, 143, 0.18)',
      danger: '#E11D48',
      dangerSoft: 'rgba(225, 29, 72, 0.15)',
      success: '#16A34A',
    };
  }

  if (pref === 'cartoon_dark') {
    return {
      themeKey: 'cartoon_dark',
      mode: 'dark',
      bg: '#12121D',
      surface: '#1D1E2E',
      elevated: '#2A2C42',
      text: '#FFF8E7',
      muted: '#B6B8D6',
      border: '#05050A',
      violet: '#7C4DFF',
      violetSoft: 'rgba(124, 77, 255, 0.22)',
      mint: '#FFE047',
      mintSoft: 'rgba(255, 224, 71, 0.18)',
      danger: '#FF3B5C',
      dangerSoft: 'rgba(255, 59, 92, 0.18)',
      success: '#22C55E',
    };
  }

  if (pref === 'winter') {
    return {
      themeKey: 'winter',
      mode: 'light',
      bg: '#EAF5FF',
      surface: '#FFFFFF',
      elevated: '#DCEEFF',
      text: '#0F233C',
      muted: '#4D6B8E',
      border: 'rgba(14, 165, 233, 0.25)',
      violet: '#0284C7',
      violetSoft: 'rgba(14, 165, 233, 0.16)',
      mint: '#0EA5E9',
      mintSoft: 'rgba(56, 189, 248, 0.16)',
      danger: '#E11D48',
      dangerSoft: 'rgba(225, 29, 72, 0.14)',
      success: '#16A34A',
    };
  }

  if (pref === 'neko') {
    return {
      themeKey: 'neko',
      mode: 'light',
      bg: '#FFF5F0',
      surface: '#FFFFFF',
      elevated: '#FFE8DC',
      text: '#2A1B1E',
      muted: '#7C5C62',
      border: 'rgba(236, 72, 153, 0.24)',
      violet: '#DB2777',
      violetSoft: 'rgba(236, 72, 153, 0.14)',
      mint: '#EA580C',
      mintSoft: 'rgba(251, 146, 60, 0.16)',
      danger: '#E11D48',
      dangerSoft: 'rgba(225, 29, 72, 0.14)',
      success: '#16A34A',
    };
  }

  if (pref === 'kuromi') {
    return {
      themeKey: 'kuromi',
      mode: 'dark',
      bg: '#110A18',
      surface: '#1B1126',
      elevated: '#281938',
      text: '#FCEBFF',
      muted: '#C2A4D6',
      border: 'rgba(244, 114, 182, 0.3)',
      violet: '#C026D3',
      violetSoft: 'rgba(217, 70, 239, 0.2)',
      mint: '#FF66B2',
      mintSoft: 'rgba(255, 102, 178, 0.18)',
      danger: '#FF3B5C',
      dangerSoft: 'rgba(255, 59, 92, 0.18)',
      success: '#34D399',
    };
  }

  if (pref === 'cinnamoroll') {
    return {
      themeKey: 'cinnamoroll',
      mode: 'light',
      bg: '#EBF8FF',
      surface: '#FFFFFF',
      elevated: '#D9F2FF',
      text: '#16304A',
      muted: '#587BA0',
      border: 'rgba(56, 189, 248, 0.3)',
      violet: '#0284C7',
      violetSoft: 'rgba(14, 165, 233, 0.15)',
      mint: '#EC4899',
      mintSoft: 'rgba(244, 114, 182, 0.16)',
      danger: '#E11D48',
      dangerSoft: 'rgba(225, 29, 72, 0.14)',
      success: '#16A34A',
    };
  }

  if (pref === 'pikachu') {
    return {
      themeKey: 'pikachu',
      mode: 'dark',
      bg: '#171409',
      surface: '#231E0D',
      elevated: '#312A12',
      text: '#FFFCEB',
      muted: '#D4C88E',
      border: 'rgba(250, 204, 21, 0.3)',
      violet: '#D97706',
      violetSoft: 'rgba(250, 204, 21, 0.18)',
      mint: '#FACC15',
      mintSoft: 'rgba(250, 204, 21, 0.16)',
      danger: '#EF4444',
      dangerSoft: 'rgba(239, 68, 68, 0.18)',
      success: '#22C55E',
    };
  }

  if (pref === 'hatsune') {
    return {
      themeKey: 'hatsune',
      mode: 'dark',
      bg: '#071418',
      surface: '#0D2127',
      elevated: '#14313A',
      text: '#E6FFFC',
      muted: '#7FC3BF',
      border: 'rgba(0, 210, 198, 0.3)',
      violet: '#0D9488',
      violetSoft: 'rgba(0, 210, 198, 0.18)',
      mint: '#FF3B8D',
      mintSoft: 'rgba(255, 59, 141, 0.18)',
      danger: '#FF3B5C',
      dangerSoft: 'rgba(255, 59, 92, 0.18)',
      success: '#00F5A0',
    };
  }

  const mode: 'dark' | 'light' = pref === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : pref;
  if (mode === 'light') {
    return {
      themeKey: 'light',
      mode: 'light',
      bg: BrandColors.lightBg,
      surface: BrandColors.lightSurface,
      elevated: BrandColors.lightElevated,
      text: BrandColors.textDark,
      muted: BrandColors.mutedLight,
      border: 'rgba(25, 26, 35, 0.09)',
      violet: BrandColors.violet,
      violetSoft: BrandColors.violetSoft,
      mint: BrandColors.mint,
      mintSoft: BrandColors.mintSoft,
      danger: BrandColors.danger,
      dangerSoft: BrandColors.dangerSoft,
      success: BrandColors.success,
    };
  }
  return {
    themeKey: 'dark',
    mode: 'dark',
    bg: BrandColors.midnight,
    surface: BrandColors.surfaceDark,
    elevated: BrandColors.surfaceDarkElevated,
    text: BrandColors.textLight,
    muted: BrandColors.mutedDark,
    border: 'rgba(242, 244, 248, 0.09)',
    violet: BrandColors.violetDark,
    violetSoft: 'rgba(112, 112, 232, 0.16)',
    mint: BrandColors.mintDark,
    mintSoft: 'rgba(56, 201, 181, 0.14)',
    danger: '#F87171',
    dangerSoft: 'rgba(248, 113, 113, 0.14)',
    success: '#22C55E',
  };
}

export function resolvePalette(pref: ThemePreference, systemScheme: 'dark' | 'light' | null | undefined): ThemePalette {
  const base = resolveBasePalette(pref, systemScheme);
  return {
    ...base,
    ripple: base.mode === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(17, 19, 24, 0.08)',
  };
}

export function useNuvoraTheme(pref: ThemePreference): ThemePalette {
  const sys = useColorScheme();
  return resolvePalette(pref, sys);
}

export const Elevation = {
  card: {
    elevation: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  fab: {
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
  },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const FontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;
