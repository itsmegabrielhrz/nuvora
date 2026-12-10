import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'nuvora_api_bearer_token';
const USER_CACHE_KEY = 'nuvora_cached_user_json';
const DEFAULT_API = 'https://mierunai.dev/api/v1';
const DISK_CACHE_FILE = `${FileSystem.cacheDirectory || FileSystem.documentDirectory || ''}nuvora_swr_cache_v2.json`;

// In-memory token & SWR cache + debounced disk persistence for <50ms cold starts
let memToken: string | null | undefined = undefined;
const GET_CACHE_TTL_MS = 18000;
const DISK_CACHE_MAX_AGE_MS = 1000 * 60 * 60 * 12; // 12 hours stale-while-revalidate
const PERSIST_PREFIXES = ['/feed?', '/messages', '/friends', '/reels', '/daily-trend', '/pages?', '/communities', '/subscription'];
const getCache = new Map<string, { ts: number; data: any }>();
const inFlightGets = new Map<string, Promise<any>>();
let diskHydrated = false;
let diskSaveTimer: ReturnType<typeof setTimeout> | null = null;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  const fromExtra = Constants.expoConfig?.extra?.apiUrl as string | undefined;
  return (fromEnv || fromExtra || DEFAULT_API).replace(/\/+$/, '');
}

export function getSiteOrigin(): string {
  return getApiBaseUrl().replace(/\/api\/v1$/i, '');
}

/**
 * Guarantees every uploaded avatar, post photo, cover, cloud media, and reel video URL
 * points to the live HTTPS server origin (including /uploads/... and /media/gdrive/...).
 */
export function resolveMediaUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const origin = getSiteOrigin();
  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }
  if (/^https?:\/\/nuvora\.loc\.cc\//i.test(trimmed)) {
    return trimmed.replace(/^https?:\/\/nuvora\.loc\.cc/i, origin);
  }
  return trimmed;
}

/**
 * Hydrates critical GET responses from disk cache once on cold boot so the user
 * immediately sees cached Feed/Messages/Pages instead of waiting on mobile latency.
 */
export async function hydrateApiDiskCache(): Promise<void> {
  if (diskHydrated || !DISK_CACHE_FILE) return;
  diskHydrated = true;
  try {
    const info = await FileSystem.getInfoAsync(DISK_CACHE_FILE);
    if (!info.exists) return;
    const raw = await FileSystem.readAsStringAsync(DISK_CACHE_FILE);
    const parsed = JSON.parse(raw) as Record<string, { ts: number; data: any }>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed || {})) {
      if (v && typeof v.ts === 'number' && now - v.ts < DISK_CACHE_MAX_AGE_MS && !getCache.has(k)) {
        getCache.set(k, v);
      }
    }
  } catch {
    // Ignore corrupt or unavailable disk cache
  }
}

function scheduleDiskCacheFlush(): void {
  if (!DISK_CACHE_FILE) return;
  if (diskSaveTimer) return;
  diskSaveTimer = setTimeout(() => {
    diskSaveTimer = null;
    try {
      const snapshot: Record<string, { ts: number; data: any }> = {};
      let count = 0;
      for (const [k, v] of getCache.entries()) {
        if (PERSIST_PREFIXES.some((p) => k.startsWith(p))) {
          snapshot[k] = v;
          count++;
          if (count >= 14) break;
        }
      }
      const serialized = JSON.stringify(snapshot);
      if (serialized.length < 450000) {
        FileSystem.writeAsStringAsync(DISK_CACHE_FILE, serialized).catch(() => {});
      }
    } catch {
      // Non-fatal
    }
  }, 2500);
}

export async function getStoredToken(): Promise<string | null> {
  if (memToken !== undefined) return memToken;
  try {
    memToken = await SecureStore.getItemAsync(TOKEN_KEY);
    return memToken;
  } catch {
    memToken = null;
    return null;
  }
}

export async function setStoredToken(token: string | null): Promise<void> {
  memToken = token;
  if (!token) {
    getCache.clear();
    inFlightGets.clear();
    if (DISK_CACHE_FILE) {
      FileSystem.deleteAsync(DISK_CACHE_FILE, { idempotent: true }).catch(() => {});
    }
  }
  try {
    if (token) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    }
  } catch {
    // Ignore on unsupported runtime
  }
}

