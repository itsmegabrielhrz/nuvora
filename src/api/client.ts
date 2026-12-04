import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'nuvora_api_bearer_token';
const USER_CACHE_KEY = 'nuvora_cached_user_json';
const DEFAULT_API = 'https://mierunai.dev/api/v1';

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

export async function getStoredToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setStoredToken(token: string | null): Promise<void> {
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

export async function apiRequest<T = any>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: any; isMultipart?: boolean } = {}
): Promise<T> {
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

  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : '/' + path}`;
  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body,
  });

  const data = await res.json().catch(() => ({ ok: false, error: 'Unable to parse server response.' }));
  if (!res.ok || data.ok === false) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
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
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.ok !== false) {
          resolve(data as T);
        } else {
          reject(new ApiError(data.error || `Upload failed (${xhr.status})`, xhr.status));
        }
      } catch {
        reject(new ApiError('Invalid server response during upload.', xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError('Network error during upload.', 0));
    xhr.send(formData as any);
  });
}
