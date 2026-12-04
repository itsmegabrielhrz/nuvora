import Constants from 'expo-constants';
import { Alert, Linking } from 'react-native';

export interface NuvoraAppRelease {
  available: boolean;
  version_name: string;
  version_code: number;
  download_url: string;
  changelog?: string[];
  force_update?: boolean;
}

function semverToCode(ver: string): number {
  const m = ver.replace(/^v/i, '').match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3] || 0);
}

/**
 * Checks portal /api/nuvora.php for newer NUVORA APK / iOS release versions.
 */
export async function checkAppUpdate(manual = false): Promise<void> {
  const updateUrl =
    process.env.EXPO_PUBLIC_UPDATE_URL ||
    (Constants.expoConfig?.extra?.updateUrl as string | undefined) ||
    '';
  if (!updateUrl) {
    if (manual) Alert.alert('App Version', `NUVORA v${Constants.expoConfig?.version || '1.3.0'} (Latest)`);
    return;
  }

  try {
    const res = await fetch(updateUrl);
    const data = (await res.json()) as NuvoraAppRelease;
    const currentVer = Constants.expoConfig?.version || '1.3.0';
    const currentCode = semverToCode(currentVer);

    if (data.available && data.version_code > currentCode && data.download_url) {
      const notes = Array.isArray(data.changelog) && data.changelog.length > 0 ? '\n\n' + data.changelog.slice(0, 4).map((c) => '- ' + c).join('\n') : '';
      Alert.alert(
        `Update Available: v${data.version_name}`,
        `A newer version of NUVORA is available.${notes}`,
        [
          ...(data.force_update ? [] : [{ text: 'Later', style: 'cancel' as const }]),
          { text: 'Download Now', onPress: () => Linking.openURL(data.download_url) },
        ]
      );
    } else if (manual) {
      Alert.alert('Up to Date', `You are using the latest version of NUVORA (v${currentVer}).`);
    }
  } catch {
    if (manual) Alert.alert('Update Check', 'Unable to reach the update server right now.');
  }
}
