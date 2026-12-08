import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as SecureStore from 'expo-secure-store';
import { Alert, Linking, Platform } from 'react-native';

const DISMISSED_UPDATE_KEY = 'nuvora_dismissed_update_v1';

export interface NuvoraAppRelease {
  available: boolean;
  version_name: string;
  version_code: number;
  download_url: string;
  direct_url?: string;
  ios_url?: string;
  size_label?: string;
  changelog?: string[];
  force_update?: boolean;
}

function semverToCode(ver: string): number {
  const normalized = ver.replace(/(\d),(\d)/g, '$1.$2');
  const m = normalized.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3] || 0);
}

/**
 * Normalizes version labels so GitHub tags ("KuroFrost-2.2") match app display names ("KuroFrost 2.2").
 */
function normalizeVersionLabel(ver: string): string {
  return ver
    .trim()
    .replace(/^v(?=\d)/i, '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function getCurrentVersionCode(): { code: number; exact: boolean } {
  const extraCode = Number((Constants.expoConfig?.extra as any)?.versionCode || 0);
  if (extraCode > 0) return { code: extraCode, exact: true };

  const cfgCode = Number(Constants.expoConfig?.android?.versionCode || 0);
  if (cfgCode > 0) return { code: cfgCode, exact: true };

  const nativeCode = Number((Constants as any).nativeBuildVersion || 0);
  if (nativeCode > 0) return { code: nativeCode, exact: true };

  return { code: semverToCode(Constants.expoConfig?.version || '2.9.0') || 20900, exact: false };
}

export function getAppVersionLabel(): string {
  return (
    (Constants.expoConfig?.extra?.versionName as string | undefined) ||
    Constants.expoConfig?.version ||
    'KuroFrost 2.9'
  );
}

export async function downloadAndInstallApk(
  url: string,
  versionLabel: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  if (Platform.OS !== 'android') {
    await Linking.openURL(url);
    return;
  }

  try {
    const safeName = `NUVORA-${versionLabel.replace(/[^A-Za-z0-9._-]/g, '') || 'update'}.apk`;
    const localUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${safeName}`;

    // Delete stale cached file if exists
    const existing = await FileSystem.getInfoAsync(localUri);
    if (existing.exists) {
      await FileSystem.deleteAsync(localUri, { idempotent: true });
    }

    onProgress?.(1);
    const dl = FileSystem.createDownloadResumable(url, localUri, {}, (prog) => {
      if (prog.totalBytesExpectedToWrite > 0) {
        const pct = Math.max(1, Math.min(100, Math.round((prog.totalBytesWritten / prog.totalBytesExpectedToWrite) * 100)));
        onProgress?.(pct);
      }
    });

    const result = await dl.downloadAsync();
    if (!result || !result.uri) {
      throw new Error('Gagal mengunduh file APK.');
    }
    onProgress?.(100);

    // Launch native Android Package Installer directly via FileProvider content URI
    const contentUri = await FileSystem.getContentUriAsync(result.uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      flags: 1 | 268435456, // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
      type: 'application/vnd.android.package-archive',
    });
  } catch {
    // Safe fallback to system browser download if OS blocks direct package installer intent
    onProgress?.(0);
    await Linking.openURL(url);
  }
}

/**
 * Checks Mierunai Portal /api/nuvora.php (dash.mierunai.dev) for newer NUVORA releases.
 * Supports unique codename versions (e.g. KuroFrost) + numeric versionCode, with direct in-app download & install on Android.
 */
export async function checkAppUpdate(
  manual = false,
  onProgress?: (pct: number) => void
): Promise<NuvoraAppRelease | null> {
  const configuredUrl =
    process.env.EXPO_PUBLIC_UPDATE_URL ||
    (Constants.expoConfig?.extra?.updateUrl as string | undefined) ||
    'https://dash.mierunai.dev/api/nuvora.php';

  const candidates = Array.from(
    new Set([configuredUrl, 'https://dash.mierunai.dev/api/nuvora.php'].filter(Boolean))
  );

  const currentLabel = getAppVersionLabel();
  const currentTag = String((Constants.expoConfig?.extra as any)?.releaseTag || '');
  const { code: currentCode, exact: hasExactCode } = getCurrentVersionCode();

  let data: NuvoraAppRelease | null = null;
  for (const url of candidates) {
    try {
      const res = await fetch(`${url}?_=${Date.now()}`, { headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const json = (await res.json()) as NuvoraAppRelease;
      if (json && typeof json.available === 'boolean') {
        data = json;
        break;
      }
    } catch {
      // try next fallback URL
    }
  }

  if (!data) {
    if (manual) Alert.alert('Periksa Update', 'Tidak dapat menghubungi server update Mierunai saat ini.');
    return null;
  }

  const targetUrl =
    Platform.OS === 'ios'
      ? data.ios_url || data.direct_url || data.download_url || ''
      : data.direct_url || data.download_url || '';

  const remoteName = String(data.version_name || '').trim();
  const remoteCode = Number(data.version_code || 0) || semverToCode(remoteName);
  const normRemote = normalizeVersionLabel(remoteName);
  const normCurrent = normalizeVersionLabel(currentLabel);
  const normTag = normalizeVersionLabel(currentTag);
  const sameNormalizedName =
    normRemote !== '' && (normRemote === normCurrent || (normTag !== '' && normRemote === normTag));

  let isNewer = false;
  if (Boolean(data.available) && Boolean(targetUrl)) {
    if (remoteCode > 0 && hasExactCode) {
      // Numeric build versionCode is the single source of truth: equal or lower code is NEVER an update
      isNewer = remoteCode > currentCode;
    } else if (remoteCode > 0) {
      isNewer = remoteCode > currentCode && !sameNormalizedName;
    } else {
      isNewer = normRemote !== '' && !sameNormalizedName;
    }
  }

  // Skip nagging on automatic startup if the user tapped "Nanti" for this exact release within 24h
  const releaseKey = `${remoteCode}:${normRemote}`;
  if (isNewer && !manual && !data.force_update) {
    try {
      const saved = await SecureStore.getItemAsync(DISMISSED_UPDATE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { key?: string; at?: number };
        if (parsed.key === releaseKey && parsed.at && Date.now() - parsed.at < 24 * 60 * 60 * 1000) {
          return data;
        }
      }
    } catch {
      // ignore storage read error
    }
  }

  if (isNewer) {
    const notes =
      Array.isArray(data.changelog) && data.changelog.length > 0
        ? '\n\n' + data.changelog.slice(0, 5).map((c) => '• ' + c).join('\n')
        : '';
    const sizeTxt = data.size_label ? ` (${data.size_label})` : '';
    Alert.alert(
      `Update Tersedia: ${remoteName}`,
      `Versi terbaru NUVORA${sizeTxt} siap diunduh & langsung di-install.${notes}`,
      [
        ...(data.force_update
          ? []
          : [
              {
                text: 'Nanti',
                style: 'cancel' as const,
                onPress: () => {
                  SecureStore.setItemAsync(
                    DISMISSED_UPDATE_KEY,
                    JSON.stringify({ key: releaseKey, at: Date.now() })
                  ).catch(() => {});
                },
              },
            ]),
        {
          text: Platform.OS === 'android' ? 'Unduh & Install' : 'Update Sekarang',
          onPress: () => {
            downloadAndInstallApk(targetUrl, remoteName, onProgress).catch(() => {});
          },
        },
      ]
    );
  } else if (manual) {
    Alert.alert('Sudah Terbaru', `Anda menggunakan NUVORA versi terbaru (${currentLabel}).`);
  }
  return data;
}
