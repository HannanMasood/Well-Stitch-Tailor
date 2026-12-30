import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/formatters.dart';
import '../../atelier/domain/order_models.dart';
import '../domain/expense_purse_models.dart';

/// Atomic Firestore transaction repository for orders, delivery settlements,
/// shop expenses, and the live shop purse ledger.
///
/// Mirrors every idempotency key prefix, numeric bound, and reversal rule
/// enforced by `firestore.rules` so mobile & web clients stay 100% consistent.
class PurseRepository {
  PurseRepository({
    required FirebaseFirestore firestore,
    required FirebaseAuth auth,
  })  : _db = firestore,
        _auth = auth;

  final FirebaseFirestore _db;
  final FirebaseAuth _auth;

  DocumentReference<Map<String, dynamic>> get _purseRef =>
      _db.collection(AppConstants.colPurse).doc(AppConstants.docPurseMain);

  String _requireUid() {
    final uid = _auth.currentUser?.uid;
    if (uid == null || uid.isEmpty) {
      throw Exception('You must be signed in to perform this action.');
    }
    return uid;
  }

  String _requireDisplayName() {
    final user = _auth.currentUser;
    final raw = user?.displayName?.trim().isNotEmpty == true
        ? user!.displayName!
        : (user?.email?.split('@').first ?? 'Atelier User');
    return clampStr(raw, 80);
  }

  ({double balance, double totalIn, double totalOut, bool openingBalanceSet})
      _readPurseSnapshot(DocumentSnapshot<Map<String, dynamic>>? snap) {
    if (snap == null || !snap.exists) {
      return (balance: 0, totalIn: 0, totalOut: 0, openingBalanceSet: false);
    }
    final d = snap.data() ?? const <String, dynamic>{};
    return (
      balance: roundPKR(safeDouble(d['balance'], 0)),
      totalIn: roundPKR(safeDouble(d['totalIn'], 0).clamp(0, double.infinity)),
      totalOut: roundPKR(safeDouble(d['totalOut'], 0).clamp(0, double.infinity)),
      openingBalanceSet: d['openingBalanceSet'] == true,
    );
  }

  ({double balanceBefore, double balanceAfter}) _writePurseMovement(
    Transaction tx, {
    required DocumentSnapshot<Map<String, dynamic>>? purseSnap,
    required String ledgerEntryId,
    required String sourceId,
    required PurseSourceType sourceType,
    required PurseTransactionType type,
    required String direction, // 'in' | 'out'
    required double amount,
    required PaymentMethod paymentMethod,
    required String date,
    required String reference,
    required String reason,
    required String uid,
    required String displayName,
    bool markOpeningBalanceSet = false,
  }) {
    final safeAmt = roundPKR(amount.abs());
    final current = _readPurseSnapshot(purseSnap);
    final isIn = direction == 'in';
    final signedDelta = isIn ? safeAmt : -safeAmt;
    final balanceBefore = current.balance;
    final balanceAfter = roundPKR(balanceBefore + signedDelta);
    final totalIn = isIn ? roundPKR(current.totalIn + safeAmt) : current.totalIn;
    final totalOut = !isIn ? roundPKR(current.totalOut + safeAmt) : current.totalOut;

    final txRef = _db.collection(AppConstants.colPurseTransactions).doc(ledgerEntryId);
    tx.set(txRef, {
      'ledgerEntryId': clampStr(ledgerEntryId, 128),
      'sourceId': clampStr(sourceId, 128),
      'sourceType': sourceType.key,
      'type': type.key,
      'direction': isIn ? 'in' : 'out',
      'amount': safeAmt,
      'signedDelta': signedDelta,
      'balanceBefore': balanceBefore,
      'balanceAfter': balanceAfter,
      'paymentMethod': paymentMethod.label,
      'date': date,
      'reference': clampStr(reference, 140),
      'reason': clampStr(reason, 400),
      'createdBy': uid,
      'createdByName': clampStr(displayName, 80),
      'createdAt': FieldValue.serverTimestamp(),
    });

    final payload = <String, dynamic>{
      'balance': balanceAfter,
      'totalIn': totalIn,
      'totalOut': totalOut,
      'currency': 'PKR',
      'openingBalanceSet': markOpeningBalanceSet ? true : current.openingBalanceSet,
      'lastTransactionId': clampStr(ledgerEntryId, 128),
      'updatedBy': uid,
      'updatedAt': FieldValue.serverTimestamp(),
    };

    if (purseSnap != null && purseSnap.exists) {
      tx.update(_purseRef, payload);
    } else {
      tx.set(_purseRef, payload);
    }

    return (balanceBefore: balanceBefore, balanceAfter: balanceAfter);
  }

