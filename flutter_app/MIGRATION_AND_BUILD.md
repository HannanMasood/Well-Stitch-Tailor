# Well Stitch Tailor — Flutter & Dart 3 Migration Guide & Build Checklist

This directory (`/flutter_app/`) contains the complete **Flutter & Dart 3 (Material 3)** rewrite of **Well Stitch Tailor**, connected to the **same existing Firebase project & named Cloud Firestore database** as the React/Vite web app. The live web app in `/src/` remains intact and untouched.

---

## 1. Project Folder Tree

```text
flutter_app/
├── pubspec.yaml                                  # Riverpod, go_router, Firebase, PDF, compression, icons & splash config
├── analysis_options.yaml                         # Strict Dart 3 analyzer & lints
├── MIGRATION_AND_BUILD.md                        # This guide & signed APK/AAB checklist
├── assets/
│   └── brand/                                    # Official Well Stitch Tailor logo & adaptive icon PNGs
│       ├── well-stitch-logo.png
│       ├── well-stitch-logo-1024.png
│       ├── splash-logo-1024.png
│       ├── android-adaptive-foreground.png
│       ├── android-adaptive-background.png
│       └── ios-appicon-1024.png
├── firebase/
│   ├── firestore.rules                           # Mirror of verified root /firestore.rules
│   └── storage.rules                             # Hardened rules (split create/update & delete, filename regex)
└── lib/
    ├── main.dart                                 # Firebase init + named databaseId + offline persistence + ProviderScope
    ├── core/
    │   ├── constants/app_constants.dart          # Collection names, DB ID, Storage paths, PKR caps
    │   ├── theme/atelier_theme.dart              # Material 3 luxury palette (#FAF8F4, #1C1B19, #9A7B3E)
    │   ├── router/app_router.dart                # go_router with splash/auth/role redirects & shell tabs
    │   ├── services/firebase_service.dart        # Named Firestore instance, Auth, Storage + image compression
    │   ├── utils/
    │   │   ├── formatters.dart                   # PKR formatting, unit conversion (in↔cm), idempotency keys
    │   │   └── whatsapp_helper.dart              # WhatsApp templates, wa.me launcher, CSV export
    │   └── widgets/
    │       ├── app_shell.dart                    # Responsive bottom bar / desktop rail + quick FAB sheet
    │       └── atelier_widgets.dart              # BrandLogo, OfflineSyncBanner, KpiTile, ImageCaptureField, dialogs
    └── features/
        ├── auth/
        │   ├── domain/staff_models.dart          # StaffMember (staff/{uid}), StaffInvite (staff_invites/{email})
        │   ├── data/auth_repository.dart         # Google/Email auth + atomic invite auto-linking (no UID input!)
        │   └── presentation/
        │       ├── auth_providers.dart           # Riverpod session & role state with timeout fallback
        │       ├── splash_screen.dart            # Animated logo splash with 3.8s timeout safety
        │       ├── auth_screen.dart              # Keyboard-safe sign-in/register screen
        │       └── unauthorized_screen.dart      # Email verification, paused, and awaiting-invite screen
        ├── atelier/
        │   ├── domain/
        │   │   ├── customer_models.dart          # Customer & FabricIntake
        │   │   ├── measurement_models.dart       # Versioned Kameez/Shalwar/StitchingNotes (in↔cm)
        │   │   ├── order_models.dart             # Order, OrderStatus, OrderCategory, PaymentStatus/Method
        │   │   └── shop_settings_model.dart      # ShopSettings (settings/shop)
        │   ├── data/atelier_repository.dart      # CRUD for customers, intakes, measurements, settings, invites
        │   └── presentation/
        │       ├── atelier_providers.dart        # Bounded offline-aware Firestore StreamProviders
        │       ├── dashboard_screen.dart         # Search, live Purse hero card, KPI grid, fl_chart, due soon
        │       ├── customers_screen.dart         # Split master/detail + fabric intake photo logging
        │       ├── measurements_screen.dart      # Versioned cards + in/cm auto-conversion editor
        │       ├── orders_screen.dart            # Stage filter chips, 1-tap progression, PDF slips, WhatsApp
        │       ├── sales_ledger_screen.dart      # Filters, totals strip & CSV share export
        │       └── settings_screen.dart          # Shop rates, email-only staff invites, legacy sync
        ├── purse/
        │   ├── domain/expense_purse_models.dart  # Expense, PurseState, PurseTransaction, DeliveryReceiptSummary
        │   ├── data/purse_repository.dart        # Atomic runTransaction ledger + idempotency + reversals
        │   └── presentation/
        │       ├── delivery_payment_screen.dart  # Customer lookup, multi-order settlement, PDF/WhatsApp receipt
        │       └── purse_expenses_screen.dart    # Live Purse card, Owner adjustments, ledger, expenses + PieChart
        └── slips/
            └── pdf_slip_service.dart             # Branded A5 PDF Receipts, Cutting Slips & Delivery Receipts
```

---

## 2. Critical Existing-Data Migration Notes

1. **Named Firestore Database ID (DO NOT SKIP)**:
   - Existing shop data does **not** live in `(default)`.
   - It lives in:
     - **Project ID**: `tribal-wind-2tpdm`
     - **Database ID**: `ai-studio-a3cb5c0b-a7e3-4d71-acc0-5fd587f40a52`
     - **Storage Bucket**: `tribal-wind-2tpdm.firebasestorage.app`
   - Both `lib/main.dart` and `lib/core/services/firebase_service.dart` explicitly pass `databaseId: AppConstants.firestoreDatabaseId` to `FirebaseFirestore.instanceFor(...)`.

