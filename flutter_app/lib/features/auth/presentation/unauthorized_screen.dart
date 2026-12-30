import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/atelier_theme.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../domain/staff_models.dart';
import 'auth_providers.dart';

class UnauthorizedScreen extends ConsumerStatefulWidget {
  const UnauthorizedScreen({super.key});

  @override
  ConsumerState<UnauthorizedScreen> createState() => _UnauthorizedScreenState();
}

class _UnauthorizedScreenState extends ConsumerState<UnauthorizedScreen> {
  bool _busy = false;
  String? _notice;

  Future<void> _resendVerification() async {
    setState(() {
      _busy = true;
      _notice = null;
    });
    try {
      await ref.read(authRepositoryProvider).sendVerificationEmail();
      if (mounted) {
        setState(() => _notice = 'Verification email sent. Please check your inbox.');
      }
    } catch (e) {
      if (mounted) setState(() => _notice = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _refresh() async {
    setState(() {
      _busy = true;
      _notice = null;
    });
    try {
      await ref.read(sessionStateProvider.notifier).refreshAccess();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionStateProvider).valueOrNull;
    final status = session?.status ?? StaffAuthStatus.unauthorized;
    final email = session?.user?.email ?? '';

    final (title, message, icon) = switch (status) {
      StaffAuthStatus.needsVerification => (
          'Verify Your Email',
          'Please verify $email using the link we sent to your inbox, then tap "I Have Verified". Security rules require verified emails for all shop records.',
          Icons.mark_email_unread_outlined,
        ),
      StaffAuthStatus.disabled => (
          'Account Paused',
          'Access for $email is currently paused by the Shop Owner. Contact the Owner to reactivate your staff access.',
          Icons.pause_circle_outline_rounded,
        ),
      _ => (
          'Awaiting Shop Invite',
          'The email $email is not yet on the Well Stitch Tailor staff invite list. Ask the Shop Owner to add your email in Settings → Staff Access — your account will link automatically.',
          Icons.lock_person_outlined,
        ),
    };

    return Scaffold(
      backgroundColor: AtelierColors.ivory,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: AtelierColors.cardSurface,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AtelierColors.parchment),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const BrandLogo(size: 64, showBackdrop: false),
                    const SizedBox(height: 16),
                    Icon(icon, size: 36, color: AtelierColors.brass),
                    const SizedBox(height: 12),
                    Text(
                      title,
                      style: Theme.of(context).textTheme.headlineMedium,
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      message,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                            color: AtelierColors.mutedInk,
                          ),
                      textAlign: TextAlign.center,
                    ),
                    if (_notice != null) ...[
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AtelierColors.brassTint,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(_notice!, style: const TextStyle(fontSize: 12.5)),
                      ),
                    ],
                    const SizedBox(height: 20),
                    if (status == StaffAuthStatus.needsVerification) ...[
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: _busy ? null : _refresh,
                          child: const Text('I Have Verified — Check Access'),
                        ),
                      ),
                      const SizedBox(height: 8),
                      SizedBox(
                        width: double.infinity,
                        child: OutlinedButton(
                          onPressed: _busy ? null : _resendVerification,
                          child: const Text('Resend Verification Email'),
                        ),
                      ),
                    ] else
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: _busy ? null : _refresh,
                          child: const Text('Refresh Access Status'),
                        ),
                      ),
                    const SizedBox(height: 8),
                    TextButton.icon(
                      onPressed: _busy
                          ? null
                          : () => ref.read(authRepositoryProvider).signOut(),
                      icon: const Icon(Icons.logout_rounded, size: 17),
                      label: const Text('Sign Out'),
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
