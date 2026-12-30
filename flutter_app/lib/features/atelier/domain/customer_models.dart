import 'package:cloud_firestore/cloud_firestore.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/utils/formatters.dart';

enum FabricType {
  boski('Boski'),
  washAndWear('Wash & Wear'),
  cotton('Cotton'),
  khaddar('Khaddar'),
  lawn('Lawn'),
  latha('Latha'),
  karandi('Karandi'),
  linen('Linen');

  const FabricType(this.label);
  final String label;

  static FabricType fromLabel(Object? raw) {
    final v = safeStr(raw);
    for (final f in FabricType.values) {
      if (f.label == v) return f;
    }
    return FabricType.washAndWear;
  }
}

enum FabricIntakeStatus {
  inStorage('In Storage'),
  assignedToOrder('Assigned to Order'),
  returnedToCustomer('Returned to Customer'),
  consumed('Consumed');

  const FabricIntakeStatus(this.label);
  final String label;

  static FabricIntakeStatus fromLabel(Object? raw) {
    final v = safeStr(raw);
    for (final s in FabricIntakeStatus.values) {
      if (s.label == v) return s;
    }
    return FabricIntakeStatus.inStorage;
  }
}

class Customer {
  const Customer({
    required this.id,
    required this.name,
    required this.phone,
    this.whatsapp = '',
    this.cnic = '',
    this.address = '',
    this.notes = '',
    this.isVip = false,
    this.totalOrders = 0,
    this.lifetimeSpend = 0,
    this.pendingBalance = 0,
    this.createdBy = '',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String name;
  final String phone;
  final String whatsapp;
  final String cnic;
  final String address;
  final String notes;
  final bool isVip;
  final int totalOrders;
  final double lifetimeSpend;
  final double pendingBalance;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  String get effectiveWhatsApp => whatsapp.trim().isNotEmpty ? whatsapp : phone;

  factory Customer.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    return Customer(
      id: doc.id,
      name: safeStr(d['name'], 'Unnamed Client'),
      phone: safeStr(d['phone']),
      whatsapp: safeStr(d['whatsapp']),
      cnic: safeStr(d['cnic']),
      address: safeStr(d['address']),
      notes: safeStr(d['notes']),
      isVip: d['isVip'] == true,
      totalOrders: safeInt(d['totalOrders'], 0).clamp(0, 100000),
      lifetimeSpend: roundPKR(safeDouble(d['lifetimeSpend'], 0).clamp(0, 1000000000)),
      pendingBalance: roundPKR(safeDouble(d['pendingBalance'], 0).clamp(0, 1000000000)),
      createdBy: safeStr(d['createdBy']),
      createdAt: safeDateTime(d['createdAt']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }

  Map<String, dynamic> toFirestore({required String actorUid, bool isCreate = false}) {
    return {
      'name': clampStr(name, 100),
      'phone': clampStr(phone, 24),
      'whatsapp': clampStr(whatsapp.isNotEmpty ? whatsapp : phone, 24),
      'cnic': clampStr(cnic, 20),
      'address': clampStr(address, 200),
      'notes': clampStr(notes, 500),
      'isVip': isVip,
      if (isCreate) ...{
        'totalOrders': 0,
        'lifetimeSpend': 0,
        'pendingBalance': 0,
        'createdBy': actorUid,
        'createdAt': FieldValue.serverTimestamp(),
      },
      'updatedAt': FieldValue.serverTimestamp(),
    };
  }

  Customer copyWith({
    String? name,
    String? phone,
    String? whatsapp,
    String? cnic,
    String? address,
    String? notes,
    bool? isVip,
    int? totalOrders,
    double? lifetimeSpend,
    double? pendingBalance,
  }) {
    return Customer(
      id: id,
      name: name ?? this.name,
      phone: phone ?? this.phone,
      whatsapp: whatsapp ?? this.whatsapp,
      cnic: cnic ?? this.cnic,
      address: address ?? this.address,
      notes: notes ?? this.notes,
      isVip: isVip ?? this.isVip,
      totalOrders: totalOrders ?? this.totalOrders,
      lifetimeSpend: lifetimeSpend ?? this.lifetimeSpend,
      pendingBalance: pendingBalance ?? this.pendingBalance,
      createdBy: createdBy,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }
}

class FabricIntake {
  const FabricIntake({
    required this.id,
    required this.customerId,
    required this.fabricType,
    required this.metersReceived,
    this.unit = 'meters',
    this.color = '',
    this.defectNotes = '',
    this.photoUrl = '',
    this.status = FabricIntakeStatus.inStorage,
    required this.receivedDate,
    this.createdBy = '',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String customerId;
  final FabricType fabricType;
  final double metersReceived;
  final String unit; // 'meters' | 'yards'
  final String color;
  final String defectNotes;
  final String photoUrl;
  final FabricIntakeStatus status;
  final String receivedDate;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  factory FabricIntake.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    final unitRaw = safeStr(d['unit'], 'meters');
    return FabricIntake(
      id: doc.id,
      customerId: safeStr(d['customerId']),
      fabricType: FabricType.fromLabel(d['fabricType']),
      metersReceived: clampDouble(
        safeDouble(d['metersReceived'], 4.5),
        AppConstants.minFabricMeters,
        AppConstants.maxFabricMeters,
      ),
      unit: unitRaw == 'yards' ? 'yards' : 'meters',
      color: safeStr(d['color']),
      defectNotes: safeStr(d['defectNotes']),
      photoUrl: safeStr(d['photoUrl']),
      status: FabricIntakeStatus.fromLabel(d['status']),
      receivedDate: safeStr(d['receivedDate'], todayISO()),
      createdBy: safeStr(d['createdBy']),
      createdAt: safeDateTime(d['createdAt']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }

  Map<String, dynamic> toFirestore({required String actorUid, bool isCreate = false}) {
    return {
      'customerId': clampStr(customerId, 128),
      'fabricType': fabricType.label,
      'metersReceived': clampDouble(
        metersReceived,
        AppConstants.minFabricMeters,
        AppConstants.maxFabricMeters,
      ),
      'unit': unit == 'yards' ? 'yards' : 'meters',
      'color': clampStr(color, 60),
      'defectNotes': clampStr(defectNotes, 400),
      'photoUrl': clampStr(photoUrl, 1000),
      'status': status.label,
      'receivedDate': receivedDate,
      if (isCreate) ...{
        'createdBy': actorUid,
        'createdAt': FieldValue.serverTimestamp(),
      },
      'updatedAt': FieldValue.serverTimestamp(),
    };
  }
}