  // ---------- CREATE ORDER (atomic customer stats + purse advance credit) ----------
  Future<String> createOrder({
    required Order order,
    String? idempotencyKey,
  }) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final orderId = sanitizeId(idempotencyKey ?? generateIdempotencyKey('ord'), 120);

    final suitCount = order.suitCount.clamp(1, AppConstants.maxSuitCount);
    final stitching = roundPKR(clampDouble(order.stitchingCharges, 0, AppConstants.maxOrderChargePkr));
    final extra = roundPKR(clampDouble(order.extraCharges, 0, AppConstants.maxOrderChargePkr));
    final discount = roundPKR(clampDouble(order.discount, 0, stitching + extra));
    final total = roundPKR((stitching + extra - discount).clamp(0, AppConstants.maxOrderChargePkr));
    final advance = roundPKR(clampDouble(order.advancePaid, 0, total));
    final remaining = roundPKR((total - advance).clamp(0, total));
    final paymentStatus = PaymentStatus.compute(total, advance);
    final ledgerEntryId = advance > 0 ? 'ord_adv_$orderId' : '';

    final orderRef = _db.collection(AppConstants.colOrders).doc(orderId);
    final custRef = _db.collection(AppConstants.colCustomers).doc(order.customerId);
    final txRef = ledgerEntryId.isNotEmpty
        ? _db.collection(AppConstants.colPurseTransactions).doc(ledgerEntryId)
        : null;

