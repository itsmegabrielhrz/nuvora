/**
 * Expo Config Plugin: NUVORA Android Background Media & Active Call Keep-Alive
 *
 * Adds a real Android Foreground Service (NuvoraKeepAliveService) with:
 * - FOREGROUND_SERVICE_MEDIA_PLAYBACK (keeps Group Music Bot playing when switching apps / locking screen)
 * - FOREGROUND_SERVICE_MICROPHONE (keeps active 1-on-1 Audio/Video Calls connected in background)
 * - PARTIAL_WAKE_LOCK & WIFI_MODE_FULL_HIGH_PERF while either music or call is active
 * - Safe Android 14/15 permission checks so startForeground never throws SecurityException
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withMainApplication, withDangerousMod } = require('expo/config-plugins');

const SERVICE_CLASS = 'NuvoraKeepAliveService';
const MODULE_CLASS = 'NuvoraKeepAliveModule';
const PACKAGE_CLASS = 'NuvoraKeepAlivePackage';

function buildServiceKt(pkgName) {
  return `package ${pkgName}

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

class ${SERVICE_CLASS} : Service() {
  companion object {
    const val CHANNEL_ID = "nuvora_bg_keepalive"
    const val NOTIF_ID = 44019
    const val ACTION_START = "dev.mierunai.nuvora.KEEPALIVE_START"
    const val ACTION_STOP = "dev.mierunai.nuvora.KEEPALIVE_STOP"
    const val EXTRA_MODE = "mode"
    const val EXTRA_TITLE = "title"
    const val EXTRA_SUBTITLE = "subtitle"

    @Volatile var musicActive: Boolean = false
    @Volatile var callActive: Boolean = false
    @Volatile var activeInstance: ${SERVICE_CLASS}? = null
    @Volatile var musicTitle: String = "NUVORA Music"
    @Volatile var musicSubtitle: String = "Sedang diputar di latar belakang"
    @Volatile var callTitle: String = "Panggilan NUVORA"
    @Volatile var callSubtitle: String = "Panggilan berlangsung — ketuk untuk kembali"

    fun requestStop(context: Context, mode: String) {
      if (mode == "call") callActive = false
      else if (mode == "music") musicActive = false
      else {
        callActive = false
        musicActive = false
      }
      if (!callActive && !musicActive) {
        try {
          context.stopService(Intent(context, ${SERVICE_CLASS}::class.java))
        } catch (_: Throwable) {}
      } else {
        try {
          activeInstance?.promoteForeground()
        } catch (_: Throwable) {}
      }
    }
  }

  private var wakeLock: PowerManager.WakeLock? = null
  private var wifiLock: WifiManager.WifiLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    activeInstance = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    activeInstance = this
    val action = intent?.action ?: ACTION_START
    val mode = intent?.getStringExtra(EXTRA_MODE) ?: "music"
    val title = intent?.getStringExtra(EXTRA_TITLE)
    val subtitle = intent?.getStringExtra(EXTRA_SUBTITLE)

    if (action == ACTION_STOP) {
      if (mode == "call") callActive = false
      else if (mode == "music") musicActive = false
      else {
        callActive = false
        musicActive = false
      }
      if (!callActive && !musicActive) {
        releaseLocks()
        try {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
          } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
          }
        } catch (_: Throwable) {}
        stopSelf()
        return START_NOT_STICKY
      }
      promoteForeground()
      return START_STICKY
    }

    if (mode == "call") {
      callActive = true
      if (!title.isNullOrBlank()) callTitle = title
      if (!subtitle.isNullOrBlank()) callSubtitle = subtitle
    } else {
      musicActive = true
      if (!title.isNullOrBlank()) musicTitle = title
      if (!subtitle.isNullOrBlank()) musicSubtitle = subtitle
    }

    acquireLocks()
    promoteForeground()
    return START_STICKY
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      if (nm.getNotificationChannel(CHANNEL_ID) == null) {
        val ch = NotificationChannel(
          CHANNEL_ID,
          "NUVORA Musik & Panggilan Aktif",
          NotificationManager.IMPORTANCE_LOW
        )
        ch.description = "Menjaga musik bot dan panggilan tetap berjalan di latar belakang."
        ch.setSound(null, null)
        ch.enableVibration(false)
        nm.createNotificationChannel(ch)
      }
    }
  }

  private fun buildNotification(): Notification {
    ensureChannel()
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val pi = if (launchIntent != null) PendingIntent.getActivity(this, 0, launchIntent, piFlags) else null

    val shownTitle = if (callActive) callTitle else musicTitle
    val shownSub = if (callActive) callSubtitle else musicSubtitle
    val iconRes = applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_media_play

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(shownTitle)
      .setContentText(shownSub)
      .setSmallIcon(iconRes)
      .setOngoing(true)
      .setSilent(true)
      .setCategory(if (callActive) NotificationCompat.CATEGORY_CALL else NotificationCompat.CATEGORY_SERVICE)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .apply { if (pi != null) setContentIntent(pi) }
      .build()
  }

  private fun promoteForeground() {
    val notif = buildNotification()
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        var fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
        if (callActive) {
          val hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
          if (hasMic && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            fgsType = fgsType or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
          }
        }
        startForeground(NOTIF_ID, notif, fgsType)
      } else {
        startForeground(NOTIF_ID, notif)
      }
    } catch (_: Throwable) {
      try {
        startForeground(NOTIF_ID, notif)
      } catch (_: Throwable) {}
    }
  }

  private fun acquireLocks() {
    try {
      if (wakeLock == null) {
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        wakeLock = pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Nuvora:KeepAliveWakeLock")?.apply {
          setReferenceCounted(false)
        }
      }
      if (wakeLock?.isHeld == false) {
        wakeLock?.acquire(4L * 60L * 60L * 1000L)
      }
    } catch (_: Throwable) {}

    try {
      if (wifiLock == null) {
        val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        val lockMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          WifiManager.WIFI_MODE_FULL_LOW_LATENCY
        } else {
          @Suppress("DEPRECATION")
          WifiManager.WIFI_MODE_FULL_HIGH_PERF
        }
        wifiLock = wm?.createWifiLock(lockMode, "Nuvora:KeepAliveWifiLock")?.apply {
          setReferenceCounted(false)
        }
      }
      if (wifiLock?.isHeld == false) {
        wifiLock?.acquire()
      }
    } catch (_: Throwable) {}
  }

  private fun releaseLocks() {
    try {
      if (wakeLock?.isHeld == true) wakeLock?.release()
    } catch (_: Throwable) {}
    wakeLock = null
    try {
      if (wifiLock?.isHeld == true) wifiLock?.release()
    } catch (_: Throwable) {}
    wifiLock = null
  }

  override fun onDestroy() {
    if (activeInstance === this) activeInstance = null
    musicActive = false
    callActive = false
    releaseLocks()
    super.onDestroy()
  }
}
`;
}

function buildModuleKt(pkgName) {
  return `package ${pkgName}

import android.content.Intent
import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class ${MODULE_CLASS}(private val reactCtx: ReactApplicationContext) : ReactContextBaseJavaModule(reactCtx) {
  override fun getName(): String = "NuvoraKeepAlive"

  @ReactMethod
  fun startService(mode: String, title: String, subtitle: String) {
    try {
      val intent = Intent(reactCtx, ${SERVICE_CLASS}::class.java).apply {
        action = ${SERVICE_CLASS}.ACTION_START
        putExtra(${SERVICE_CLASS}.EXTRA_MODE, mode)
        putExtra(${SERVICE_CLASS}.EXTRA_TITLE, title)
        putExtra(${SERVICE_CLASS}.EXTRA_SUBTITLE, subtitle)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        reactCtx.startForegroundService(intent)
      } else {
        reactCtx.startService(intent)
      }
    } catch (_: Throwable) {}
  }

  @ReactMethod
  fun stopService(mode: String) {
    try {
      ${SERVICE_CLASS}.requestStop(reactCtx, mode)
    } catch (_: Throwable) {}
  }
}
`;
}

function buildPackageKt(pkgName) {
  return `package ${pkgName}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class ${PACKAGE_CLASS} : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(${MODULE_CLASS}(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;
}

module.exports = function withBackgroundMediaAndCalls(config) {
  // 1. Patch AndroidManifest.xml with permissions + Foreground Service declaration
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const neededPerms = [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.WAKE_LOCK',
    ];
    for (const perm of neededPerms) {
      const exists = manifest['uses-permission'].some((p) => p.$ && p.$['android:name'] === perm);
      if (!exists) {
        manifest['uses-permission'].push({ $: { 'android:name': perm } });
      }
    }

    const app = manifest.application && manifest.application[0];
    if (app) {
      app.service = app.service || [];
      const svcExists = app.service.some((s) => s.$ && s.$['android:name'] === `.${SERVICE_CLASS}`);
      if (!svcExists) {
        app.service.push({
          $: {
            'android:name': `.${SERVICE_CLASS}`,
            'android:exported': 'false',
            'android:foregroundServiceType': 'mediaPlayback|microphone',
          },
        });
      }
    }
    return cfg;
  });

  // 2. Write Kotlin native service + bridge module files into android/app/src/main/java/<package>/
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkgName = cfg.android?.package || 'dev.mierunai.nuvora';
      const pkgDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', ...pkgName.split('.'));
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, `${SERVICE_CLASS}.kt`), buildServiceKt(pkgName), 'utf8');
      fs.writeFileSync(path.join(pkgDir, `${MODULE_CLASS}.kt`), buildModuleKt(pkgName), 'utf8');
      fs.writeFileSync(path.join(pkgDir, `${PACKAGE_CLASS}.kt`), buildPackageKt(pkgName), 'utf8');
      return cfg;
    },
  ]);

  // 3. Register NuvoraKeepAlivePackage in MainApplication.kt
  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes(`${PACKAGE_CLASS}()`)) {
      if (contents.includes('PackageList(this).packages.apply {')) {
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          `PackageList(this).packages.apply {\n              add(${PACKAGE_CLASS}())`
        );
      } else if (contents.includes('val packages = PackageList(this).packages')) {
        contents = contents.replace(
          'val packages = PackageList(this).packages',
          `val packages = PackageList(this).packages\n        packages.add(${PACKAGE_CLASS}())`
        );
      }
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
};
