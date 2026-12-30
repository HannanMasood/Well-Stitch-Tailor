# Mobile Packaging & Testing Checklist — Well Stitch Tailor

This app works as an installable **PWA** out of the box and wraps cleanly inside **Capacitor** for native Android (APK/AAB) and iOS (App Store / TestFlight) builds.

## 1. Quick PWA Install (No App Store Needed)
- **Android (Chrome)**: Open the deployed HTTPS URL → tap **Install Mobile App** in **More → Settings** (or the browser install prompt).
- **iOS (Safari)**: Open the deployed HTTPS URL → tap **Share** → **Add to Home Screen**.
- **Verify**: Confirm full-screen standalone launch, charcoal splash/theme bar, safe-area inset spacing on notched phones, and offline banner when toggling Airplane Mode.

## 2. Capacitor Native Mobile Projects (Already Generated)
This repository already includes configured **Capacitor 7** native projects in **`/android/`** and **`/ios/`** (`pk.wellstitch.tailor`), with:
- HTTPS Android WebView scheme (`capacitor.config.json`) for Firebase Auth & offline Firestore persistence.
- Android `CAMERA`, `READ_MEDIA_IMAGES`, and `adjustResize` soft-keyboard handling (`android/app/src/main/AndroidManifest.xml`).
- iOS camera & photo library permission descriptions (`ios/App/App/Info.plist`).
- Official **Well Stitch Tailor** adaptive launcher icons & ivory `#FAF8F4` native splash screen assets.

Whenever you update web code, sync it into both native projects with:
```bash
npm run mobile:build
```
Then open in Android Studio or Xcode to build signed APK / AAB / IPA files:
```bash
npx cap open android   # Build signed APK or Google Play AAB
npx cap open ios       # Run `pod install` on macOS, then Archive for TestFlight / App Store
```

### Android Checklist (`android/`)
1. Open in Android Studio: `npx cap open android`.
2. In `AndroidManifest.xml`, confirm permissions:
   - `INTERNET`
   - `CAMERA` (for fabric intake & expense bill capture)
   - `READ_MEDIA_IMAGES` (Android 13+)
3. Configure `android:windowSoftInputMode="adjustResize"` so soft keyboards never cover measurement or expense save buttons.
4. Set app icon & splash screen assets (using `public/pwa-512x512.png` and `public/pwa-maskable-512x512.png`).
5. Generate signed APK (shop floor sideloading) or AAB (Google Play Console).

### iOS Checklist (`ios/`)
1. Open in Xcode: `npx cap open ios`.
2. In `Info.plist`, add clear usage descriptions:
   - `NSCameraUsageDescription`: "Capture fabric intake photos and shop expense receipts."
   - `NSPhotoLibraryUsageDescription`: "Select collar reference photos and receipt images."
3. Enable **Signing & Capabilities** with your Apple Developer Team.
4. Archive & distribute via **TestFlight** for shop staff iPhones.

## 3. Firebase Console Checks Before Rollout
- **Authentication → Sign-in method**: Ensure **Google** (and **Email/Password** if desired) are enabled. Add your production domain & Capacitor WebView origins (`localhost`, `capacitor://localhost`) under **Authorized domains** if using redirect auth (note: native Firebase Google Sign-In plugin is recommended inside Capacitor WebViews if popup auth is blocked by OS policies).
- **Storage**: Initialize Firebase Storage and deploy `storage.rules` (`firebase deploy --only storage`).
- **Firestore**: Verify `firestore.rules` are deployed (`firebase deploy --only firestore:rules`) and review before onboarding staff accounts.

## 4. Shop-Floor Field QA
- [ ] Bottom navigation (`Dashboard`, `Customers`, `Orders`, `Expenses`, `More`) responds smoothly to thumb taps (`≥ 44px`).
- [ ] FAB expands to **New Order** and **Add Expense** without overlapping bottom nav.
- [ ] Top **Search** finds slips by Order ID, customer name, or WhatsApp digits.
- [ ] **Offline Test**: Turn on Airplane Mode → update an order stage → verify the offline/pending banner appears → reconnect and confirm it syncs automatically.
- [ ] **Camera Compression Test**: Take a photo of fabric/bill → confirm compression message appears (`MB → KB`) and thumbnail uploads.
- [ ] **WhatsApp Deep Link Test**: Tap WhatsApp on an order card / slip modal → confirm `https://wa.me/92...` opens with pre-filled status, pickup reminder, or balance due.
- [ ] **Cutting Slip Print/PDF**: Toggle **Hide prices on Master / Karigar cutting slip** → verify clean price-free print/PDF output.
- [ ] **Keyboard Check**: Open Measurements & Expense forms on a 375px phone → confirm zero iOS auto-zoom (`16px` inputs) and scrollable Save buttons.