    await _db.runTransaction((tx) async {
      // ALL reads first
      final existingOrder = await tx.get(orderRef);
      if (existingOrder.exists) return;

      final custSnap = await tx.get(custRef);
      final purseSnap = advance > 0 ? await tx.get(_purseRef) : null;
      final existingTx = txRef != null ? await tx.get(txRef) : null;

      final currOrders = custSnap.exists ? safeInt(custSnap.data()?['totalOrders'], 0) : 0;
      final currSpend = custSnap.exists ? safeDouble(custSnap.data()?['lifetimeSpend'], 0) : 0.0;
      final currBalance = custSnap.exists ? safeDouble(custSnap.data()?['pendingBalance'], 0) : 0.0;

      tx.set(orderRef, {
        'orderNumber': clampStr(order.orderNumber.toUpperCase(), 32),
        'customerId': clampStr(order.customerId, 128),
        'customerName': clampStr(order.customerName, 100),
        'customerPhone': clampStr(order.customerPhone, 24),
        'measurementId': clampStr(order.measurementId, 128),
        'measurementLabel': clampStr(order.measurementLabel, 60),
        'category': order.category.label,
        'fabricType': order.fabricType,
        'fabricColor': clampStr(order.fabricColor, 60),
        'fabricMeters': clampDouble(order.fabricMeters, 0, AppConstants.maxFabricMeters),
        'suitCount': suitCount,
        'status': order.status.label,
        'stitchingCharges': stitching,
        'extraCharges': extra,
        'discount': discount,
        'totalAmount': total,
        'advancePaid': advance,
        'remainingBalance': remaining,
        'paymentStatus': paymentStatus.label,
        'paymentMethod': order.paymentMethod.label,
        'orderDate': order.orderDate,
        'deliveryDate': order.deliveryDate,
        'assignedMaster': clampStr(order.assignedMaster, 80),
        'notes': clampStr(order.notes, 800),
        'fabricPhotoUrl': clampStr(order.fabricPhotoUrl, 1000),
        'referencePhotoUrl': clampStr(order.referencePhotoUrl, 1000),
        'lastLedgerEntryId': ledgerEntryId,
        'createdBy': uid,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });

      if (custSnap.exists) {
        tx.update(custRef, {
          'totalOrders': (currOrders + 1).clamp(0, 100000),
          'lifetimeSpend': roundPKR((currSpend + total).clamp(0, 1000000000)),
          'pendingBalance': roundPKR((currBalance + remaining).clamp(0, 1000000000)),
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }

      if (advance > 0 && purseSnap != null && (existingTx == null || !existingTx.exists)) {
        _writePurseMovement(
          tx,
          purseSnap: purseSnap,
          ledgerEntryId: ledgerEntryId,
          sourceId: orderId,
          sourceType: PurseSourceType.order,
          type: PurseTransactionType.saleIn,
          direction: 'in',
          amount: advance,
          paymentMethod: order.paymentMethod,
          date: order.orderDate.isNotEmpty ? order.orderDate : todayISO(),
          reference: '${order.orderNumber.toUpperCase()} · ${order.customerName}',
          reason: 'Advance received on new ${order.category.label} order',
          uid: uid,
          displayName: displayName,
        );
      }
    });

    return orderId;
  }

  // ---------- SINGLE ORDER PAYMENT ----------
  Future<void> recordOrderPayment({
    required Order order,
    required double amount,
    required PaymentMethod paymentMethod,
    String? idempotencyKey,
  }) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final rawAmt = roundPKR(amount);
    if (!rawAmt.isFinite || rawAmt <= 0) {
      throw Exception('Payment amount must be a positive PKR figure.');
    }

    final key = sanitizeId(idempotencyKey ?? generateIdempotencyKey('pay'), 80);
    final ledgerEntryId = clampStr('pay_${order.id}_$key', 128);
    final orderRef = _db.collection(AppConstants.colOrders).doc(order.id);
    final custRef = _db.collection(AppConstants.colCustomers).doc(order.customerId);
    final txRef = _db.collection(AppConstants.colPurseTransactions).doc(ledgerEntryId);

    await _db.runTransaction((tx) async {
      final existingTx = await tx.get(txRef);
      if (existingTx.exists) return;

      final orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw Exception('This order no longer exists.');
      }
      final custSnap = await tx.get(custRef);
      final purseSnap = await tx.get(_purseRef);

      final live = orderSnap.data() ?? const <String, dynamic>{};
      final liveTotal = roundPKR(safeDouble(live['totalAmount'], 0).clamp(0, double.infinity));
      final liveAdvance = roundPKR(safeDouble(live['advancePaid'], 0).clamp(0, double.infinity));
      final liveRemaining = roundPKR((liveTotal - liveAdvance).clamp(0, double.infinity));
      if (liveRemaining <= 0) {
        throw Exception('This order is already fully paid.');
      }

      final applied = roundPKR(rawAmt < liveRemaining ? rawAmt : liveRemaining);
      final newAdvance = roundPKR((liveAdvance + applied).clamp(0, liveTotal));
      final newRemaining = roundPKR((liveTotal - newAdvance).clamp(0, liveTotal));
      final newPaymentStatus = PaymentStatus.compute(liveTotal, newAdvance);

      tx.update(orderRef, {
        'advancePaid': newAdvance,
        'remainingBalance': newRemaining,
        'paymentStatus': newPaymentStatus.label,
        'paymentMethod': paymentMethod.label,
        'lastLedgerEntryId': ledgerEntryId,
        'updatedAt': FieldValue.serverTimestamp(),
      });

      if (custSnap.exists) {
        final currBal = safeDouble(custSnap.data()?['pendingBalance'], 0);
        tx.update(custRef, {
          'pendingBalance': roundPKR((currBal - applied).clamp(0, double.infinity)),
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }

      _writePurseMovement(
        tx,
        purseSnap: purseSnap,
        ledgerEntryId: ledgerEntryId,
        sourceId: order.id,
        sourceType: PurseSourceType.order,
        type: PurseTransactionType.deliveryIn,
        direction: 'in',
        amount: applied,
        paymentMethod: paymentMethod,
        date: todayISO(),
        reference:
            '${safeStr(live['orderNumber'], order.orderNumber)} · ${safeStr(live['customerName'], order.customerName)}',
        reason: newRemaining == 0
            ? 'Final balance payment received'
            : 'Partial order payment received',
        uid: uid,
        displayName: displayName,
      );
    });
  }

  // ---------- UPDATE ORDER DETAILS (delta reversal on purse) ----------
  Future<void> updateOrderDetails({
    required Order previousOrder,
    required Order updatedOrder,
    String? idempotencyKey,
    bool allowNegative = false,
  }) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final key = sanitizeId(idempotencyKey ?? generateIdempotencyKey('adj'), 64);
    final adjLedgerId = clampStr('ord_adj_${previousOrder.id}_$key', 128);

    final orderRef = _db.collection(AppConstants.colOrders).doc(previousOrder.id);
    final custRef = _db.collection(AppConstants.colCustomers).doc(previousOrder.customerId);
    final adjTxRef = _db.collection(AppConstants.colPurseTransactions).doc(adjLedgerId);

    await _db.runTransaction((tx) async {
      final existingAdj = await tx.get(adjTxRef);
      if (existingAdj.exists) return;

      final orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw Exception('This order was removed on another device.');
      }
      final custSnap = await tx.get(custRef);
      final purseSnap = await tx.get(_purseRef);

      final live = orderSnap.data() ?? const <String, dynamic>{};
      final liveTotal = roundPKR(safeDouble(live['totalAmount'], 0));
      final liveAdvance = roundPKR(safeDouble(live['advancePaid'], 0));
      final liveRemaining = roundPKR(safeDouble(live['remainingBalance'], 0));

      final stitching = roundPKR(
        clampDouble(updatedOrder.stitchingCharges, 0, AppConstants.maxOrderChargePkr),
      );
      final extra = roundPKR(
        clampDouble(updatedOrder.extraCharges, 0, AppConstants.maxOrderChargePkr),
      );
      final discount = roundPKR(clampDouble(updatedOrder.discount, 0, stitching + extra));
      final total = roundPKR((stitching + extra - discount).clamp(0, AppConstants.maxOrderChargePkr));
      final advance = roundPKR(clampDouble(updatedOrder.advancePaid, 0, total));
      final remaining = roundPKR((total - advance).clamp(0, total));
      final paymentStatus = PaymentStatus.compute(total, advance);

      final deltaTotal = roundPKR(total - liveTotal);
      final deltaBalance = roundPKR(remaining - liveRemaining);
      final deltaAdvance = roundPKR(advance - liveAdvance);

      if (deltaAdvance < 0) {
        final purseState = _readPurseSnapshot(purseSnap);
        final projected = roundPKR(purseState.balance + deltaAdvance);
        if (projected < 0 && !allowNegative) {
          throw NegativeBalanceWarningException(projected);
        }
      }

      final payload = <String, dynamic>{
        'deliveryDate': updatedOrder.deliveryDate,
        'assignedMaster': clampStr(updatedOrder.assignedMaster, 80),
        'notes': clampStr(updatedOrder.notes, 800),
        'category': updatedOrder.category.label,
        'fabricType': updatedOrder.fabricType,
        'fabricColor': clampStr(updatedOrder.fabricColor, 60),
        'fabricMeters': clampDouble(updatedOrder.fabricMeters, 0, AppConstants.maxFabricMeters),
        'suitCount': updatedOrder.suitCount.clamp(1, AppConstants.maxSuitCount),
        'stitchingCharges': stitching,
        'extraCharges': extra,
        'discount': discount,
        'totalAmount': total,
        'advancePaid': advance,
        'remainingBalance': remaining,
        'paymentStatus': paymentStatus.label,
        'paymentMethod': updatedOrder.paymentMethod.label,
        'status': updatedOrder.status.label,
        'fabricPhotoUrl': clampStr(updatedOrder.fabricPhotoUrl, 1000),
        'referencePhotoUrl': clampStr(updatedOrder.referencePhotoUrl, 1000),
        if (deltaAdvance != 0) 'lastLedgerEntryId': adjLedgerId,
        'updatedAt': FieldValue.serverTimestamp(),
      };

      tx.update(orderRef, payload);

      if (custSnap.exists && (deltaTotal != 0 || deltaBalance != 0)) {
        final cData = custSnap.data() ?? const <String, dynamic>{};
        tx.update(custRef, {
          'lifetimeSpend':
              roundPKR((safeDouble(cData['lifetimeSpend'], 0) + deltaTotal).clamp(0, double.infinity)),
          'pendingBalance':
              roundPKR((safeDouble(cData['pendingBalance'], 0) + deltaBalance).clamp(0, double.infinity)),
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }

      if (deltaAdvance != 0) {
        _writePurseMovement(
          tx,
          purseSnap: purseSnap,
          ledgerEntryId: adjLedgerId,
          sourceId: previousOrder.id,
          sourceType: PurseSourceType.order,
          type: deltaAdvance > 0
              ? PurseTransactionType.deliveryIn
              : PurseTransactionType.reversalOut,
          direction: deltaAdvance > 0 ? 'in' : 'out',
          amount: deltaAdvance.abs(),
          paymentMethod: updatedOrder.paymentMethod,
          date: todayISO(),
          reference: '${previousOrder.orderNumber} · ${previousOrder.customerName}',
          reason: deltaAdvance > 0
              ? 'Order edit: increased paid amount'
              : 'Order edit: reversed prior paid amount delta',
          uid: uid,
          displayName: displayName,
        );
      }
    });
  }

  // ---------- DELETE ORDER (reverses collected advance/payment) ----------
  Future<void> deleteOrder(Order order, {bool allowNegative = false}) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final reversalLedgerId = clampStr('ord_del_${order.id}', 128);

    final orderRef = _db.collection(AppConstants.colOrders).doc(order.id);
    final custRef = _db.collection(AppConstants.colCustomers).doc(order.customerId);
    final reversalRef = _db.collection(AppConstants.colPurseTransactions).doc(reversalLedgerId);

    await _db.runTransaction((tx) async {
      final orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) return;

      final custSnap = await tx.get(custRef);
      final purseSnap = await tx.get(_purseRef);
      final existingRev = await tx.get(reversalRef);

      final live = orderSnap.data() ?? const <String, dynamic>{};
      final liveTotal = roundPKR(safeDouble(live['totalAmount'], 0).clamp(0, double.infinity));
      final liveRemaining =
          roundPKR(safeDouble(live['remainingBalance'], 0).clamp(0, double.infinity));
      final liveAdvance = roundPKR(safeDouble(live['advancePaid'], 0).clamp(0, double.infinity));
      final shouldReverse = liveAdvance > 0 && !existingRev.exists;

      if (shouldReverse) {
        final purseState = _readPurseSnapshot(purseSnap);
        final projected = roundPKR(purseState.balance - liveAdvance);
        if (projected < 0 && !allowNegative) {
          throw NegativeBalanceWarningException(projected);
        }
      }

      tx.delete(orderRef);

      if (custSnap.exists) {
        final cData = custSnap.data() ?? const <String, dynamic>{};
        tx.update(custRef, {
          'totalOrders': (safeInt(cData['totalOrders'], 0) - 1).clamp(0, 100000),
          'lifetimeSpend':
              roundPKR((safeDouble(cData['lifetimeSpend'], 0) - liveTotal).clamp(0, double.infinity)),
          'pendingBalance': roundPKR(
              (safeDouble(cData['pendingBalance'], 0) - liveRemaining).clamp(0, double.infinity)),
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }

      if (shouldReverse) {
        _writePurseMovement(
          tx,
          purseSnap: purseSnap,
          ledgerEntryId: reversalLedgerId,
          sourceId: order.id,
          sourceType: PurseSourceType.order,
          type: PurseTransactionType.reversalOut,
          direction: 'out',
          amount: liveAdvance,
          paymentMethod: PaymentMethod.fromLabel(live['paymentMethod']),
          date: todayISO(),
          reference: '${order.orderNumber} · ${order.customerName}',
          reason: 'Order deleted: reversed collected payment',
          uid: uid,
          displayName: displayName,
        );
      }
    });
  }

  // ---------- MULTI-ORDER CUSTOMER DELIVERY PAYMENT ----------
  Future<DeliveryReceiptSummary> collectDeliveryPayment({
    required String customerId,
    required List<DeliveryAllocation> allocations,
    required PaymentMethod paymentMethod,
    required bool markDelivered,
    String? date,
    String notes = '',
    required String idempotencyKey,
  }) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final txDate = date ?? todayISO();
    final cleanKey = sanitizeId(idempotencyKey, 80);
    final ledgerEntryId = clampStr('del_$cleanKey', 128);

    final cleanAllocs = allocations
        .map((a) => DeliveryAllocation(orderId: a.orderId.trim(), amount: roundPKR(a.amount)))
        .where((a) => a.orderId.isNotEmpty && a.amount.isFinite && a.amount >= 0)
        .toList();

    if (cleanAllocs.isEmpty) {
      throw Exception('Select at least one order to process delivery payment.');
    }
    final totalRequested = roundPKR(cleanAllocs.fold<double>(0, (s, a) => s + a.amount));
    if (totalRequested <= 0 && !markDelivered) {
      throw Exception('Enter a positive PKR payment amount or mark selected orders Delivered.');
    }

    final custRef = _db.collection(AppConstants.colCustomers).doc(customerId);
    final txRef = _db.collection(AppConstants.colPurseTransactions).doc(ledgerEntryId);
    final orderRefs =
        cleanAllocs.map((a) => _db.collection(AppConstants.colOrders).doc(a.orderId)).toList();

    return _db.runTransaction<DeliveryReceiptSummary>((tx) async {
      // ALL reads first
      final existingTx = await tx.get(txRef);
      final custSnap = await tx.get(custRef);
      final purseSnap = await tx.get(_purseRef);
      final orderSnaps = <DocumentSnapshot<Map<String, dynamic>>>[];
      for (final ref in orderRefs) {
        orderSnaps.add(await tx.get(ref));
      }

      if (!custSnap.exists) {
        throw Exception('Customer record was not found.');
      }
      final custData = custSnap.data() ?? const <String, dynamic>{};
      final customerName = safeStr(custData['name'], 'Customer');
      final customerPhone = safeStr(custData['whatsapp']).isNotEmpty
          ? safeStr(custData['whatsapp'])
          : safeStr(custData['phone']);

      if (existingTx.exists) {
        final pState = _readPurseSnapshot(purseSnap);
        return DeliveryReceiptSummary(
          ledgerEntryId: ledgerEntryId,
          customerId: customerId,
          customerName: customerName,
          customerPhone: customerPhone,
          totalPaid: safeDouble(existingTx.data()?['amount'], totalRequested),
          paymentMethod: paymentMethod,
          date: txDate,
          markedDelivered: markDelivered,
          notes: notes,
          lines: [
            for (var i = 0; i < cleanAllocs.length; i++)
              DeliveryReceiptOrderLine(
                orderId: cleanAllocs[i].orderId,
                orderNumber: safeStr(orderSnaps[i].data()?['orderNumber']),
                amountPaid: cleanAllocs[i].amount,
                previousBalance:
                    roundPKR(safeDouble(orderSnaps[i].data()?['remainingBalance'], 0) + cleanAllocs[i].amount),
                remainingBalance: roundPKR(safeDouble(orderSnaps[i].data()?['remainingBalance'], 0)),
                newStatus: OrderStatus.fromLabel(orderSnaps[i].data()?['status']),
                paymentStatus: PaymentStatus.fromLabel(orderSnaps[i].data()?['paymentStatus']),
              ),
          ],
          purseBalanceAfter: pState.balance,
          wasDuplicateRetry: true,
        );
      }

      final lines = <DeliveryReceiptOrderLine>[];
      var totalApplied = 0.0;

      for (var i = 0; i < cleanAllocs.length; i++) {
        final alloc = cleanAllocs[i];
        final snap = orderSnaps[i];
        if (!snap.exists) {
          throw Exception('One of the selected orders was deleted. Refresh and retry.');
        }
        final live = snap.data() ?? const <String, dynamic>{};
        if (safeStr(live['customerId']) != customerId) {
          throw Exception('Order does not belong to the selected customer.');
        }
        final liveTotal = roundPKR(safeDouble(live['totalAmount'], 0).clamp(0, double.infinity));
        final liveAdvance = roundPKR(safeDouble(live['advancePaid'], 0).clamp(0, double.infinity));
        final liveRemaining = roundPKR((liveTotal - liveAdvance).clamp(0, double.infinity));
        if (alloc.amount > liveRemaining + 0.01) {
          throw Exception(
              'Payment for ${safeStr(live['orderNumber'], 'order')} exceeds its remaining PKR balance.');
        }

        final applied = roundPKR(alloc.amount < liveRemaining ? alloc.amount : liveRemaining);
        final newAdvance = roundPKR((liveAdvance + applied).clamp(0, liveTotal));
        final newRemaining = roundPKR((liveTotal - newAdvance).clamp(0, liveTotal));
        final newPayStatus = PaymentStatus.compute(liveTotal, newAdvance);
        final newStatus =
            markDelivered ? OrderStatus.delivered : OrderStatus.fromLabel(live['status']);

        tx.update(orderRefs[i], {
          'advancePaid': newAdvance,
          'remainingBalance': newRemaining,
          'paymentStatus': newPayStatus.label,
          'paymentMethod': paymentMethod.label,
          'status': newStatus.label,
          if (applied > 0) 'lastLedgerEntryId': ledgerEntryId,
          'updatedAt': FieldValue.serverTimestamp(),
        });

        totalApplied = roundPKR(totalApplied + applied);
        lines.add(
          DeliveryReceiptOrderLine(
            orderId: alloc.orderId,
            orderNumber: safeStr(live['orderNumber'], alloc.orderId),
            amountPaid: applied,
            previousBalance: liveRemaining,
            remainingBalance: newRemaining,
            newStatus: newStatus,
            paymentStatus: newPayStatus,
          ),
        );
      }

      if (totalApplied > 0) {
        tx.update(custRef, {
          'pendingBalance': roundPKR(
              (safeDouble(custData['pendingBalance'], 0) - totalApplied).clamp(0, double.infinity)),
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }

      var purseBalanceAfter = _readPurseSnapshot(purseSnap).balance;
      if (totalApplied > 0) {
        final refSummary =
            lines.where((l) => l.amountPaid > 0).map((l) => l.orderNumber).join(', ');
        final move = _writePurseMovement(
          tx,
          purseSnap: purseSnap,
          ledgerEntryId: ledgerEntryId,
          sourceId: customerId,
          sourceType: PurseSourceType.delivery,
          type: PurseTransactionType.deliveryIn,
          direction: 'in',
          amount: totalApplied,
          paymentMethod: paymentMethod,
          date: txDate,
          reference: clampStr('$customerName · $refSummary', 140),
          reason: notes.trim().isNotEmpty
              ? clampStr(notes, 300)
              : (markDelivered
                  ? 'Delivery payment & garment handover'
                  : 'Customer balance payment received'),
          uid: uid,
          displayName: displayName,
        );
        purseBalanceAfter = move.balanceAfter;
      }

      return DeliveryReceiptSummary(
        ledgerEntryId: ledgerEntryId,
        customerId: customerId,
        customerName: customerName,
        customerPhone: customerPhone,
        totalPaid: totalApplied,
        paymentMethod: paymentMethod,
        date: txDate,
        markedDelivered: markDelivered,
        notes: notes,
        lines: lines,
        purseBalanceAfter: purseBalanceAfter,
      );
    });
  }

  // ---------- EXPENSES (atomic purse debit + reversal on delete) ----------
  Future<String> createExpense({
    required Expense expense,
    String? idempotencyKey,
    bool allowNegative = false,
  }) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final expenseId = sanitizeId(idempotencyKey ?? generateIdempotencyKey('exp'), 110);
    final ledgerEntryId = clampStr('exp_out_$expenseId', 128);
    final amount = roundPKR(clampDouble(expense.amount, 1, AppConstants.maxExpensePkr));

    final expRef = _db.collection(AppConstants.colExpenses).doc(expenseId);
    final txRef = _db.collection(AppConstants.colPurseTransactions).doc(ledgerEntryId);

    await _db.runTransaction((tx) async {
      final existingExp = await tx.get(expRef);
      final existingTx = await tx.get(txRef);
      if (existingExp.exists || existingTx.exists) return;

      final purseSnap = await tx.get(_purseRef);
      final purseState = _readPurseSnapshot(purseSnap);
      final projected = roundPKR(purseState.balance - amount);
      if (projected < 0 && !allowNegative) {
        throw NegativeBalanceWarningException(projected);
      }

      tx.set(expRef, {
        'date': expense.date,
        'category': expense.category.label,
        'amount': amount,
        'paidBy': clampStr(expense.paidBy, 80),
        'notes': clampStr(expense.notes, 500),
        'billPhotoUrl': clampStr(expense.billPhotoUrl, 1000),
        'ledgerEntryId': ledgerEntryId,
        'createdBy': uid,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });

      _writePurseMovement(
        tx,
        purseSnap: purseSnap,
        ledgerEntryId: ledgerEntryId,
        sourceId: expenseId,
        sourceType: PurseSourceType.expense,
        type: PurseTransactionType.expenseOut,
        direction: 'out',
        amount: amount,
        paymentMethod: PaymentMethod.cash,
        date: expense.date,
        reference: '${expense.category.label} · ${clampStr(expense.paidBy, 40)}',
        reason: expense.notes.trim().isNotEmpty
            ? clampStr(expense.notes, 400)
            : 'Shop expense: ${expense.category.label}',
        uid: uid,
        displayName: displayName,
      );
    });

    return expenseId;
  }

  Future<void> deleteExpense(String expenseId) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final reversalLedgerId = clampStr('exp_rev_$expenseId', 128);

    final expRef = _db.collection(AppConstants.colExpenses).doc(expenseId);
    final revRef = _db.collection(AppConstants.colPurseTransactions).doc(reversalLedgerId);

    await _db.runTransaction((tx) async {
      final expSnap = await tx.get(expRef);
      if (!expSnap.exists) return;

      final purseSnap = await tx.get(_purseRef);
      final existingRev = await tx.get(revRef);

      final live = expSnap.data() ?? const <String, dynamic>{};
      final liveAmt = roundPKR(safeDouble(live['amount'], 0));
      final hadPurseEntry = safeStr(live['ledgerEntryId']).isNotEmpty;

      tx.delete(expRef);

      if (hadPurseEntry && liveAmt > 0 && !existingRev.exists) {
        _writePurseMovement(
          tx,
          purseSnap: purseSnap,
          ledgerEntryId: reversalLedgerId,
          sourceId: expenseId,
          sourceType: PurseSourceType.expense,
          type: PurseTransactionType.reversalIn,
          direction: 'in',
          amount: liveAmt,
          paymentMethod: PaymentMethod.cash,
          date: todayISO(),
          reference: 'Reversal · ${safeStr(live['category'], 'Expense')}',
          reason: 'Expense deleted: refunded to shop purse',
          uid: uid,
          displayName: displayName,
        );
      }
    });
  }

