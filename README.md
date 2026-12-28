# Well Stitch Tailor — Atelier Management Suite

A bespoke men's Shalwar Kameez tailoring operations web app for **Karachi, Pakistan** (default currency: **PKR**), built with **React + Vite + Tailwind CSS v4**, **Recharts**, and **Firebase** (Authentication, Cloud Firestore with offline persistence, and Firebase Storage).

## Features
- **Executive Dashboard**: Today's & monthly KPIs (Total Sales, Shop Expenses, Net Profit, Advance Collected vs. Pending Balance, Active Orders, Due Soon), Recharts analytics (Sales vs. Expenses trend, Order status breakdown, Top tailoring categories), and quick slip/phone search.
- **Customers & Fabric Intake**: Full CRUD customer directory (WhatsApp/Phone, CNIC, VIP tag, total orders, lifetime spend, pending balance) with nested `fabricIntakes` subcollection logging cloth type, meterage/yardage, color, defect notes, photo upload, and return/storage status.
- **Versioned Measurement Profiles**: Save multiple Shalwar Kameez profiles per customer (`Regular Daily`, `Eid / Formal`, `Wedding`) with live **inches / cm conversion**, full Kameez & Shalwar fields, stitching notes, and duplicate-as-new-version workflow.
- **Orders & Printable Slips**: Full lifecycle (`Fabric Received → Cutting → Stitching → Finishing / Ironing → Ready for Pickup → Delivered / Returned`), payment ledger (`Cash`, `JazzCash`, `Easypaisa`, `Bank Transfer`), PDF-ready **Customer Receipt Slip** and **Master Cutting Slip** (with price-hide toggle), and one-click **WhatsApp summary copy**.
- **Sales Ledger & Reports**: Filterable sales ledger with totals strip and one-click **CSV export**.
- **Shop Expenses Tracker**: Expense categories (`Rent`, `Electricity / Utility`, `Master / Karigar Wages`, `Threads / Buttons / Canvas`, `Packaging`, `Tea / Misc`), bill photo upload, monthly budget progress bar, category chart, and automatic **Net Profit** (`Sales Collected − Expenses`).
- **Settings & Role-Based Staff Access**: Shop branding & default PKR rates, Owner vs. Master/Staff authorization via Firestore `staff/{uid}` records, and explicit starter sample data seeding.

## Firebase Setup & Deployment
This workspace is already provisioned against Firebase project `tribal-wind-2tpdm` via `firebase-applet-config.json`.

### Optional Console Steps
1. **Email/Password Sign-In**: Google Sign-In works immediately. To also enable Email/Password login, open **Firebase Console → Authentication → Sign-in method** and enable **Email/Password**.
2. **Firebase Storage**: To upload fabric photos, collar references, and expense bills directly from the app, open **Firebase Console → Storage**, initialize the bucket, and deploy `storage.rules` (`firebase deploy --only storage`).
3. **Add Cutting Masters / Staff**: Ask staff members to sign in once — their pending screen displays their Firebase User ID (`uid`). As the Shop Owner, add their UID, email, name, and role in **Settings → Staff Access**.
4. **Custom Local Config (optional)**: If hosting outside AI Studio, copy your project keys into `.env.local` or update `firebase-applet-config.json`.

### Commands
- Install: `npm install`
- Development: `npm run dev`
- Type check: `npm run lint`
- Production build: `npm run build`
- Deploy Firestore rules: `firebase deploy --only firestore:rules`

## Project Structure
```
/firebase-blueprint.json   # Data model blueprint (entities & Firestore paths)
/firestore.rules           # Hardened Cloud Firestore RBAC security rules
/storage.rules             # Firebase Storage image upload rules
/security_spec.md          # Data invariants & adversarial payload specs
/src/types/index.ts        # Shared TypeScript interfaces & domain constants
/src/lib/firebase.ts       # Firebase Auth, Firestore (offline cache), Storage
/src/lib/store.ts          # Atomic Firestore CRUD & transaction helpers
/src/lib/format.ts         # PKR currency, unit conversion, WhatsApp & CSV utils
/src/lib/validation.ts     # Blueprint-synced client validation rules
/src/lib/seedData.ts       # User-triggered Karachi atelier starter records
/src/context/AuthContext.tsx
/src/context/ToastContext.tsx
/src/components/
  AppShell.tsx
  AuthScreen.tsx
  ConfirmDialog.tsx
  CustomersView.tsx
  DashboardView.tsx
  ErrorBoundary.tsx
  ExpensesView.tsx
  ImageField.tsx
  MeasurementsView.tsx
  OrdersView.tsx
  PrintableSlipModal.tsx
  SalesLedgerView.tsx
  SettingsView.tsx
```

> **Security Note**: Always review and test `firestore.rules` and `storage.rules` before sharing your production app broadly.
