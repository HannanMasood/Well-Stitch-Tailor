import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/services/firebase_service.dart';
import '../data/auth_repository.dart';
import '../domain/staff_models.dart';

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(
    auth: ref.watch(firebaseAuthProvider),
    firestore: ref.watch(firestoreProvider),
  );
});

final firebaseUserStreamProvider = StreamProvider<User?>((ref) {
  return ref.watch(authRepositoryProvider).authStateChanges();
});

/// Resolved authorization state combining Firebase Auth + email-invite linking.
class SessionState {
  const SessionState({
    this.loading = true,
    this.user,
    this.status = StaffAuthStatus.unauthorized,
    this.role,
    this.displayName,
    this.justLinked = false,
  });

  final bool loading;
  final User? user;
  final StaffAuthStatus status;
  final UserRole? role;
  final String? displayName;
  final bool justLinked;

  bool get isAuthorized => user != null && status == StaffAuthStatus.authorized && role != null;
  bool get isOwnerOrAdmin => role?.isOwnerOrAdmin == true;
}

final sessionStateProvider = AsyncNotifierProvider<SessionNotifier, SessionState>(
  SessionNotifier.new,
);

class SessionNotifier extends AsyncNotifier<SessionState> {
  @override
  Future<SessionState> build() async {
    final userAsync = ref.watch(firebaseUserStreamProvider);
    final user = userAsync.valueOrNull;

    if (userAsync.isLoading) {
      return const SessionState(loading: true);
    }
    if (user == null) {
      return const SessionState(loading: false, status: StaffAuthStatus.unauthorized);
    }

    final repo = ref.read(authRepositoryProvider);
    final resolution = await repo.resolveAndLinkStaff(user).timeout(
          const Duration(seconds: 8),
          onTimeout: () => const StaffResolutionResult(status: StaffAuthStatus.unauthorized),
        );

    return SessionState(
      loading: false,
      user: user,
      status: resolution.status,
      role: resolution.role,
      displayName: resolution.displayName ?? user.displayName ?? user.email?.split('@').first,
      justLinked: resolution.justLinked,
    );
  }

  Future<void> refreshAccess() async {
    await ref.read(authRepositoryProvider).reloadUser();
    ref.invalidate(firebaseUserStreamProvider);
    ref.invalidateSelf();
  }
}
