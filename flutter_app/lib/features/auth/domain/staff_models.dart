import 'package:cloud_firestore/cloud_firestore.dart';

import '../../../core/utils/formatters.dart';

enum UserRole {
  owner('owner', 'Owner'),
  admin('admin', 'Admin'),
  master('master', 'Cutting Master'),
  staff('staff', 'Staff');

  const UserRole(this.key, this.label);
  final String key;
  final String label;

  bool get isOwnerOrAdmin => this == UserRole.owner || this == UserRole.admin;

  static UserRole fromKey(Object? raw) {
    final v = safeStr(raw).toLowerCase();
    for (final role in UserRole.values) {
      if (role.key == v) return role;
    }
    return UserRole.staff;
  }
}

enum StaffStatus {
  invited('invited', 'Invited'),
  active('active', 'Active'),
  disabled('disabled', 'Paused');

  const StaffStatus(this.key, this.label);
  final String key;
  final String label;

  static StaffStatus fromKey(Object? raw, {bool fallbackActive = true}) {
    final v = safeStr(raw).toLowerCase();
    for (final status in StaffStatus.values) {
      if (status.key == v) return status;
    }
    return fallbackActive ? StaffStatus.active : StaffStatus.disabled;
  }
}

/// Active UID-linked staff record stored in `staff/{uid}`.
/// (Live Firestore rules use `staff/{uid}` instead of `users/{uid}`.)
class StaffMember {
  const StaffMember({
    required this.id,
    required this.email,
    required this.displayName,
    required this.role,
    required this.active,
    this.status = StaffStatus.active,
    this.inviteEmail = '',
    this.createdBy = '',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String email;
  final String displayName;
  final UserRole role;
  final bool active;
  final StaffStatus status;
  final String inviteEmail;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  factory StaffMember.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    final active = d['active'] == true;
    return StaffMember(
      id: doc.id,
      email: normalizeEmail(safeStr(d['email'])),
      displayName: safeStr(d['displayName'], 'Staff Member'),
      role: UserRole.fromKey(d['role']),
      active: active,
      status: StaffStatus.fromKey(d['status'], fallbackActive: active),
      inviteEmail: normalizeEmail(safeStr(d['inviteEmail'])),
      createdBy: safeStr(d['createdBy']),
      createdAt: safeDateTime(d['createdAt']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }

  Map<String, dynamic> toFirestore({bool isCreate = false}) {
    return {
      'email': normalizeEmail(email),
      'displayName': clampStr(displayName, 80),
      'role': role.key,
      'active': active,
      'status': active ? 'active' : 'disabled',
      if (inviteEmail.isNotEmpty) 'inviteEmail': normalizeEmail(inviteEmail),
      'createdBy': createdBy,
      if (isCreate) 'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    };
  }

  StaffMember copyWith({
    String? email,
    String? displayName,
    UserRole? role,
    bool? active,
    StaffStatus? status,
    String? inviteEmail,
  }) {
    return StaffMember(
      id: id,
      email: email ?? this.email,
      displayName: displayName ?? this.displayName,
      role: role ?? this.role,
      active: active ?? this.active,
      status: status ?? this.status,
      inviteEmail: inviteEmail ?? this.inviteEmail,
      createdBy: createdBy,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }
}

/// Email-keyed staff invite / allowlist record in `staff_invites/{email}`.
/// Enables inviting staff using ONLY their email (no manual UID input).
class StaffInvite {
  const StaffInvite({
    required this.id,
    required this.email,
    required this.displayName,
    required this.role,
    required this.status,
    required this.active,
    this.uid = '',
    this.linkedAt,
    this.createdBy = '',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String email;
  final String displayName;
  final UserRole role;
  final StaffStatus status;
  final bool active;
  final String uid;
  final DateTime? linkedAt;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  bool get isLinked => uid.trim().isNotEmpty;

  factory StaffInvite.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    final active = d['active'] == true;
    return StaffInvite(
      id: doc.id,
      email: normalizeEmail(safeStr(d['email'], doc.id)),
      displayName: safeStr(d['displayName'], doc.id.split('@').first),
      role: UserRole.fromKey(d['role']),
      status: StaffStatus.fromKey(d['status'], fallbackActive: active),
      active: active,
      uid: safeStr(d['uid']).trim(),
      linkedAt: safeDateTime(d['linkedAt']),
      createdBy: safeStr(d['createdBy']),
      createdAt: safeDateTime(d['createdAt']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }

  Map<String, dynamic> toFirestore({bool isCreate = false}) {
    return {
      'email': normalizeEmail(email),
      'displayName': clampStr(displayName, 80),
      'role': role.key,
      'status': status.key,
      'active': active,
      if (uid.isNotEmpty) 'uid': uid,
      'createdBy': createdBy,
      if (isCreate) 'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    };
  }
}

/// Resolution result after Firebase Auth sign-in & invite auto-linking check.
enum StaffAuthStatus { authorized, unauthorized, disabled, needsVerification }

class StaffResolutionResult {
  const StaffResolutionResult({
    required this.status,
    this.role,
    this.displayName,
    this.justLinked = false,
  });

  final StaffAuthStatus status;
  final UserRole? role;
  final String? displayName;
  final bool justLinked;
}