  // ---------- OWNER-ONLY MANUAL PURSE ADJUSTMENTS ----------
  Future<PurseState> recordPurseAdjustment({
    required PurseTransactionType type,
    required double amount,
    required PaymentMethod paymentMethod,
    required String date,
    required String reason,
    String? idempotencyKey,
    bool allowNegative = false,
  }) async {
    final uid = _requireUid();
    final displayName = _requireDisplayName();
    final cleanReason = clampStr(reason, 400);
    if (cleanReason.length < 3) {
      throw Exception('Please enter a short reason (at least 3 characters) for audit records.');
    }
    const allowed = {
      PurseTransactionType.openingBalance,
      PurseTransactionType.deposit,
      PurseTransactionType.withdrawal,
      PurseTransactionType.reconciliation,
    };
    if (!allowed.contains(type)) {
      throw Exception('Unsupported manual purse adjustment type.');
    }

    final key = sanitizeId(idempotencyKey ?? generateIdempotencyKey('man'), 80);
    final ledgerEntryId = clampStr('man_${type.key}_$key', 128);
    final txRef = _db.collection(AppConstants.colPurseTransactions).doc(ledgerEntryId);

    return _db.runTransaction<PurseState>((tx) async {
      final existingTx = await tx.get(txRef);
      final purseSnap = await tx.get(_purseRef);
      final current = _readPurseSnapshot(purseSnap);

      if (existingTx.exists) {
        return PurseState(
          balance: current.balance,
          totalIn: current.totalIn,
          totalOut: current.totalOut,
          openingBalanceSet: current.openingBalanceSet,
          lastTransactionId: ledgerEntryId,
          updatedBy: uid,
        );
      }

      if (type == PurseTransactionType.openingBalance && current.openingBalanceSet) {
        throw Exception(
          'Opening balance is already set. Use Deposit, Withdrawal, or Reconciliation instead.',
        );
      }

      String direction = 'in';
      double deltaAmount = 0;

      if (type == PurseTransactionType.openingBalance) {
        final target = roundPKR(amount);
        if (!target.isFinite || target < 0) {
          throw Exception('Opening balance must be 0 or a positive PKR figure.');
        }
        final diff = roundPKR(target - current.balance);
        if (diff == 0) {
          if (purseSnap.exists) {
            tx.update(_purseRef, {
              'openingBalanceSet': true,
              'updatedBy': uid,
              'updatedAt': FieldValue.serverTimestamp(),
            });
          } else {
            tx.set(_purseRef, {
              'balance': 0,
              'totalIn': 0,
              'totalOut': 0,
              'currency': 'PKR',
              'openingBalanceSet': true,
              'updatedBy': uid,
              'updatedAt': FieldValue.serverTimestamp(),
            });
          }
          return PurseState(
            balance: current.balance,
            totalIn: current.totalIn,
            totalOut: current.totalOut,
            openingBalanceSet: true,
            updatedBy: uid,
          );
        }
        direction = diff >= 0 ? 'in' : 'out';
        deltaAmount = diff.abs();
      } else if (type == PurseTransactionType.deposit) {
        if (!amount.isFinite || amount <= 0) {
          throw Exception('Deposit amount must be a positive PKR figure.');
        }
        direction = 'in';
        deltaAmount = roundPKR(amount);
      } else if (type == PurseTransactionType.withdrawal) {
        if (!amount.isFinite || amount <= 0) {
          throw Exception('Withdrawal amount must be a positive PKR figure.');
        }
        direction = 'out';
        deltaAmount = roundPKR(amount);
      } else {
        final counted = roundPKR(amount);
        if (!counted.isFinite) {
          throw Exception('Enter a valid counted cash box balance in PKR.');
        }
        final diff = roundPKR(counted - current.balance);
        if (diff == 0) {
          throw Exception('Counted balance already matches the live purse balance.');
        }
        direction = diff >= 0 ? 'in' : 'out';
        deltaAmount = diff.abs();
      }

      final projected = roundPKR(current.balance + (direction == 'in' ? deltaAmount : -deltaAmount));
      if (projected < 0 && !allowNegative) {
        throw NegativeBalanceWarningException(projected);
      }

      final move = _writePurseMovement(
        tx,
        purseSnap: purseSnap,
        ledgerEntryId: ledgerEntryId,
        sourceId: key,
        sourceType: PurseSourceType.manual,
        type: type,
        direction: direction,
        amount: deltaAmount,
        paymentMethod: paymentMethod,
        date: date,
        reference: type.label,
        reason: cleanReason,
        uid: uid,
        displayName: displayName,
        markOpeningBalanceSet: type == PurseTransactionType.openingBalance,
      );

      return PurseState(
        balance: move.balanceAfter,
        totalIn: direction == 'in' ? roundPKR(current.totalIn + deltaAmount) : current.totalIn,
        totalOut: direction == 'out' ? roundPKR(current.totalOut + deltaAmount) : current.totalOut,
        openingBalanceSet:
            type == PurseTransactionType.openingBalance ? true : current.openingBalanceSet,
        lastTransactionId: ledgerEntryId,
        updatedBy: uid,
      );
    });
  }
}
