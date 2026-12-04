# Menjalankan & Build Aplikasi Android & iOS NUVORA di GitHub

Ya! Aplikasi `nuvora-mobile` **bisa dijalankan, diuji, dan di-build langsung di GitHub** tanpa perlu menginstall Android Studio atau punya komputer Mac secara lokal. Berikut 3 cara yang sudah disiapkan di proyek ini:

---

## 1. Build Android `.apk` 100% Langsung di GitHub Actions (Tanpa Akun Expo!)
Workflow yang sudah tersedia: `.github/workflows/build-android-apk.yml`

**Cara pakai:**
1. Buat repository baru di GitHub (misalnya `nuvora-mobile`) dan upload seluruh isi `nuvora-mobile-v1.1.zip` (pastikan folder `.github/workflows/` ikut ter-upload).
2. Buka repository di GitHub â†’ klik tab **Actions**.
3. Pilih workflow **"Build Android APK Directly on GitHub"**.
4. Klik tombol **Run workflow** â†’ masukkan URL API cPanel Anda (default `https://mierunai.dev/api/v1`) â†’ pilih `release` atau `debug` â†’ klik **Run workflow**.
5. Tunggu ~6â€“10 menit hingga selesai, lalu download file **`nuvora-android-release-apk`** di bagian **Artifacts** dan langsung install di HP Android!

*(Catatan: Untuk rilis Google Play Store, gunakan signing keystore sendiri via EAS Build di poin 2).*

---

## 2. Build Android (APK/AAB) & iOS (Simulator / App Store IPA) di GitHub + Expo EAS
Workflow yang sudah tersedia: `.github/workflows/eas-build-android-ios.yml`

Karena iOS memerlukan toolchain macOS & Apple code-signing, cara paling rapi dan gratis/murah dari GitHub adalah menghubungkan **GitHub Actions + Expo EAS**:
1. Buat akun gratis di [expo.dev](https://expo.dev) â†’ buka **Account Settings â†’ Access Tokens** â†’ buat token baru.
2. Di repository GitHub Anda, buka **Settings â†’ Secrets and variables â†’ Actions â†’ New repository secret**:
   - Name: `EXPO_TOKEN`
   - Secret: *(paste token dari expo.dev)*
3. Buka tab **Actions** â†’ pilih **"Build Android & iOS via Expo EAS"** â†’ klik **Run workflow**:
   - `platform`: pilih `android`, `ios`, atau `all`
   - `profile`: pilih `preview` (Android APK / iOS Simulator) atau `production` (Play Store AAB / App Store IPA; iOS production memerlukan Apple Developer Account).
4. Hasil build muncul di dashboard `expo.dev` lengkap dengan QR code untuk di-install langsung ke HP.

---

## 3. Menjalankan Live Preview di HP lewat GitHub Codespaces (Tanpa Install Node.js di PC!)
1. Buka repository `nuvora-mobile` di GitHub â†’ klik tombol hijau **Code â†’ Codespaces â†’ Create codespace on main**.
2. Di terminal browser Codespaces, jalankan:
   ```bash
   npm install --legacy-peer-deps
   npx expo start --tunnel
   ```
3. Scan QR Code yang muncul dengan aplikasi **Expo Go** di Android atau iPhone Anda â€” aplikasi NUVORA langsung terbuka secara live di HP dan terhubung ke `https://mierunai.dev/api/v1`!

---

## 4. Pemeriksaan Otomatis CI (Typecheck)
Setiap kali Anda melakukan `push` atau `pull request` ke branch `main`, workflow `.github/workflows/mobile-ci.yml` otomatis memeriksa:
- Instalasi dependensi (`npm install`)
- Pengecekan tipe TypeScript (`tsc --noEmit`)
- Validasi konfigurasi `app.json` (`npx expo config`)
