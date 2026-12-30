import 'package:cloud_firestore/cloud_firestore.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/formatters.dart';
import '../../atelier/domain/order_models.dart';

enum ExpenseCategory {
  rent('Rent'),
  electricity('Electricity / Utility'),
  karigarWages('Master / Karigar Wages'),
  threadsButtons('Threads / Buttons / Canvas'),
  packaging('Packaging'),
  teaMisc('Tea / Misc');

  const ExpenseCategory(this.label);
  final String label;

  static ExpenseCategory fromLabel(Object? raw) {
    final v = safeStr(raw);
    for (final c in ExpenseCategory.values) {
      if (c.label == v) return c;
    }
    return ExpenseCategory.teaMisc;
  }
}

class Expense {
  const Expense({
    required this.id,
    required this.date,
    required this.category,
    required this.amount,
    required this.paidBy,
    this.notes = '',
    this.billPhotoUrl = '',
    this.ledgerEntryId = '',
    this.createdBy = '',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String date;
  final ExpenseCategory category;
  final double amount;
  final String paidBy;
  final String notes;
  final String billPhotoUrl;
  final String ledgerEntryId;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  factory Expense.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    return Expense(
      id: doc.id,
      date: safeStr(d['date'], todayISO()),
      category: ExpenseCategory.fromLabel(d['category']),
      amount: roundPKR(safeDouble(d['amount'], 0).clamp(0, AppConstants.maxExpensePkr)),
      paidBy: safeStr(d['paidBy'], 'Shop Cash'),
      notes: safeStr(d['notes']),
      billPhotoUrl: safeStr(d['billPhotoUrl']),
      ledgerEntryId: safeStr(d['ledgerEntryId']),
      createdBy: safeStr(d['createdBy']),
      createdAt: safeDateTime(d['createdAt']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }
}

class PurseState {
  const PurseState({
    this.balance = 0,
    this.totalIn = 0,
    this.totalOut = 0,
    this.currency = 'PKR',
    this.openingBalanceSet = false,
    this.lastTransactionId = '',
    this.updatedBy = '',
    this.updatedAt,
  });

  final double balance;
  final double totalIn;
  final double totalOut;
  final String currency;
  final bool openingBalanceSet;
  final String lastTransactionId;
  final String updatedBy;
  final DateTime? updatedAt;

  static const PurseState empty = PurseState();

  factory PurseState.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    if (!doc.exists) return PurseState.empty;
    final d = doc.data() ?? const <String, dynamic>{};
    return PurseState(
      balance: roundPKR(safeDouble(d['balance'], 0)),
      totalIn: roundPKR(safeDouble(d['totalIn'], 0).clamp(0, double.infinity)),
      totalOut: roundPKR(safeDouble(d['totalOut'], 0).clamp(0, double.infinity)),
      currency: 'PKR',
      openingBalanceSet: d['openingBalanceSet'] == true,
      lastTransactionId: safeStr(d['lastTransactionId']),
      updatedBy: safeStr(d['updatedBy']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }
}

enum PurseSourceType {
  order('order'),
  expense('expense'),
  delivery('delivery'),
  manual('manual');

  const PurseSourceType(this.key);
  final String key;

  static PurseSourceType fromKey(Object? raw) {
    final v = safeStr(raw);
    for (final s in PurseSourceType.values) {
      if (s.key == v) return s;
    }
    return PurseSourceType.manual;
  }
}

enum PurseTransactionType {
  saleIn('sale_in', 'Order Advance'),
  deliveryIn('delivery_in', 'Delivery Payment'),
  expenseOut('expense_out', 'Shop Expense'),
  openingBalance('opening_balance', 'Opening Balance'),
  deposit('deposit', 'Owner Deposit'),
  withdrawal('withdrawal', 'Owner Withdrawal'),
  reconciliation('reconciliation', 'Reconciliation'),
  reversalIn('reversal_in', 'Expense Reversal'),
  reversalOut('reversal_out', 'Order Reversal');

  const PurseTransactionType(this.key, this.label);
  final String key;
  final String label;

  static PurseTransactionType fromKey(Object? raw) {
    final v = safeStr(raw);
    for (final t in PurseTransactionType.values) {
      if (t.key == v) return t;
    }
    return PurseTransactionType.reconciliation;
  }
}

class PurseTransaction {
  const PurseTransaction({
    required this.id,
    required this.ledgerEntryId,
    required this.sourceId,
    required this.sourceType,
    required this.type,
    required this.direction,
    required this.amount,
    required this.signedDelta,
    required this.balanceBefore,
    required this.balanceAfter,
    required this.paymentMethod,
    required this.date,
    required this.reference,
    this.reason = '',
    this.createdBy = '',
    this.createdByName = '',
    this.createdAt,
  });

  final String id;
  final String ledgerEntryId;
  final String sourceId;
  final PurseSourceType sourceType;
  final PurseTransactionType type;
  final String direction; // 'in' | 'out'
  final double amount;
  final double signedDelta;
  final double balanceBefore;
  final double balanceAfter;
  final PaymentMethod paymentMethod;
  final String date;
  final String reference;
  final String reason;
  final String createdBy;
  final String createdByName;
  final DateTime? createdAt;

  bool get isCredit => direction == 'in';

  factory PurseTransaction.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    final dir = safeStr(d['direction']) == 'out' ? 'out' : 'in';
    final amt = roundPKR(safeDouble(d['amount'], 0).abs());
    return PurseTransaction(
      id: doc.id,
      ledgerEntryId: safeStr(d['ledgerEntryId'], doc.id),
      sourceId: safeStr(d['sourceId']),
      sourceType: PurseSourceType.fromKey(d['sourceType']),
      type: PurseTransactionType.fromKey(d['type']),
      direction: dir,
      amount: amt,
      signedDelta: roundPKR(safeDouble(d['signedDelta'], dir == 'in' ? amt : -amt)),
      balanceBefore: roundPKR(safeDouble(d['balanceBefore'], 0)),
      balanceAfter: roundPKR(safeDouble(d['balanceAfter'], 0)),
      paymentMethod: PaymentMethod.fromLabel(d['paymentMethod']),
      date: safeStr(d['date'], todayISO()),
      reference: safeStr(d['reference']),
      reason: safeStr(d['reason']),
      createdBy: safeStr(d['createdBy']),
      createdByName: safeStr(d['createdByName']),
      createdAt: safeDateTime(d['createdAt']),
    );
  }
}

class DeliveryAllocation {
  const DeliveryAllocation({required this.orderId, required this.amount});
  final String orderId;
  final double amount;
}

class DeliveryReceiptOrderLine {
  const DeliveryReceiptOrderLine({
    required this.orderId,
    required this.orderNumber,
    required this.amountPaid,
    required this.previousBalance,
    required this.remainingBalance,
    required this.newStatus,
    required this.paymentStatus,
  });

  final String orderId;
  final String orderNumber;
  final double amountPaid;
  final double previousBalance;
  final double remainingBalance;
  final OrderStatus newStatus;
  final PaymentStatus paymentStatus;
}

class DeliveryReceiptSummary {
  const DeliveryReceiptSummary({
    required this.ledgerEntryId,
    required this.customerId,
    required this.customerName,
    required this.customerPhone,
    required this.totalPaid,
    required this.paymentMethod,
    required this.date,
    required this.markedDelivered,
    this.notes = '',
    required this.lines,
    required this.purseBalanceAfter,
    this.wasDuplicateRetry = false,
  });

  final String ledgerEntryId;
  final String customerId;
  final String customerName;
  final String customerPhone;
  final double totalPaid;
  final PaymentMethod paymentMethod;
  final String date;
  final bool markedDelivered;
  final String notes;
  final List<DeliveryReceiptOrderLine> lines;
  final double purseBalanceAfter;
  final bool wasDuplicateRetry;
}