2. **Collection Name Compatibility (`staff/{uid}` vs `users/{uid}`)**:
   - Your deployed `firestore.rules` and web app store active UID-linked staff records in **`staff/{uid}`** (not `users/{uid}`), and email-keyed pending invites in **`staff_invites/{email}`**.
   - To preserve 100% of existing data and security rules without downtime, the Flutter app continues to use **`staff/{uid}`** and **`staff_invites/{email}`**.
   - All existing collections (`customers`, `customers/{id}/fabricIntakes`, `measurements`, `orders`, `expenses`, `purse/main`, `purse_transactions`, `settings/shop`) map 1:1 with exact field names, regex validation, and server timestamps.

3. **Email Verification Requirement**:
   - Both `firestore.rules` and hardened `storage.rules` require `request.auth.token.email_verified == true`.
   - Google Sign-In auto-verifies emails. For Email/Password users, `AuthRepository.registerWithEmail` automatically sends a verification email and `UnauthorizedScreen` lets staff tap **"I Have Verified — Check Access"**.

4. **Idempotency & Atomic Purse Transactions**:
   - `PurseRepository` uses identical idempotency key prefixes as the web client:
     - `ord_adv_{orderId}`, `pay_{orderId}_{key}`, `ord_adj_{orderId}_{key}`, `ord_del_{orderId}`, `del_{key}`, `exp_out_{expenseId}`, `exp_rev_{expenseId}`, `man_{type}_{key}`.
   - Running web and Flutter clients simultaneously against the same Firestore DB will **never** double-credit or double-debit `purse/main`.

5. **Security Rules**:
   - Root `/storage.rules` was hardened (split `create, update` from `delete` so deletions never fail on `request.resource == null`, enforced `email_verified == true` on reads, and added safe `fileName` regex validation) and mirrored to `flutter_app/firebase/storage.rules`.
   - Root `/firestore.rules` is mirrored unchanged at `flutter_app/firebase/firestore.rules`.

---

## 3. Setup, Icon/Splash Generation & Build Checklist

*(Note: The AI Studio container does not include the Flutter SDK, so run the steps below on your local machine with Flutter 3.22+ / Dart 3.4+.)*

### Step A — Generate Firebase Platform Config
```bash
cd flutter_app
flutter create --org com.wellstitch --project-name well_stitch_tailor .
dart pub global activate flutterfire_cli
flutterfire configure --project=tribal-wind-2tpdm
```
Then in `lib/main.dart`, uncomment:
- `import 'firebase_options.dart';`
- `options: DefaultFirebaseOptions.currentPlatform,`

### Step B — Configure Google Sign-In SHA Keys (Android)
1. Generate or inspect your debug & release keystore SHA-1 / SHA-256:
   ```bash
   keytool -list -v -keystore android/app/upload-keystore.jks -alias upload
   ```
2. Add both SHA-1 and SHA-256 to **Firebase Console → Project Settings → Your Android App**.
3. Re-run `flutterfire configure` or download the updated `google-services.json`.

### Step C — Install Packages, Icons & Native Splash
```bash
flutter pub get
dart run flutter_launcher_icons
dart run flutter_native_splash:create
```

### Step D — Deploy Updated Storage Rules (Optional)
From the repo root (requires Firebase CLI):
```bash
firebase deploy --only storage
```

### Step E — Static Analysis & Device Smoke Test
```bash
flutter analyze
flutter run --release
```
Verify:
- [ ] Splash screen centers the brass logo with fade/scale and exits within 3.8s offline.
- [ ] Owner (`www.abaan207@gmail.com`) sees full access including Purse Adjustments & Staff Invites.
- [ ] Inviting a staff member by **email only** (no UID) creates `staff_invites/{email}` and auto-links `staff/{uid}` on their first verified sign-in.
- [ ] Creating an order with advance, recording a delivery payment, and adding an expense each update `purse/main` atomically (toggle Airplane mode and confirm entries queue and sync back).
- [ ] Deleting an expense refunds `purse/main`; deleting an order reverses its advance/payment with negative-balance confirmation if balance would go below PKR 0.
- [ ] Camera/gallery uploads compress under 5 MB into `well-stitch/{fabrics,references,bills}/`.
- [ ] A5 PDF Customer Receipt, Master Cutting Slip (prices hidden), and Delivery Receipt embed the logo and share cleanly.
- [ ] Measurement editor converts `in ↔ cm` accurately and scrolls smoothly when the soft keyboard opens.

### Step F — Build Signed Android APK / App Bundle (AAB)
1. Create `android/key.properties` (never commit to git):
   ```properties
   storePassword=<YOUR_STORE_PASSWORD>
   keyPassword=<YOUR_KEY_PASSWORD>
   keyAlias=upload
   storeFile=upload-keystore.jks
   ```
2. Wire `signingConfigs.release` in `android/app/build.gradle` (reading `key.properties`) and confirm `minSdkVersion 21` and `INTERNET` / `CAMERA` permissions.
3. Build release artifacts:
   ```bash
   # Sideloadable signed APK
   flutter build apk --release --split-per-abi

   # Google Play Store signed App Bundle (AAB)
   flutter build appbundle --release
   ```
4. Upload `build/app/outputs/bundle/release/app-release.aab` to Google Play Console Internal Testing first.
