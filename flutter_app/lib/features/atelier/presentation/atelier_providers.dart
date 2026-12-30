import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/services/firebase_service.dart';
import '../../auth/domain/staff_models.dart';
import '../../auth/presentation/auth_providers.dart';
import '../../purse/data/purse_repository.dart';
import '../../purse/domain/expense_purse_models.dart';
import '../data/atelier_repository.dart';
import '../domain/customer_models.dart';
import '../domain/measurement_models.dart';
import '../domain/order_models.dart';
import '../domain/shop_settings_model.dart';

final atelierRepositoryProvider = Provider<AtelierRepository>((ref) {
  return AtelierRepository(
    firestore: ref.watch(firestoreProvider),
    auth: ref.watch(firebaseAuthProvider),
  );
});

final purseRepositoryProvider = Provider<PurseRepository>((ref) {
  return PurseRepository(
    firestore: ref.watch(firestoreProvider),
    auth: ref.watch(firebaseAuthProvider),
  );
});

/// Wrapper carrying both list data and Firestore cache/pending-write sync state.
class SyncedData<T> {
  const SyncedData({
    required this.items,
    this.hasPendingWrites = false,
    this.isFromCache = false,
  });

  final T items;
  final bool hasPendingWrites;
  final bool isFromCache;
}

final isOfflineProvider = StreamProvider<bool>((ref) async* {
  final connectivity = Connectivity();
  final initial = await connectivity.checkConnectivity();
  yield initial.every((r) => r == ConnectivityResult.none);
  await for (final results in connectivity.onConnectivityChanged) {
    yield results.every((r) => r == ConnectivityResult.none);
  }
});

// ---------- BOUNDED LIVE STREAMS (active only when authorized) ----------

final customersStreamProvider = StreamProvider<SyncedData<List<Customer>>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized) {
    return Stream.value(const SyncedData(items: <Customer>[]));
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colCustomers)
      .orderBy('name')
      .limit(300)
      .snapshots(includeMetadataChanges: true)
      .map(
        (snap) => SyncedData(
          items: snap.docs.map(Customer.fromFirestore).toList(),
          hasPendingWrites: snap.metadata.hasPendingWrites,
          isFromCache: snap.metadata.isFromCache,
        ),
      );
});

final ordersStreamProvider = StreamProvider<SyncedData<List<Order>>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized) {
    return Stream.value(const SyncedData(items: <Order>[]));
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colOrders)
      .orderBy('orderDate', descending: true)
      .limit(300)
      .snapshots(includeMetadataChanges: true)
      .map(
        (snap) => SyncedData(
          items: snap.docs.map(Order.fromFirestore).toList(),
          hasPendingWrites: snap.metadata.hasPendingWrites,
          isFromCache: snap.metadata.isFromCache,
        ),
      );
});

final measurementsStreamProvider =
    StreamProvider<SyncedData<List<MeasurementProfile>>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized) {
    return Stream.value(const SyncedData(items: <MeasurementProfile>[]));
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colMeasurements)
      .orderBy('measuredDate', descending: true)
      .limit(300)
      .snapshots(includeMetadataChanges: true)
      .map(
        (snap) => SyncedData(
          items: snap.docs.map(MeasurementProfile.fromFirestore).toList(),
          hasPendingWrites: snap.metadata.hasPendingWrites,
          isFromCache: snap.metadata.isFromCache,
        ),
      );
});

final expensesStreamProvider = StreamProvider<SyncedData<List<Expense>>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized) {
    return Stream.value(const SyncedData(items: <Expense>[]));
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colExpenses)
      .orderBy('date', descending: true)
      .limit(250)
      .snapshots(includeMetadataChanges: true)
      .map(
        (snap) => SyncedData(
          items: snap.docs.map(Expense.fromFirestore).toList(),
          hasPendingWrites: snap.metadata.hasPendingWrites,
          isFromCache: snap.metadata.isFromCache,
        ),
      );
});

final purseStreamProvider = StreamProvider<SyncedData<PurseState>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized) {
    return Stream.value(const SyncedData(items: PurseState.empty));
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colPurse)
      .doc(AppConstants.docPurseMain)
      .snapshots(includeMetadataChanges: true)
      .map(
        (snap) => SyncedData(
          items: PurseState.fromFirestore(snap),
          hasPendingWrites: snap.metadata.hasPendingWrites,
          isFromCache: snap.metadata.isFromCache,
        ),
      );
});

final purseTransactionsStreamProvider =
    StreamProvider<SyncedData<List<PurseTransaction>>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized) {
    return Stream.value(const SyncedData(items: <PurseTransaction>[]));
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colPurseTransactions)
      .orderBy('createdAt', descending: true)
      .limit(250)
      .snapshots(includeMetadataChanges: true)
      .map(
        (snap) => SyncedData(
          items: snap.docs.map(PurseTransaction.fromFirestore).toList(),
          hasPendingWrites: snap.metadata.hasPendingWrites,
          isFromCache: snap.metadata.isFromCache,
        ),
      );
});

final shopSettingsStreamProvider = StreamProvider<ShopSettings>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized) {
    return Stream.value(ShopSettings.defaults);
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colSettings)
      .doc(AppConstants.docSettingsShop)
      .snapshots()
      .map(ShopSettings.fromFirestore);
});

final staffListStreamProvider = StreamProvider<List<StaffMember>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized || !session.isOwnerOrAdmin) {
    return Stream.value(const <StaffMember>[]);
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colStaff)
      .orderBy('displayName')
      .limit(100)
      .snapshots()
      .map((snap) => snap.docs.map(StaffMember.fromFirestore).toList());
});

final staffInvitesStreamProvider = StreamProvider<List<StaffInvite>>((ref) {
  final session = ref.watch(sessionStateProvider).valueOrNull;
  if (session == null || !session.isAuthorized || !session.isOwnerOrAdmin) {
    return Stream.value(const <StaffInvite>[]);
  }
  return ref
      .watch(firestoreProvider)
      .collection(AppConstants.colStaffInvites)
      .orderBy('email')
      .limit(100)
      .snapshots()
      .map((snap) => snap.docs.map(StaffInvite.fromFirestore).toList());
});

final fabricIntakesStreamProvider =
    StreamProvider.family<List<FabricIntake>, String>((ref, customerId) {
  return ref.watch(atelierRepositoryProvider).watchFabricIntakes(customerId);
});

/// Aggregate pending-writes indicator across all live shop collections.
final hasPendingWritesProvider = Provider<bool>((ref) {
  return (ref.watch(ordersStreamProvider).valueOrNull?.hasPendingWrites ?? false) ||
      (ref.watch(customersStreamProvider).valueOrNull?.hasPendingWrites ?? false) ||
      (ref.watch(expensesStreamProvider).valueOrNull?.hasPendingWrites ?? false) ||
      (ref.watch(purseStreamProvider).valueOrNull?.hasPendingWrites ?? false) ||
      (ref.watch(measurementsStreamProvider).valueOrNull?.hasPendingWrites ?? false);
});
