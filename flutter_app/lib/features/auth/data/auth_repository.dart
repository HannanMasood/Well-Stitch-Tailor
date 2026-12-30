import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/formatters.dart';
import '../domain/staff_models.dart';

class AuthRepository {
  AuthRepository({
    required FirebaseAuth auth,
    required FirebaseFirestore firestore,
  })  : _auth = auth,
        _firestore = firestore;

  final FirebaseAuth _auth;
  final FirebaseFirestore _firestore;
  final GoogleSignIn _googleSignIn = GoogleSignIn();

  Stream<User?> authStateChanges() => _auth.userChanges();

  User? get currentUser => _auth.currentUser;

  Future<UserCredential> signInWithGoogle() async {
    final googleUser = await _googleSignIn.signIn();
    if (googleUser == null) {
      throw FirebaseAuthException(
        code: 'cancelled',
        message: 'Google sign-in was cancelled.',
      );
    }
    final googleAuth = await googleUser.authentication;
    final credential = GoogleAuthProvider.credential(
      accessToken: googleAuth.accessToken,
      idToken: googleAuth.idToken,
    );
    return _auth.signInWithCredential(credential);
  }

  Future<UserCredential> signInWithEmail({
    required String email,
    required String password,
  }) {
    return _auth.signInWithEmailAndPassword(
      email: normalizeEmail(email),
      password: password,
    );
  }

  Future<UserCredential> registerWithEmail({
    required String email,
    required String password,
    required String displayName,
  }) async {
    final cred = await _auth.createUserWithEmailAndPassword(
      email: normalizeEmail(email),
      password: password,
    );
    final user = cred.user;
    if (user != null) {
      if (displayName.trim().isNotEmpty) {
        await user.updateDisplayName(clampStr(displayName, 80));
      }
      if (!user.emailVerified) {
        await user.sendEmailVerification();
      }
    }
    return cred;
  }

  Future<void> sendPasswordReset(String email) {
    return _auth.sendPasswordResetEmail(email: normalizeEmail(email));
  }

  Future<void> sendVerificationEmail() async {
    final user = _auth.currentUser;
    if (user != null && !user.emailVerified) {
      await user.sendEmailVerification();
    }
  }

  Future<void> reloadUser() async {
    final user = _auth.currentUser;
    if (user != null) {
      await user.reload();
    }
  }

  Future<void> signOut() async {
    try {
      await _googleSignIn.signOut();
    } catch (_) {
      // Ignore if signed in via email/password only.
    }
    await _auth.signOut();
  }

  /// Resolves the signed-in user's role WITHOUT requiring manual UID entry:
  /// 1. Bootstrapped owner email automatically gets `owner` role.
  /// 2. Requires `emailVerified == true` (enforced by `firestore.rules`).
  /// 3. Checks existing `staff/{uid}`.
  /// 4. On first verified sign-in, atomically claims `staff_invites/{email}`
  ///    and writes `staff/{uid}` with `uid` linked automatically.
  Future<StaffResolutionResult> resolveAndLinkStaff(User user) async {
    final emailKey = normalizeEmail(user.email ?? '');
    if (emailKey.isEmpty) {
      return const StaffResolutionResult(status: StaffAuthStatus.unauthorized);
    }

    if (!user.emailVerified) {
      return const StaffResolutionResult(status: StaffAuthStatus.needsVerification);
    }

    if (emailKey == AppConstants.bootstrappedOwnerEmail) {
      return StaffResolutionResult(
        status: StaffAuthStatus.authorized,
        role: UserRole.owner,
        displayName: user.displayName?.trim().isNotEmpty == true
            ? user.displayName!.trim()
            : 'Shop Owner',
      );
    }

    final staffRef = _firestore.collection(AppConstants.colStaff).doc(user.uid);
    final inviteRef = _firestore.collection(AppConstants.colStaffInvites).doc(emailKey);

    try {
      return await _firestore.runTransaction<StaffResolutionResult>((tx) async {
        // ALL reads first
        final staffSnap = await tx.get(staffRef);
        if (staffSnap.exists) {
          final member = StaffMember.fromFirestore(staffSnap);
          if (!member.active || member.status == StaffStatus.disabled) {
            return const StaffResolutionResult(status: StaffAuthStatus.disabled);
          }
          return StaffResolutionResult(
            status: StaffAuthStatus.authorized,
            role: member.role,
            displayName: member.displayName.isNotEmpty
                ? member.displayName
                : (user.displayName ?? emailKey.split('@').first),
          );
        }

        final inviteSnap = await tx.get(inviteRef);
        if (!inviteSnap.exists) {
          return const StaffResolutionResult(status: StaffAuthStatus.unauthorized);
        }

        final invite = StaffInvite.fromFirestore(inviteSnap);
        if (invite.status == StaffStatus.disabled || !invite.active) {
          return const StaffResolutionResult(status: StaffAuthStatus.disabled);
        }
        if (invite.uid.isNotEmpty && invite.uid != user.uid) {
          return const StaffResolutionResult(status: StaffAuthStatus.unauthorized);
        }

        final displayName = clampStr(
          invite.displayName.isNotEmpty
              ? invite.displayName
              : (user.displayName ?? emailKey.split('@').first),
          80,
        );

        tx.set(staffRef, {
          'email': emailKey,
          'displayName': displayName,
          'role': invite.role.key,
          'active': true,
          'status': 'active',
          'inviteEmail': emailKey,
          'createdBy': invite.createdBy.isNotEmpty ? invite.createdBy : user.uid,
          'createdAt': FieldValue.serverTimestamp(),
          'updatedAt': FieldValue.serverTimestamp(),
        });

        tx.update(inviteRef, {
          'uid': user.uid,
          'status': 'active',
          'linkedAt': FieldValue.serverTimestamp(),
          'updatedAt': FieldValue.serverTimestamp(),
        });

        return StaffResolutionResult(
          status: StaffAuthStatus.authorized,
          role: invite.role,
          displayName: displayName,
          justLinked: true,
        );
      });
    } catch (_) {
      // Fallback read for existing staff/{uid} when invite doc cannot be read.
      try {
        final fallbackSnap = await staffRef.get();
        if (fallbackSnap.exists) {
          final member = StaffMember.fromFirestore(fallbackSnap);
          if (!member.active || member.status == StaffStatus.disabled) {
            return const StaffResolutionResult(status: StaffAuthStatus.disabled);
          }
          return StaffResolutionResult(
            status: StaffAuthStatus.authorized,
            role: member.role,
            displayName: member.displayName,
          );
        }
      } catch (_) {
        // Fail closed.
      }
      return const StaffResolutionResult(status: StaffAuthStatus.unauthorized);
    }
  }
}
