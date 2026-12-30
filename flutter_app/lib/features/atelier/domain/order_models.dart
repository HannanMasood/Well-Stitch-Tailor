import 'package:cloud_firestore/cloud_firestore.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/formatters.dart';

enum OrderStatus {
  fabricReceived('Fabric Received'),
  cutting('Cutting'),
  stitching('Stitching'),
  finishingIroning('Finishing / Ironing'),
  readyForPickup('Ready for Pickup'),
  delivered('Delivered / Returned');

  const OrderStatus(this.label);
  final String label;

  static const List<OrderStatus> sequence = OrderStatus.values;

  OrderStatus? get nextStage {
    final idx = OrderStatus.values.indexOf(this);
    if (idx < 0 || idx >= OrderStatus.values.length - 1) return null;
    return OrderStatus.values[idx + 1];
  }

  static OrderStatus fromLabel(Object? raw) {
    final v = safeStr(raw);
    for (final s in OrderStatus.values) {
      if (s.label == v) return s;
    }
    return OrderStatus.fabricReceived;
  }
}

enum OrderCategory {
  dailyWear('Daily Wear'),
  eidFormal('Eid / Formal'),
  wedding('Wedding'),
  kurtaPajama('Kurta Pajama'),
  waistcoat('Waistcoat'),
  alteration('Alteration');

  const OrderCategory(this.label);
  final String label;

  static OrderCategory fromLabel(Object? raw) {
    final v = safeStr(raw);
    for (final c in OrderCategory.values) {
      if (c.label == v) return c;
    }
    return OrderCategory.dailyWear;
  }
}

enum PaymentStatus {
  paid('Paid'),
  partial('Partial'),
  unpaid('Unpaid');

  const PaymentStatus(this.label);
  final String label;

  static PaymentStatus fromLabel(Object? raw) {
    final v = safeStr(raw);
    for (final p in PaymentStatus.values) {
      if (p.label == v) return p;
    }
    return PaymentStatus.unpaid;
  }

  static PaymentStatus compute(double total, double advance) {
    if (total <= 0) return PaymentStatus.paid;
    if (advance >= total) return PaymentStatus.paid;
    if (advance > 0) return PaymentStatus.partial;
    return PaymentStatus.unpaid;
  }
}

enum PaymentMethod {
  cash('Cash'),
  jazzCash('JazzCash'),
  easypaisa('Easypaisa'),
  bankTransfer('Bank Transfer');

  const PaymentMethod(this.label);
  final String label;

  static PaymentMethod fromLabel(Object? raw) {
    final v = safeStr(raw);
    for (final m in PaymentMethod.values) {
      if (m.label == v) return m;
    }
    return PaymentMethod.cash;
  }
}

const List<String> kOrderFabricOptions = [
  'Customer Own',
  'Boski',
  'Wash & Wear',
  'Cotton',
  'Khaddar',
  'Lawn',
  'Latha',
  'Karandi',
  'Linen',
];

class Order {
  const Order({
    required this.id,
    required this.orderNumber,
    required this.customerId,
    required this.customerName,
    required this.customerPhone,
    this.measurementId = '',
    this.measurementLabel = '',
    this.category = OrderCategory.dailyWear,
    this.fabricType = 'Customer Own',
    this.fabricColor = '',
    this.fabricMeters = 0,
    this.suitCount = 1,
    this.status = OrderStatus.fabricReceived,
    this.stitchingCharges = 0,
    this.extraCharges = 0,
    this.discount = 0,
    this.totalAmount = 0,
    this.advancePaid = 0,
    this.remainingBalance = 0,
    this.paymentStatus = PaymentStatus.unpaid,
    this.paymentMethod = PaymentMethod.cash,
    required this.orderDate,
    required this.deliveryDate,
    this.assignedMaster = '',
    this.notes = '',
    this.fabricPhotoUrl = '',
    this.referencePhotoUrl = '',
    this.lastLedgerEntryId = '',
    this.createdBy = '',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String orderNumber;
  final String customerId;
  final String customerName;
  final String customerPhone;
  final String measurementId;
  final String measurementLabel;
  final OrderCategory category;
  final String fabricType;
  final String fabricColor;
  final double fabricMeters;
  final int suitCount;
  final OrderStatus status;
  final double stitchingCharges;
  final double extraCharges;
  final double discount;
  final double totalAmount;
  final double advancePaid;
  final double remainingBalance;
  final PaymentStatus paymentStatus;
  final PaymentMethod paymentMethod;
  final String orderDate;
  final String deliveryDate;
  final String assignedMaster;
  final String notes;
  final String fabricPhotoUrl;
  final String referencePhotoUrl;
  final String lastLedgerEntryId;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  factory Order.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    final stitching = roundPKR(safeDouble(d['stitchingCharges'], 0));
    final extra = roundPKR(safeDouble(d['extraCharges'], 0));
    final discount = roundPKR(safeDouble(d['discount'], 0));
    final total = roundPKR(
      d['totalAmount'] != null
          ? safeDouble(d['totalAmount'], 0)
          : (stitching + extra - discount).clamp(0, AppConstants.maxOrderChargePkr),
    );
    final advance = roundPKR(safeDouble(d['advancePaid'], 0).clamp(0, total));
    final remaining = roundPKR(
      d['remainingBalance'] != null
          ? safeDouble(d['remainingBalance'], 0).clamp(0, total)
          : (total - advance).clamp(0, total),
    );

    return Order(
      id: doc.id,
      orderNumber: safeStr(d['orderNumber'], doc.id.toUpperCase()),
      customerId: safeStr(d['customerId']),
      customerName: safeStr(d['customerName'], 'Customer'),
      customerPhone: safeStr(d['customerPhone']),
      measurementId: safeStr(d['measurementId']),
      measurementLabel: safeStr(d['measurementLabel']),
      category: OrderCategory.fromLabel(d['category']),
      fabricType: safeStr(d['fabricType'], 'Customer Own'),
      fabricColor: safeStr(d['fabricColor']),
      fabricMeters: clampDouble(safeDouble(d['fabricMeters'], 0), 0, AppConstants.maxFabricMeters),
      suitCount: safeInt(d['suitCount'], 1).clamp(1, AppConstants.maxSuitCount),
      status: OrderStatus.fromLabel(d['status']),
      stitchingCharges: stitching,
      extraCharges: extra,
      discount: discount,
      totalAmount: total,
      advancePaid: advance,
      remainingBalance: remaining,
      paymentStatus: d['paymentStatus'] != null
          ? PaymentStatus.fromLabel(d['paymentStatus'])
          : PaymentStatus.compute(total, advance),
      paymentMethod: PaymentMethod.fromLabel(d['paymentMethod']),
      orderDate: safeStr(d['orderDate'], todayISO()),
      deliveryDate: safeStr(d['deliveryDate'], addDaysISO(5)),
      assignedMaster: safeStr(d['assignedMaster']),
      notes: safeStr(d['notes']),
      fabricPhotoUrl: safeStr(d['fabricPhotoUrl']),
      referencePhotoUrl: safeStr(d['referencePhotoUrl']),
      lastLedgerEntryId: safeStr(d['lastLedgerEntryId']),
      createdBy: safeStr(d['createdBy']),
      createdAt: safeDateTime(d['createdAt']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }
}
