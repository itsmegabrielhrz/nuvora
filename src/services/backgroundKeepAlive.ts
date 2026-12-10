import { NativeModules, Platform } from 'react-native';

type KeepAliveMode = 'music' | 'call';

interface NuvoraKeepAliveNative {
  startService: (mode: string, title: string, subtitle: string) => void;
  stopService: (mode: string) => void;
}

function getNative(): NuvoraKeepAliveNative | null {
  if (Platform.OS !== 'android') return null;
  const mod = (NativeModules as any)?.NuvoraKeepAlive;
  if (mod && typeof mod.startService === 'function' && typeof mod.stopService === 'function') {
    return mod as NuvoraKeepAliveNative;
  }
  return null;
}

/**
 * Starts Android Foreground Service (mediaPlayback | microphone) + Partial WakeLock + WifiLock
 * so active calls and group music bot playback NEVER stop when switching to another app or locking screen.
 */
export function startBackgroundKeepAlive(mode: KeepAliveMode, title: string, subtitle: string): void {
  try {
    getNative()?.startService(mode, title, subtitle);
  } catch {
    // Gracefully ignored in Expo Go / iOS (iOS uses UIBackgroundModes: ["audio"])
  }
}

export function stopBackgroundKeepAlive(mode: KeepAliveMode | 'all'): void {
  try {
    getNative()?.stopService(mode);
  } catch {
    // Non-fatal
  }
}
