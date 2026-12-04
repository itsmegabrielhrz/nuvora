import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'nuvora_api_bearer_token';
const DEFAULT_API = 'https://nuvora.loc.cc/api/v1';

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
    // Fallback ignored on non-secure web preview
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
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
