# Panduan Menjalankan & Build Aplikasi Android & iOS NUVORA

Aplikasi mobile ini terhubung langsung ke backend cPanel NUVORA Anda di:
`https://mierunai.dev/api/v1`

---

## Prasyarat Komputer / Build Cloud
1. **Node.js LTS (18 / 20 / 22)** â€” install dari https://nodejs.org
2. **Backend cPanel v1.1** sudah terpasang dan aktif di `https://mierunai.dev` (memiliki endpoint `/api/v1/*` dan tabel `user_tokens` + `user_devices`).
3. Akun gratis **Expo EAS** (https://expo.dev) untuk build APK/AAB Android dan IPA iOS di cloud (bahkan dari Windows, tanpa perlu Mac!).

---

## Langkah 1 â€” Instalasi & Jalankan di HP (Expo Go)
```bash
cd nuvora-mobile
cp .env.example .env
npm install
npx expo start
```
Scan QR Code menggunakan aplikasi **Expo Go** di Android atau iOS.

---

## Langkah 2 â€” Build APK Android (Langsung Install di HP)
```bash
npm install -g eas-cli
eas login
eas build:configure
npm run build:android:apk
```
Setelah selesai di cloud EAS, Anda akan mendapat link download file `.apk` yang bisa langsung di-install di HP Android!

## Langkah 3 â€” Build Production untuk Google Play Store (AAB)
```bash
npm run build:android:prod
```

## Langkah 4 â€” Build iOS (Simulator / TestFlight / App Store)
- **iOS Simulator Build**:
  ```bash
  npm run build:ios:sim
  ```
- **iOS Production IPA (TestFlight / App Store)** â€” memerlukan akun Apple Developer:
  ```bash
  npm run build:ios:prod
  ```

---

## Konfigurasi Deep Links & Push Notifications
- **Android App Links**: Pastikan `https://mierunai.dev/.well-known/assetlinks.json` dipasang setelah Anda mendapat SHA-256 keystore dari `eas credentials`.
- **iOS Universal Links**: Pasang `https://mierunai.dev/.well-known/apple-app-site-association` untuk `dev.mierunai.nuvora`.
- **Push Notifications**: Token Expo Push otomatis didaftarkan ke tabel `user_devices` melalui `POST /api/v1/devices/push-token`. Payload lock-screen tidak pernah mengirimkan isi pesan privat.
