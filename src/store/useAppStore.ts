import { Platform } from 'react-native';
import { create } from 'zustand';
import { ApiError, apiRequest, getCachedUser, getStoredToken, setCachedUser, setStoredToken } from '@/api/client';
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
  homeRefreshTick: number;
  openStoryTick: number;
  pickerActive: boolean;
  bootstrap: () => Promise<void>;
  login: (identity: string, password: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  register: (payload: {
    email: string;
    username: string;
    display_name: string;
    password: string;
    date_of_birth: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setUnreadNotifs: (n: number) => void;
  setUnreadMessages: (n: number) => void;
  triggerHomeRefresh: () => void;
  triggerOpenStory: () => void;
  setPickerActive: (active: boolean) => void;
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
  homeRefreshTick: 0,
  openStoryTick: 0,
  pickerActive: false,

  bootstrap: async () => {
    const token = await getStoredToken();
    if (!token) {
      set({ hydrated: true, user: null });
      return;
    }

    // Immediately restore cached user so app opens logged-in without bouncing to login screen
    const cached = await getCachedUser<UserProfile>();
    if (cached) {
      set({
        hydrated: true,
        user: cached,
        theme: cached.theme || 'system',
        locale: cached.locale || 'en',
      });
    }

    try {
      const res = await apiRequest<{
        user: UserProfile;
        unread_notifs: number;
        unread_messages: number;
      }>('/me');
      await setCachedUser(res.user);
      set({
        hydrated: true,
        user: res.user,
        theme: res.user.theme || 'system',
        locale: res.user.locale || 'en',
        unreadNotifs: res.unread_notifs || 0,
        unreadMessages: res.unread_messages || 0,
      });
    } catch (err: any) {
      // ONLY log out if server explicitly rejects token with HTTP 401
      if (err instanceof ApiError && err.status === 401) {
        await setStoredToken(null);
        await setCachedUser(null);
        set({ hydrated: true, user: null });
      } else {
        // Keep user logged in across transient offline/network drops
        set({ hydrated: true });
      }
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
    await setCachedUser(res.user);
    set({
      user: res.user,
      theme: res.user.theme || get().theme,
      locale: res.user.locale || get().locale,
    });
  },

  loginWithGoogle: async (idToken) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/auth/google', {
      method: 'POST',
      body: {
        id_token: idToken,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        device_name: `NUVORA ${Platform.OS.toUpperCase()}`,
      },
    });
    await setStoredToken(res.token);
    await setCachedUser(res.user);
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
    await setCachedUser(res.user);
    set({ user: res.user });
  },

  logout: async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during sign-out
    }
    await setStoredToken(null);
    await setCachedUser(null);
    set({ user: null, unreadNotifs: 0, unreadMessages: 0 });
  },

  refreshMe: async () => {
    const res = await apiRequest<{
      user: UserProfile;
      unread_notifs: number;
      unread_messages: number;
    }>('/me');
    await setCachedUser(res.user);
    set({
      user: res.user,
      unreadNotifs: res.unread_notifs || 0,
      unreadMessages: res.unread_messages || 0,
    });
  },

  setUnreadNotifs: (n) => set({ unreadNotifs: n }),
  setUnreadMessages: (n) => set({ unreadMessages: n }),
  triggerHomeRefresh: () => set((s) => ({ homeRefreshTick: s.homeRefreshTick + 1 })),
  triggerOpenStory: () => set((s) => ({ openStoryTick: s.openStoryTick + 1 })),
  setPickerActive: (pickerActive) => set({ pickerActive }),
  setTheme: (theme) => set({ theme }),
  setLocale: (locale) => set({ locale }),
}));
