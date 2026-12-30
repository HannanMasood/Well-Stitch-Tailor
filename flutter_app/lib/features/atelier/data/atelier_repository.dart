import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/formatters.dart';
import '../../auth/domain/staff_models.dart';
import '../domain/customer_models.dart';
import '../domain/measurement_models.dart';
import '../domain/order_models.dart';
import '../domain/shop_settings_model.dart';

/// Repository for customers, fabric intakes, measurements, shop settings,
/// order status transitions, and email-based staff invite management.
class AtelierRepository {
  AtelierRepository({
    required FirebaseFirestore firestore,
    required FirebaseAuth auth,
  })  : _db = firestore,
        _auth = auth;

  final FirebaseFirestore _db;
  final FirebaseAuth _auth;

  String _requireUid() {
    final uid = _auth.currentUser?.uid;
    if (uid == null || uid.isEmpty) {
      throw Exception('Please sign in to perform this action.');
    }
    return uid;
  }

  // ---------- CUSTOMERS ----------
  Future<String> createCustomer(Customer customer) async {
    final uid = _requireUid();
    if (!isValidPhone(customer.phone)) {
      throw Exception('Enter a valid phone number (7–24 digits/characters).');
    }
    final ref = await _db.collection(AppConstants.colCustomers).add(
          customer.toFirestore(actorUid: uid, isCreate: true),
        );
    return ref.id;
  }

  Future<void> updateCustomer(Customer customer) async {
    final uid = _requireUid();
    if (!isValidPhone(customer.phone)) {
      throw Exception('Enter a valid phone number (7–24 digits/characters).');
    }
    await _db
        .collection(AppConstants.colCustomers)
        .doc(customer.id)
        .update(customer.toFirestore(actorUid: uid));
  }

  Future<void> deleteCustomer(String customerId) async {
    _requireUid();
    await _db.collection(AppConstants.colCustomers).doc(customerId).delete();
  }

  // ---------- FABRIC INTAKES ----------
  Stream<List<FabricIntake>> watchFabricIntakes(String customerId) {
    return _db
        .collection(AppConstants.colCustomers)
        .doc(customerId)
        .collection(AppConstants.subcolFabricIntakes)
        .orderBy('receivedDate', descending: true)
        .limit(40)
        .snapshots(includeMetadataChanges: true)
        .map((snap) => snap.docs.map(FabricIntake.fromFirestore).toList());
  }

  Future<String> createFabricIntake(String customerId, FabricIntake intake) async {
    final uid = _requireUid();
    final ref = await _db
        .collection(AppConstants.colCustomers)
        .doc(customerId)
        .collection(AppConstants.subcolFabricIntakes)
        .add(intake.toFirestore(actorUid: uid, isCreate: true));
    return ref.id;
  }

