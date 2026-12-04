import { useColorScheme } from 'react-native';

export type ThemePreference = 'system' | 'dark' | 'light' | 'cyber' | 'cartoon';

export const BrandColors = {
  midnight: '#11131B',
  surfaceDark: '#202432',
  surfaceDarkElevated: '#282D3F',
  violet: '#8067EB',
  violetSoft: 'rgba(128, 103, 235, 0.16)',
  mint: '#48D9C1',
  mintSoft: 'rgba(72, 217, 193, 0.16)',
  lightBg: '#F7F7FB',
  lightSurface: '#FFFFFF',
  lightElevated: '#EFEFF6',
  textDark: '#191A23',
  textLight: '#F5F5FA',
  mutedDark: '#A7AABC',
  mutedLight: '#63687E',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.14)',
  success: '#22C55E',
} as const;

export const THEME_OPTIONS: Array<{
  key: ThemePreference;
  label: string;
  desc: string;
  previewBg: string;
  previewAccent: string;
}> = [
  { key: 'system', label: 'System', desc: 'Ikuti perangkat', previewBg: '#202432', previewAccent: '#8067EB' },
  { key: 'dark', label: 'Dark', desc: 'Midnight elegan', previewBg: '#11131B', previewAccent: '#8067EB' },
  { key: 'light', label: 'Light', desc: 'Cerah bersih', previewBg: '#F7F7FB', previewAccent: '#8067EB' },
  { key: 'cyber', label: 'Cyber', desc: 'Neon cyberpunk', previewBg: '#070914', previewAccent: '#00E5FF' },
  { key: 'cartoon', label: 'Cartoon', desc: 'Komik pop cerah', previewBg: '#FFF6DB', previewAccent: '#6C3BFF' },
];

export interface ThemePalette {
  themeKey: 'dark' | 'light' | 'cyber' | 'cartoon';
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  elevated: string;
  text: string;
  muted: string;
  border: string;
  violet: string;
  violetSoft: string;
  mint: string;
  mintSoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
}

export function resolvePalette(pref: ThemePreference, systemScheme: 'dark' | 'light' | null | undefined): ThemePalette {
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
    border: 'rgba(245, 245, 250, 0.1)',
    violet: BrandColors.violet,
    violetSoft: BrandColors.violetSoft,
    mint: BrandColors.mint,
    mintSoft: BrandColors.mintSoft,
    danger: BrandColors.danger,
    dangerSoft: BrandColors.dangerSoft,
    success: BrandColors.success,
  };
}

export function useNuvoraTheme(pref: ThemePreference): ThemePalette {
  const sys = useColorScheme();
  return resolvePalette(pref, sys);
}

export const Radius = {
  sm: 8,
  md: 14,
  lg: 20,
  pill: 999,
} as const;
