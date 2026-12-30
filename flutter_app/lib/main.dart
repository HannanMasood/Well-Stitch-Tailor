import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/constants/app_constants.dart';
import 'core/router/app_router.dart';
import 'core/theme/atelier_theme.dart';

// After running `flutterfire configure`, uncomment the import below and pass
// `options: DefaultFirebaseOptions.currentPlatform` to `Firebase.initializeApp`.
// import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Match system bars to the warm ivory tailoring canvas.
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      systemNavigationBarColor: AtelierColors.cardSurface,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );

  // Initialize Firebase with fallback safety if platform config is not yet generated.
  try {
    await Firebase.initializeApp(
      // options: DefaultFirebaseOptions.currentPlatform,
    );
    // Enable persistent offline caching on the EXACT existing named Firestore DB.
    final db = FirebaseFirestore.instanceFor(
      app: Firebase.app(),
      databaseId: AppConstants.firestoreDatabaseId,
    );
    db.settings = const Settings(
      persistenceEnabled: true,
      cacheSizeBytes: Settings.CACHE_SIZE_UNLIMITED,
    );
  } catch (err) {
    debugPrint('Firebase init notice: $err');
  }

  runApp(const ProviderScope(child: WellStitchApp()));
}

class WellStitchApp extends ConsumerWidget {
  const WellStitchApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(appRouterProvider);
    return MaterialApp.router(
      title: AppConstants.brandName,
      debugShowCheckedModeBanner: false,
      theme: AtelierTheme.light(),
      routerConfig: router,
      builder: (context, child) {
        // Clamp extreme system text scales gracefully so dense PKR tables stay legible.
        final mediaQuery = MediaQuery.of(context);
        final clampedScaler = mediaQuery.textScaler.clamp(
          minScaleFactor: 0.9,
          maxScaleFactor: 1.25,
        );
        return MediaQuery(
          data: mediaQuery.copyWith(textScaler: clampedScaler),
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}
