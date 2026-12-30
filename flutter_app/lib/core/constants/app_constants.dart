/// Central configuration constants matching the live Firebase backend & rules.
class AppConstants {
  const AppConstants._();

  // Brand identity
  static const String brandName = 'Well Stitch Tailor';
  static const String brandTagline = "Bespoke Men's Shalwar Kameez · Karachi";
  static const String currency = 'PKR';

  // Existing Firebase project & named Firestore database ID
  // CRITICAL: Do not connect to "(default)" — existing data lives in this named database.
  static const String firebaseProjectId = 'tribal-wind-2tpdm';
  static const String firestoreDatabaseId = 'ai-studio-a3cb5c0b-a7e3-4d71-acc0-5fd587f40a52';
  static const String storageBucket = 'tribal-wind-2tpdm.firebasestorage.app';

  // Bootstrapped owner email (mirrors firestore.rules isBootstrappedOwner())
  static const String bootstrappedOwnerEmail = 'www.abaan207@gmail.com';

  // Firestore collection names (exact match with firestore.rules)
  // NOTE: Existing live RBAC collection is `staff/{uid}` (not `users/{uid}`).
  static const String colStaff = 'staff';
  static const String colStaffInvites = 'staff_invites';
  static const String colCustomers = 'customers';
  static const String subcolFabricIntakes = 'fabricIntakes';
  static const String colMeasurements = 'measurements';
  static const String colOrders = 'orders';
  static const String colExpenses = 'expenses';
  static const String colPurse = 'purse';
  static const String docPurseMain = 'main';
  static const String colPurseTransactions = 'purse_transactions';
  static const String colSettings = 'settings';
  static const String docSettingsShop = 'shop';

  // Storage folders (exact match with storage.rules)
  static const String storageRoot = 'well-stitch';
  static const String folderFabrics = 'fabrics';
  static const String folderReferences = 'references';
  static const String folderBills = 'bills';
  static const int maxImageUploadBytes = 5 * 1024 * 1024;

  // Numeric validation caps (matching firestore.rules)
  static const double maxOrderChargePkr = 5000000;
  static const double maxExpensePkr = 10000000;
  static const double maxPurseBalancePkr = 500000000;
  static const double minPurseBalancePkr = -50000000;
  static const double maxFabricMeters = 200;
  static const double minFabricMeters = 0.25;
  static const int maxSuitCount = 100;

  // Brand asset paths
  static const String logoAsset = 'assets/brand/well-stitch-logo.png';
  static const String logoHighResAsset = 'assets/brand/well-stitch-logo-1024.png';
  static const String splashLogoAsset = 'assets/brand/splash-logo-1024.png';

  // Responsive breakpoints
  static const double desktopBreakpoint = 840;
  static const double wideContentBreakpoint = 1120;
}
