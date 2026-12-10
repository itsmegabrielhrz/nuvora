import { Platform } from 'react-native';
import { create } from 'zustand';
import { ApiError, apiRequest, getCachedUser, getStoredToken, setCachedUser, setStoredToken } from '@/api/client';
import { Locale } from '@/i18n';
import { ThemePreference } from '@/theme/tokens';
import { UserProfile } from '@/types/models';

export interface GroupMusicTrack {
  queue_id: string;
  position?: number;
  video_id: string;
  title: string;
  artist: string;
  video_url: string;
  thumbnail_url?: string;
  audio_url?: string | null;
  provider?: string;
  duration_sec: number;
  requested_by?: string;
  requested_by_name?: string;
  started_at?: string;
  elapsed_sec?: number;
}

export interface GroupMusicState {
  enabled: boolean;
  bot_in_group: boolean;
  can_manage?: boolean;
  allow_member_stop?: boolean;
  status: 'idle' | 'playing' | 'stopped';
  state_version?: number;
  global_muted: boolean;
  user_muted: boolean;
  effective_muted?: boolean;
  server_time_ms?: number;
  current: GroupMusicTrack | null;
  queue: GroupMusicTrack[];
  queue_count: number;
}

export interface EmojiBurstEvent {
  id: number;
  symbol: string;
}

