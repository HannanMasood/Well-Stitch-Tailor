import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/atelier_theme.dart';
import '../presentation/auth_providers.dart';

/// Branded Splash Screen with gentle fade + scale logo entrance, safe-area
/// centering, and a short network timeout fallback so it never hangs.
class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _fade;
  late final Animation<double> _scale;
  Timer? _minDisplayTimer;
  Timer? _hardTimeoutTimer;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 850),
    );
    _fade = CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic);
    _scale = Tween<double>(begin: 0.90, end: 1.0).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeOutBack),
    );
    _controller.forward();

    // Smooth minimum entrance duration.
    _minDisplayTimer = Timer(const Duration(milliseconds: 1100), _tryProceed);
    // Hard safety timeout so slow/offline mobile networks never stall splash.
    _hardTimeoutTimer = Timer(const Duration(milliseconds: 3800), _forceProceed);
  }

  void _tryProceed() {
    if (!mounted) return;
    final session = ref.read(sessionStateProvider);
    if (!session.isLoading) {
      ref.read(splashCompleteProvider.notifier).state = true;
    }
  }

  void _forceProceed() {
    if (!mounted) return;
    ref.read(splashCompleteProvider.notifier).state = true;
  }

  @override
  void dispose() {
    _minDisplayTimer?.cancel();
    _hardTimeoutTimer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // React immediately once session resolves after the short entrance.
    ref.listen(sessionStateProvider, (_, next) {
      if (!next.isLoading && !(_minDisplayTimer?.isActive ?? false)) {
        _forceProceed();
      }
    });

    return Scaffold(
      backgroundColor: AtelierColors.ivory,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: FadeTransition(
              opacity: _fade,
              child: ScaleTransition(
                scale: _scale,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Image.asset(
                      AppConstants.splashLogoAsset,
                      width: 196,
                      height: 196,
                      fit: BoxFit.contain,
                      filterQuality: FilterQuality.high,
                    ),
                    const SizedBox(height: 18),
                    Text(
                      AppConstants.brandName,
                      style: Theme.of(context).textTheme.displayMedium,
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      AppConstants.brandTagline.toUpperCase(),
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                            color: AtelierColors.brassDark,
                            letterSpacing: 1.6,
                          ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 28),
                    const SizedBox(
                      width: 24,
                      height: 24,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AtelierColors.brass,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