export async function getCachedUser<T = any>(): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function setCachedUser(user: any | null): Promise<void> {
  try {
    if (user) {
      await SecureStore.setItemAsync(USER_CACHE_KEY, JSON.stringify(user));
    } else {
      await SecureStore.deleteItemAsync(USER_CACHE_KEY);
    }
  } catch {
    // Ignore storage limits
  }
}

/**
 * Returns last cached GET payload synchronously for instant stale-while-revalidate screen mounts.
 */
export function getCachedApiResponse<T = any>(path: string): T | null {
  const key = path.startsWith('/') ? path : '/' + path;
  const hit = getCache.get(key);
  return hit ? (hit.data as T) : null;
}

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const k of getCache.keys()) {
    if (k.startsWith(prefix)) getCache.delete(k);
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, controller ? { ...init, signal: controller.signal } : init);
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new ApiError('Koneksi timeout. Periksa jaringan internet Anda.', 408);
    }
    throw new ApiError('Tidak dapat terhubung ke server NUVORA.', 0);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    body?: any;
    isMultipart?: boolean;
    fresh?: boolean;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const normPath = path.startsWith('/') ? path : '/' + path;
  const timeoutMs = options.timeoutMs ?? (method === 'GET' ? 15000 : 25000);

  // Fast-path fresh memory cache hit when caller doesn't force reload
  if (method === 'GET' && !options.fresh) {
    const cached = getCache.get(normPath);
    if (cached && Date.now() - cached.ts < GET_CACHE_TTL_MS) {
      return cached.data as T;
    }
    const existing = inFlightGets.get(normPath);
    if (existing) return existing as Promise<T>;
  }

  const run = async (): Promise<T> => {
    const token = await getStoredToken();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let body: any = undefined;
    if (options.body !== undefined) {
      if (options.isMultipart || options.body instanceof FormData) {
        body = options.body;
      } else {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(options.body);
      }
    }

    const url = `${getApiBaseUrl()}${normPath}`;
    const maxAttempts = method === 'GET' ? 2 : 1;
    let lastErr: any = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetchWithTimeout(url, { method, headers, body }, timeoutMs);
        const data = await res.json().catch(() => ({ ok: false, error: 'Unable to parse server response.' }));
        if (!res.ok || data.ok === false) {
          const apiErr = new ApiError(data.error || `Request failed (${res.status})`, res.status);
          // Retry transient 502/503/504 once for idempotent GETs
          if (attempt + 1 < maxAttempts && (res.status === 502 || res.status === 503 || res.status === 504)) {
            lastErr = apiErr;
            await new Promise((r) => setTimeout(r, 350));
            continue;
          }
          throw apiErr;
        }

        if (method === 'GET') {
          if (getCache.size > 60) {
            const firstKey = getCache.keys().next().value;
            if (firstKey) getCache.delete(firstKey);
          }
          getCache.set(normPath, { ts: Date.now(), data });
          if (PERSIST_PREFIXES.some((p) => normPath.startsWith(p))) {
            scheduleDiskCacheFlush();
          }
        } else {
          const root = '/' + (normPath.split('/')[1] || '');
          clearApiCache(root);
        }
        return data as T;
      } catch (err: any) {
        lastErr = err;
        if (attempt + 1 < maxAttempts && (err?.status === 0 || err?.status === 408)) {
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        throw err;
      }
    }
    throw lastErr || new ApiError('Request failed.', 0);
  };

  if (method === 'GET') {
    const p = run().finally(() => {
      inFlightGets.delete(normPath);
    });
    inFlightGets.set(normPath, p);
    return p;
  }
  return run();
}

/**
 * Multipart upload with real percentage progress callback (used for Reels & Photo/Video Posts).
 */
export async function uploadWithProgress<T = any>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  const token = await getStoredToken();
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : '/' + path}`;

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.timeout = 180000;
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (onProgress) onProgress(100);
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.ok !== false) {
          clearApiCache();
          resolve(data as T);
        } else {
          reject(new ApiError(data.error || `Upload failed (HTTP ${xhr.status})`, xhr.status));
        }
      } catch {
        reject(new ApiError(`Server returned HTTP ${xhr.status}. Check PHP upload limits or server logs.`, xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError('Network error during upload.', 0));
    xhr.ontimeout = () => reject(new ApiError('Upload timed out. Please try a shorter/smaller video.', 408));
    xhr.onabort = () => reject(new ApiError('Upload was cancelled.', 0));
    xhr.send(formData as any);
  });
}
