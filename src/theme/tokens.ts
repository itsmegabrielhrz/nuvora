import { useColorScheme } from 'react-native';

export type ThemePreference = 'system' | 'dark' | 'light';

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

export interface ThemePalette {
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
  const mode: 'dark' | 'light' = pref === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : pref;
  if (mode === 'light') {
    return {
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