  Future<void> updateFabricIntakeStatus({
    required String customerId,
    required String intakeId,
    required FabricIntakeStatus status,
  }) async {
    _requireUid();
    await _db
        .collection(AppConstants.colCustomers)
        .doc(customerId)
        .collection(AppConstants.subcolFabricIntakes)
        .doc(intakeId)
        .update({
      'status': status.label,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> deleteFabricIntake(String customerId, String intakeId) async {
    _requireUid();
    await _db
        .collection(AppConstants.colCustomers)
        .doc(customerId)
        .collection(AppConstants.subcolFabricIntakes)
        .doc(intakeId)
        .delete();
  }

  // ---------- MEASUREMENTS ----------
  Future<String> createMeasurement(MeasurementProfile profile) async {
    final uid = _requireUid();
    final ref = await _db.collection(AppConstants.colMeasurements).add(
          profile.toFirestore(actorUid: uid, isCreate: true),
        );
    return ref.id;
  }

  Future<void> updateMeasurement(MeasurementProfile profile) async {
    final uid = _requireUid();
    await _db
        .collection(AppConstants.colMeasurements)
        .doc(profile.id)
        .update(profile.toFirestore(actorUid: uid));
  }

  Future<void> deleteMeasurement(String id) async {
    _requireUid();
    await _db.collection(AppConstants.colMeasurements).doc(id).delete();
  }

  // ---------- QUICK ORDER STATUS ----------
  Future<void> updateOrderStatus(String orderId, OrderStatus status) async {
    _requireUid();
    await _db.collection(AppConstants.colOrders).doc(orderId).update({
      'status': status.label,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  // ---------- SHOP SETTINGS ----------
  Future<void> saveShopSettings(ShopSettings settings) async {
    final uid = _requireUid();
    await _db
        .collection(AppConstants.colSettings)
        .doc(AppConstants.docSettingsShop)
        .set(settings.toFirestore(actorUid: uid));
  }

  // ---------- EMAIL-BASED STAFF INVITES & MANAGEMENT ----------
  Future<({String emailKey, bool alreadyLinked})> inviteOrUpdateStaff({
    required String email,
    required String displayName,
    required UserRole role,
  }) async {
    final actorUid = _requireUid();
    final emailKey = normalizeEmail(email);
    if (!isValidEmail(emailKey)) {
      throw Exception('Enter a valid email address.');
    }
    final safeName = clampStr(displayName, 80);
    if (safeName.length < 2) {
      throw Exception('Enter the staff member\'s name.');
    }

    final inviteRef = _db.collection(AppConstants.colStaffInvites).doc(emailKey);
    final snap = await inviteRef.get();

    if (snap.exists) {
      final existing = StaffInvite.fromFirestore(snap);
      final batch = _db.batch();
      final isDisabled = existing.status == StaffStatus.disabled;
      final newStatus = isDisabled
          ? 'disabled'
          : (existing.uid.isNotEmpty ? 'active' : 'invited');

      batch.update(inviteRef, {
        'displayName': safeName,
        'role': role.key,
        'active': !isDisabled,
        'status': newStatus,
        'updatedAt': FieldValue.serverTimestamp(),
      });

      if (existing.uid.isNotEmpty) {
        final staffRef = _db.collection(AppConstants.colStaff).doc(existing.uid);
        final staffSnap = await staffRef.get();
        if (staffSnap.exists) {
          batch.update(staffRef, {
            'displayName': safeName,
            'role': role.key,
            'updatedAt': FieldValue.serverTimestamp(),
          });
        }
      }

      await batch.commit();
      return (emailKey: emailKey, alreadyLinked: existing.uid.isNotEmpty);
    }

    await inviteRef.set({
      'email': emailKey,
      'displayName': safeName,
      'role': role.key,
      'status': 'invited',
      'active': true,
      'createdBy': actorUid,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    return (emailKey: emailKey, alreadyLinked: false);
  }

  Future<void> updateStaffRole({
    String? email,
    String? uid,
    required UserRole role,
  }) async {
    _requireUid();
    final emailKey = email != null ? normalizeEmail(email) : '';
    final targetUid = uid?.trim() ?? '';
    final batch = _db.batch();

    if (emailKey.isNotEmpty) {
      final invRef = _db.collection(AppConstants.colStaffInvites).doc(emailKey);
      if ((await invRef.get()).exists) {
        batch.update(invRef, {
          'role': role.key,
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }
    }
    if (targetUid.isNotEmpty) {
      final staffRef = _db.collection(AppConstants.colStaff).doc(targetUid);
      if ((await staffRef.get()).exists) {
        batch.update(staffRef, {
          'role': role.key,
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }
    }
    await batch.commit();
  }

  Future<void> setStaffActiveState({
    String? email,
    String? uid,
    required bool active,
  }) async {
    _requireUid();
    final emailKey = email != null ? normalizeEmail(email) : '';
    final targetUid = uid?.trim() ?? '';
    final batch = _db.batch();

    if (emailKey.isNotEmpty) {
      final invRef = _db.collection(AppConstants.colStaffInvites).doc(emailKey);
      final invSnap = await invRef.get();
      if (invSnap.exists) {
        final existing = StaffInvite.fromFirestore(invSnap);
        final linked = targetUid.isNotEmpty || existing.uid.isNotEmpty;
        batch.update(invRef, {
          'active': active,
          'status': active ? (linked ? 'active' : 'invited') : 'disabled',
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }
    }
    if (targetUid.isNotEmpty) {
      final staffRef = _db.collection(AppConstants.colStaff).doc(targetUid);
      if ((await staffRef.get()).exists) {
        batch.update(staffRef, {
          'active': active,
          'status': active ? 'active' : 'disabled',
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }
    }
    await batch.commit();
  }

  Future<void> removeStaffRecord({String? email, String? uid}) async {
    _requireUid();
    final emailKey = email != null ? normalizeEmail(email) : '';
    final targetUid = uid?.trim() ?? '';
    final batch = _db.batch();

    if (emailKey.isNotEmpty) {
      batch.delete(_db.collection(AppConstants.colStaffInvites).doc(emailKey));
    }
    if (targetUid.isNotEmpty) {
      batch.delete(_db.collection(AppConstants.colStaff).doc(targetUid));
    }
    await batch.commit();
  }

  /// One-click migration to mirror a legacy `staff/{uid}` doc into `staff_invites/{email}`.
  Future<void> migrateLegacyStaffMember(StaffMember member) async {
    final actorUid = _requireUid();
    final emailKey = normalizeEmail(member.email);
    if (!isValidEmail(emailKey)) {
      throw Exception('Legacy staff record has no valid email address.');
    }

    final isActive = member.active && member.status != StaffStatus.disabled;
    final batch = _db.batch();
    batch.set(_db.collection(AppConstants.colStaffInvites).doc(emailKey), {
      'email': emailKey,
      'displayName': clampStr(
        member.displayName.isNotEmpty ? member.displayName : emailKey.split('@').first,
        80,
      ),
      'role': member.role.key,
      'status': isActive ? 'active' : 'disabled',
      'active': isActive,
      'uid': member.id,
      'linkedAt': FieldValue.serverTimestamp(),
      'createdBy': actorUid,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    batch.update(_db.collection(AppConstants.colStaff).doc(member.id), {
      'status': isActive ? 'active' : 'disabled',
      'inviteEmail': emailKey,
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await batch.commit();
  }
}
