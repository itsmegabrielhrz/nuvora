import Constants from 'expo-constants';
import { Alert, Linking } from 'react-native';

export interface NuvoraAppRelease {
  available: boolean;
  version_name: string;
  version_code: number;
  download_url: string;
  direct_url?: string;
  changelog?: string[];
  force_update?: boolean;
}

function semverToCode(ver: string): number {
  const m = ver.replace(/^v/i, '').match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3] || 0);
}

/**
 * Checks Mierunai Portal /api/nuvora.php (dash.mierunai.dev) for newer NUVORA APK releases.
 */
export async function checkAppUpdate(manual = false): Promise<void> {
  const configuredUrl =
    process.env.EXPO_PUBLIC_UPDATE_URL ||
    (Constants.expoConfig?.extra?.updateUrl as string | undefined) ||
    'https://dash.mierunai.dev/api/nuvora.php';

  const candidates = Array.from(
    new Set([configuredUrl, 'https://dash.mierunai.dev/api/nuvora.php'].filter(Boolean))
  );

  const currentVer = Constants.expoConfig?.version || '1.6.0';
  const currentCode = semverToCode(currentVer);

  let data: NuvoraAppRelease | null = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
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
    if (manual) Alert.alert('Update Check', 'Tidak dapat menghubungi server update Mierunai saat ini.');
    return;
  }

  const targetUrl = data.download_url || data.direct_url || '';
  if (data.available && data.version_code > currentCode && targetUrl) {
    const notes =
      Array.isArray(data.changelog) && data.changelog.length > 0
        ? '\n\n' + data.changelog.slice(0, 5).map((c) => '- ' + c).join('\n')
        : '';
    Alert.alert(
      `Update Tersedia: v${data.version_name}`,
      `Versi terbaru NUVORA sudah tersedia untuk diunduh.${notes}`,
      [
        ...(data.force_update ? [] : [{ text: 'Nanti', style: 'cancel' as const }]),
        { text: 'Download APK', onPress: () => Linking.openURL(targetUrl) },
      ]
    );
  } else if (manual) {
    Alert.alert('Sudah Terbaru', `Anda menggunakan NUVORA versi terbaru (v${currentVer}).`);
  }
}
