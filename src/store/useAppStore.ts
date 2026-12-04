import { Platform } from 'react-native';
import { create } from 'zustand';
import { apiRequest, getStoredToken, setStoredToken } from '@/api/client';
import { Locale } from '@/i18n';
import { ThemePreference } from '@/theme/tokens';
import { UserProfile } from '@/types/models';

interface AppState {
  hydrated: boolean;
  user: UserProfile | null;
  theme: ThemePreference;
  locale: Locale;
  unreadNotifs: number;
  unreadMessages: number;
  bootstrap: () => Promise<void>;
  login: (identity: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    username: string;
    display_name: string;
    password: string;
    date_of_birth: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setTheme: (theme: ThemePreference) => void;
  setLocale: (locale: Locale) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  user: null,
  theme: 'system',
  locale: 'en',
  unreadNotifs: 0,
  unreadMessages: 0,

  bootstrap: async () => {
    const token = await getStoredToken();
    if (!token) {
      set({ hydrated: true, user: null });
      return;
    }
    try {
      const res = await apiRequest<{
        user: UserProfile;
        unread_notifs: number;
        unread_messages: number;
      }>('/me');
      set({
        hydrated: true,
        user: res.user,
        theme: res.user.theme || 'system',
        locale: res.user.locale || 'en',
        unreadNotifs: res.unread_notifs || 0,
        unreadMessages: res.unread_messages || 0,
      });
    } catch {
      await setStoredToken(null);
      set({ hydrated: true, user: null });
    }
  },

  login: async (identity, password) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: {
        identity,
        password,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        device_name: `NUVORA ${Platform.OS.toUpperCase()}`,
      },
    });
    await setStoredToken(res.token);
    set({
      user: res.user,
      theme: res.user.theme || get().theme,
      locale: res.user.locale || get().locale,
    });
  },

  register: async (payload) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/register', {
      method: 'POST',
      body: {
        ...payload,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        device_name: `NUVORA ${Platform.OS.toUpperCase()}`,
      },
    });
    await setStoredToken(res.token);
    set({ user: res.user });
  },

  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during sign-out
    }
    await setStoredToken(null);
    set({ user: null, unreadNotifs: 0, unreadMessages: 0 });
  },

  refreshMe: async () => {
    const res = await apiRequest<{
      user: UserProfile;
      unread_notifs: number;
      unread_messages: number;
    }>('/me');
    set({
      user: res.user,
      unreadNotifs: res.unread_notifs || 0,
      unreadMessages: res.unread_messages || 0,
    });
  },

  setTheme: (theme) => set({ theme }),
  setLocale: (locale) => set({ locale }),
}));
