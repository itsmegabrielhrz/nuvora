import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'nuvora_api_bearer_token';
const USER_CACHE_KEY = 'nuvora_cached_user_json';
const DEFAULT_API = 'https://mierunai.dev/api/v1';

// In-memory token & short-lived GET cache to avoid Android Keystore decrypt latency & screen-switch spinners
let memToken: string | null | undefined = undefined;
const GET_CACHE_TTL_MS = 20000;
const getCache = new Map<string, { ts: number; data: any }>();
const inFlightGets = new Map<string, Promise<any>>();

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
 * Guarantees every uploaded avatar, post photo, cover, and reel video URL
 * points to the live HTTPS server origin (fixing any stale domain or relative /uploads path).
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

export async function apiRequest<T = any>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: any; isMultipart?: boolean; fresh?: boolean } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const normPath = path.startsWith('/') ? path : '/' + path;

  // Deduplicate concurrent identical GET requests
  if (method === 'GET' && !options.fresh) {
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
    const res = await fetch(url, {
      method,
      headers,
      body,
    });

    const data = await res.json().catch(() => ({ ok: false, error: 'Unable to parse server response.' }));
    if (!res.ok || data.ok === false) {
      throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
    }

    if (method === 'GET') {
      if (getCache.size > 60) {
        const firstKey = getCache.keys().next().value;
        if (firstKey) getCache.delete(firstKey);
      }
      getCache.set(normPath, { ts: Date.now(), data });
    } else {
      // Mutations invalidate stale list caches gently
      const root = '/' + (normPath.split('/')[1] || '');
      clearApiCache(root);
    }
    return data as T;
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