interface AppState {
  hydrated: boolean;
  user: UserProfile | null;
  theme: ThemePreference;
  locale: Locale;
  showShimeji: boolean;
  shimejiCount: number;
  showEmojiEffects: boolean;
  showNameEffects: boolean;
  emojiBurst: EmojiBurstEvent | null;
  unreadNotifs: number;
  unreadMessages: number;
  homeRefreshTick: number;
  openStoryTick: number;
  pickerActive: boolean;
  musicConvId: string | null;
  musicState: GroupMusicState | null;
  musicReceivedAt: number;
  musicBuffering: boolean;
  musicAutoplayBlocked: boolean;
  musicUnlockTick: number;
  activeCallId: string | null;
  activeCall: any | null;
  activeCallIceServers: any[];
  activeCallRole: 'caller' | 'callee' | null;
  activeCallConnected: boolean;
  activeCallReconnecting: boolean;
  activeCallNetworkError: string | null;
  activeCallElapsed: number;
  activeCallMuted: boolean;
  activeCallCamOff: boolean;
  activeCallFrontCam: boolean;
  activeCallSpeaker: boolean;
  activeCallCommand: { id: number; type: string; payload?: any } | null;
  incomingCall: any | null;
  bootstrap: () => Promise<void>;
  login: (identity: string, password: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  register: (payload: {
    email: string;
    username: string;
    display_name: string;
    password: string;
    date_of_birth: string;
    dob_day?: number;
    dob_month?: number;
    dob_year?: number;
    referral_code?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setUnreadNotifs: (n: number) => void;
  setUnreadMessages: (n: number) => void;
  setUnreadCounts: (notifs: number, messages: number) => void;
  triggerHomeRefresh: () => void;
  triggerOpenStory: () => void;
  triggerEmojiBurst: (symbol: string) => void;
  setPickerActive: (active: boolean) => void;
  setTheme: (theme: ThemePreference) => void;
  setLocale: (locale: Locale) => void;
  setShowShimeji: (v: boolean) => void;
  setShimejiCount: (n: number) => void;
  setShowEmojiEffects: (v: boolean) => void;
  setShowNameEffects: (v: boolean) => void;
  setMusicSession: (convId: string, state: GroupMusicState | null) => void;
  clearMusicSession: () => void;
  setMusicPlaybackFlags: (flags: { buffering?: boolean; autoplayBlocked?: boolean }) => void;
  triggerMusicUnlock: () => void;
  setActiveCallSession: (call: any | null, role: 'caller' | 'callee' | null, iceServers?: any[]) => void;
  patchActiveCallMeta: (patch: Partial<{
    activeCall: any;
    activeCallConnected: boolean;
    activeCallReconnecting: boolean;
    activeCallNetworkError: string | null;
    activeCallElapsed: number;
    activeCallMuted: boolean;
    activeCallCamOff: boolean;
    activeCallFrontCam: boolean;
    activeCallSpeaker: boolean;
  }>) => void;
  dispatchCallCommand: (type: string, payload?: any) => void;
  clearActiveCall: () => void;
  setIncomingCall: (call: any | null) => void;
}

function boolPref(val: number | boolean | undefined, fallback = true): boolean {
  if (val === undefined || val === null) return fallback;
  return Number(val) !== 0 && val !== false;
}

function clampShimejiCount(val: number | undefined | null, fallback = 1): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.max(1, Math.min(5, Math.round(n)));
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  user: null,
  theme: 'system',
  locale: 'en',
  showShimeji: true,
  shimejiCount: 1,
  showEmojiEffects: true,
  showNameEffects: true,
  emojiBurst: null,
  unreadNotifs: 0,
  unreadMessages: 0,
  homeRefreshTick: 0,
  openStoryTick: 0,
  pickerActive: false,
  musicConvId: null,
  musicState: null,
  musicReceivedAt: 0,
  musicBuffering: false,
  musicAutoplayBlocked: false,
  musicUnlockTick: 0,
  activeCallId: null,
  activeCall: null,
  activeCallIceServers: [],
  activeCallRole: null,
  activeCallConnected: false,
  activeCallReconnecting: false,
  activeCallNetworkError: null,
  activeCallElapsed: 0,
  activeCallMuted: false,
  activeCallCamOff: false,
  activeCallFrontCam: true,
  activeCallSpeaker: false,
  activeCallCommand: null,
  incomingCall: null,

  bootstrap: async () => {
    const token = await getStoredToken();
    if (!token) {
      set({ hydrated: true, user: null });
      return;
    }

    const cached = await getCachedUser<UserProfile>();
    if (cached) {
      set({
        hydrated: true,
        user: cached,
        theme: (cached.theme as ThemePreference) || 'system',
        locale: cached.locale || 'en',
        showShimeji: boolPref(cached.show_shimeji, true),
        shimejiCount: clampShimejiCount(cached.shimeji_count, 1),
        showEmojiEffects: boolPref(cached.show_emoji_effects, true),
        showNameEffects: boolPref(cached.show_name_effects, true),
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
        theme: (res.user.theme as ThemePreference) || 'system',
        locale: res.user.locale || 'en',
        showShimeji: boolPref(res.user.show_shimeji, true),
        shimejiCount: clampShimejiCount(res.user.shimeji_count, 1),
        showEmojiEffects: boolPref(res.user.show_emoji_effects, true),
        showNameEffects: boolPref(res.user.show_name_effects, true),
        unreadNotifs: res.unread_notifs || 0,
        unreadMessages: res.unread_messages || 0,
      });
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        await setStoredToken(null);
        await setCachedUser(null);
        set({ hydrated: true, user: null });
      } else {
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
      theme: (res.user.theme as ThemePreference) || get().theme,
      locale: res.user.locale || get().locale,
      showShimeji: boolPref(res.user.show_shimeji, true),
      shimejiCount: clampShimejiCount(res.user.shimeji_count, 1),
      showEmojiEffects: boolPref(res.user.show_emoji_effects, true),
      showNameEffects: boolPref(res.user.show_name_effects, true),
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
      theme: (res.user.theme as ThemePreference) || get().theme,
      locale: res.user.locale || get().locale,
      showShimeji: boolPref(res.user.show_shimeji, true),
      shimejiCount: clampShimejiCount(res.user.shimeji_count, 1),
      showEmojiEffects: boolPref(res.user.show_emoji_effects, true),
      showNameEffects: boolPref(res.user.show_name_effects, true),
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
    set({
      user: null,
      unreadNotifs: 0,
      unreadMessages: 0,
      musicConvId: null,
      musicState: null,
      musicBuffering: false,
      musicAutoplayBlocked: false,
      activeCallId: null,
      activeCall: null,
      activeCallIceServers: [],
      activeCallRole: null,
      activeCallConnected: false,
      activeCallReconnecting: false,
      activeCallNetworkError: null,
      activeCallElapsed: 0,
      incomingCall: null,
    });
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
      showShimeji: boolPref(res.user.show_shimeji, get().showShimeji),
      shimejiCount: clampShimejiCount(res.user.shimeji_count, get().shimejiCount),
      showEmojiEffects: boolPref(res.user.show_emoji_effects, get().showEmojiEffects),
      showNameEffects: boolPref(res.user.show_name_effects, get().showNameEffects),
    });
  },

  setUnreadNotifs: (n) => {
    if (get().unreadNotifs !== n) set({ unreadNotifs: n });
  },
  setUnreadMessages: (n) => {
    if (get().unreadMessages !== n) set({ unreadMessages: n });
  },
  setUnreadCounts: (notifs, messages) => {
    const s = get();
    if (s.unreadNotifs !== notifs || s.unreadMessages !== messages) {
      set({ unreadNotifs: notifs, unreadMessages: messages });
    }
  },
  triggerHomeRefresh: () => set((s) => ({ homeRefreshTick: s.homeRefreshTick + 1 })),
  triggerOpenStory: () => set((s) => ({ openStoryTick: s.openStoryTick + 1 })),
  triggerEmojiBurst: (symbol) => {
    if (!get().showEmojiEffects) return;
    set({ emojiBurst: { id: Date.now() + Math.random(), symbol } });
  },
  setPickerActive: (pickerActive) => set({ pickerActive }),
  setTheme: (theme) => set({ theme }),
  setLocale: (locale) => set({ locale }),
  setShowShimeji: (showShimeji) => set({ showShimeji }),
  setShimejiCount: (n) => set({ shimejiCount: clampShimejiCount(n, 1) }),
  setShowEmojiEffects: (showEmojiEffects) => set({ showEmojiEffects }),
  setShowNameEffects: (showNameEffects) => set({ showNameEffects }),
  setMusicSession: (convId, state) => {
    if (!state || !state.bot_in_group) {
      if (get().musicConvId === convId) {
        set({ musicConvId: null, musicState: null, musicBuffering: false, musicAutoplayBlocked: false });
      }
      return;
    }
    set({
      musicConvId: convId,
      musicState: state,
      musicReceivedAt: Date.now(),
    });
  },
  clearMusicSession: () =>
    set({
      musicConvId: null,
      musicState: null,
      musicBuffering: false,
      musicAutoplayBlocked: false,
    }),
  setMusicPlaybackFlags: (flags) =>
    set((s) => ({
      musicBuffering: flags.buffering !== undefined ? flags.buffering : s.musicBuffering,
      musicAutoplayBlocked: flags.autoplayBlocked !== undefined ? flags.autoplayBlocked : s.musicAutoplayBlocked,
    })),
  triggerMusicUnlock: () => set((s) => ({ musicUnlockTick: s.musicUnlockTick + 1, musicAutoplayBlocked: false })),
  setActiveCallSession: (call, role, iceServers) =>
    set({
      activeCallId: call?.id ? String(call.id) : null,
      activeCall: call,
      activeCallRole: role,
      activeCallIceServers: Array.isArray(iceServers) ? iceServers : [],
      activeCallConnected: false,
      activeCallReconnecting: false,
      activeCallNetworkError: null,
      activeCallElapsed: 0,
      activeCallMuted: false,
      activeCallCamOff: false,
      activeCallFrontCam: true,
      activeCallSpeaker: call?.call_type === 'video',
      incomingCall: null,
    }),
  patchActiveCallMeta: (patch) => set(patch),
  dispatchCallCommand: (type, payload) =>
    set({ activeCallCommand: { id: Date.now() + Math.random(), type, payload } }),
  clearActiveCall: () =>
    set({
      activeCallId: null,
      activeCall: null,
      activeCallIceServers: [],
      activeCallRole: null,
      activeCallConnected: false,
      activeCallReconnecting: false,
      activeCallNetworkError: null,
      activeCallElapsed: 0,
      activeCallMuted: false,
      activeCallCamOff: false,
      activeCallFrontCam: true,
      activeCallSpeaker: false,
      activeCallCommand: null,
    }),
  setIncomingCall: (incomingCall) => set({ incomingCall }),
}));
