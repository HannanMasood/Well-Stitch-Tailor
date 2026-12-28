# Well Stitch Tailor — Logo, App Icon & Splash Screen Package

All launcher icons, brand marks, and splash assets are derived directly from the uploaded original logo (`/public/assets/aistudio/image_2251380c.png`) without stretching, altering colors, or modifying typography. The original upload remains untouched.

Warm Ivory background tone used across web, Android, and iOS launch screens: **`#FAF8F4`** (RGB `250, 248, 244`).

---

## 1. Asset Inventory & Paths

| File Path | Size | Alpha | Purpose |
| :--- | :---: | :---: | :--- |
| `/public/assets/aistudio/image_2251380c.png` | 576×315 | Opaque | Original uploaded logo (kept untouched) |
| `/public/brand/well-stitch-logo.png` | 512×512 | Transparent | In-app header, sidebar, More drawer, unauthorized screen |
| `/public/brand/well-stitch-logo-1024.png` | 1024×1024 | Transparent | In-app splash screen, Auth screen, printable receipts & cutting slips |
| `/public/brand/splash-logo-1024.png` | 1024×1024 | Opaque (`#FAF8F4`) | Native launch screen centered mark |
| `/public/brand/android-adaptive-foreground.png` | 1024×1024 | Transparent | Android adaptive icon foreground (centered inside 64% safe zone) |
| `/public/brand/android-adaptive-background.png` | 1024×1024 | Opaque (`#FAF8F4`) | Android adaptive icon solid background layer |
| `/public/brand/ios-appicon-1024.png` | 1024×1024 | Opaque (`#FAF8F4`) | iOS App Store & Xcode `AppIcon` master (no alpha channel) |
| `/public/pwa-192x192.png` | 192×192 | Opaque (`#FAF8F4`) | Web App Manifest (`purpose: "any"`) |
| `/public/pwa-512x512.png` | 512×512 | Opaque (`#FAF8F4`) | Web App Manifest (`purpose: "any"`) |
| `/public/pwa-maskable-512x512.png` | 512×512 | Opaque (`#FAF8F4`) | Web App Manifest (`purpose: "maskable"`, 70% safe zone) |
| `/public/apple-touch-icon.png` | 180×180 | Opaque (`#FAF8F4`) | iOS Safari Add-to-Home-Screen icon |
| `/public/favicon-64x64.png` | 64×64 | Transparent | Browser tab favicon |

---

## 2. One-Command Native Asset Generation (Capacitor)

When wrapping this project with Capacitor for Android & iOS:

```bash
npm install @capacitor/splash-screen
npm install -D @capacitor/assets

mkdir -p assets
cp public/brand/ios-appicon-1024.png assets/icon-only.png
cp public/brand/android-adaptive-foreground.png assets/icon-foreground.png
cp public/brand/android-adaptive-background.png assets/icon-background.png
cp public/brand/splash-logo-1024.png assets/splash.png
cp public/brand/splash-logo-1024.png assets/splash-dark.png

npx capacitor-assets generate --iconBackgroundColor '#FAF8F4' --splashBackgroundColor '#FAF8F4'
```

---

## 3. `capacitor.config.ts` Snippet

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pk.wellstitch.tailor',
  appName: 'Well Stitch Tailor',
  webDir: 'dist',
  backgroundColor: '#FAF8F4',
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      launchFadeOutDuration: 300,
      backgroundColor: '#FAF8F4',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      backgroundColor: '#FAF8F4',
      style: 'DARK',
    },
  },
};

export default config;
```

---

## 4. Native Android Configuration Snippets

### `android/app/src/main/res/values/colors.xml`
```xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#FAF8F4</color>
    <color name="splash_background">#FAF8F4</color>
</resources>
```

### `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` (and `ic_launcher_round.xml`)
```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
```

### `android/app/src/main/res/values/styles.xml` (Android 12+ SplashScreen API)
```xml
<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
    <item name="windowSplashScreenBackground">@color/splash_background</item>
    <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
    <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
</style>
```

---

## 5. Native iOS Configuration Snippets

### `ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json`
```json
{
  "images": [
    {
      "filename": "AppIcon-512@2x.png",
      "idiom": "universal",
      "platform": "ios",
      "size": "1024x1024"
    }
  ],
  "info": {
    "author": "xcode",
    "version": 1
  }
}
```
Copy `/public/brand/ios-appicon-1024.png` to `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` (opaque 1024×1024 PNG — no alpha channel).

### `ios/App/App/Base.lproj/LaunchScreen.storyboard`
Set the root view background color to `#FAF8F4`:
```xml
<color key="backgroundColor" red="0.98039215686274506" green="0.97254901960784312" blue="0.95686274509803926" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>
```
Center an `UIImageView` referencing `Splash` (`scaleAspectFit`, fixed centered constraints) using `/public/brand/well-stitch-logo-1024.png`.

---

## 6. In-App Integration Summary

- **Brand Logo Component**: `src/components/BrandLogo.tsx` (enforces `object-contain`, zero cropping/stretching, optional warm ivory disc backing on dark charcoal sidebar, graceful monogram fallback).
- **Animated Splash Screen**: `src/components/SplashScreen.tsx` + keyframes in `src/index.css` (safe-area centered, subtle fade/scale entrance, transitions smoothly once Firebase Auth & `settings/shop` resolve, with a `3200ms` safety timeout so slow networks never hang).
- **Boot Integration**: `src/App.tsx` renders `<SplashScreen />` seamlessly over initial auth and workspace boot.
- **Headers & Navigation**: `src/components/AppShell.tsx` (desktop sidebar, mobile top bar, mobile More sheet) and `src/components/AuthScreen.tsx` (Sign-In & Unauthorized screens).
- **Printable Receipts & Cutting Slips**: `src/components/PrintableSlipModal.tsx` (Customer Receipt + Master Cutting Slip) and `src/components/DeliveryPaymentModal.tsx` (Multi-order Delivery Payment Receipt).
- **Web / PWA Metadata**: `index.html` and `vite.config.ts` (`theme_color` and `background_color` set to `#FAF8F4`, PNG favicons and `apple-touch-icon.png` wired, logo preloaded and precached for offline use).
