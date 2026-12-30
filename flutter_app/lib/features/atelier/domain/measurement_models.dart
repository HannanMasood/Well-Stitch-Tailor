import 'package:cloud_firestore/cloud_firestore.dart';

import '../../../core/utils/formatters.dart';

class KameezMeasurements {
  const KameezMeasurements({
    this.length = '',
    this.chest = '',
    this.waist = '',
    this.hip = '',
    this.shoulder = '',
    this.sleeveLength = '',
    this.cuff = '',
    this.bicep = '',
    this.collarBan = '',
    this.neckDepth = '',
    this.frontPocket = '1',
    this.sidePocket = '2',
    this.backPocket = '0',
    this.damanStyle = 'Straight',
  });

  final String length;
  final String chest;
  final String waist;
  final String hip;
  final String shoulder;
  final String sleeveLength;
  final String cuff;
  final String bicep;
  final String collarBan;
  final String neckDepth;
  final String frontPocket;
  final String sidePocket;
  final String backPocket;
  final String damanStyle; // 'Straight' | 'Round' | 'Chauk'

  factory KameezMeasurements.fromMap(Map<String, dynamic>? m) {
    final d = m ?? const <String, dynamic>{};
    final daman = safeStr(d['damanStyle'], 'Straight');
    return KameezMeasurements(
      length: safeStr(d['length']),
      chest: safeStr(d['chest']),
      waist: safeStr(d['waist']),
      hip: safeStr(d['hip']),
      shoulder: safeStr(d['shoulder']),
      sleeveLength: safeStr(d['sleeveLength']),
      cuff: safeStr(d['cuff']),
      bicep: safeStr(d['bicep']),
      collarBan: safeStr(d['collarBan']),
      neckDepth: safeStr(d['neckDepth']),
      frontPocket: safeStr(d['frontPocket'], '1'),
      sidePocket: safeStr(d['sidePocket'], '2'),
      backPocket: safeStr(d['backPocket'], '0'),
      damanStyle: const ['Straight', 'Round', 'Chauk'].contains(daman) ? daman : 'Straight',
    );
  }

  Map<String, dynamic> toMap() => {
        'length': clampStr(length, 16),
        'chest': clampStr(chest, 16),
        'waist': clampStr(waist, 16),
        'hip': clampStr(hip, 16),
        'shoulder': clampStr(shoulder, 16),
        'sleeveLength': clampStr(sleeveLength, 16),
        'cuff': clampStr(cuff, 16),
        'bicep': clampStr(bicep, 16),
        'collarBan': clampStr(collarBan, 16),
        'neckDepth': clampStr(neckDepth, 16),
        'frontPocket': clampStr(frontPocket, 16),
        'sidePocket': clampStr(sidePocket, 16),
        'backPocket': clampStr(backPocket, 16),
        'damanStyle': damanStyle,
      };

  KameezMeasurements convertUnit(String fromUnit, String toUnit) {
    return KameezMeasurements(
      length: convertUnitValue(length, fromUnit, toUnit),
      chest: convertUnitValue(chest, fromUnit, toUnit),
      waist: convertUnitValue(waist, fromUnit, toUnit),
      hip: convertUnitValue(hip, fromUnit, toUnit),
      shoulder: convertUnitValue(shoulder, fromUnit, toUnit),
      sleeveLength: convertUnitValue(sleeveLength, fromUnit, toUnit),
      cuff: convertUnitValue(cuff, fromUnit, toUnit),
      bicep: convertUnitValue(bicep, fromUnit, toUnit),
      collarBan: convertUnitValue(collarBan, fromUnit, toUnit),
      neckDepth: convertUnitValue(neckDepth, fromUnit, toUnit),
      frontPocket: frontPocket,
      sidePocket: sidePocket,
      backPocket: backPocket,
      damanStyle: damanStyle,
    );
  }
}

class ShalwarMeasurements {
  const ShalwarMeasurements({
    this.length = '',
    this.waist = '',
    this.paincha = '',
    this.thigh = '',
    this.style = 'Shalwar',
  });

  final String length;
  final String waist;
  final String paincha;
  final String thigh;
  final String style; // 'Shalwar' | 'Trouser' | 'Pajama'

  factory ShalwarMeasurements.fromMap(Map<String, dynamic>? m) {
    final d = m ?? const <String, dynamic>{};
    final st = safeStr(d['style'], 'Shalwar');
    return ShalwarMeasurements(
      length: safeStr(d['length']),
      waist: safeStr(d['waist']),
      paincha: safeStr(d['paincha']),
      thigh: safeStr(d['thigh']),
      style: const ['Shalwar', 'Trouser', 'Pajama'].contains(st) ? st : 'Shalwar',
    );
  }

  Map<String, dynamic> toMap() => {
        'length': clampStr(length, 16),
        'waist': clampStr(waist, 16),
        'paincha': clampStr(paincha, 16),
        'thigh': clampStr(thigh, 16),
        'style': style,
      };

  ShalwarMeasurements convertUnit(String fromUnit, String toUnit) {
    return ShalwarMeasurements(
      length: convertUnitValue(length, fromUnit, toUnit),
      waist: convertUnitValue(waist, fromUnit, toUnit),
      paincha: convertUnitValue(paincha, fromUnit, toUnit),
      thigh: convertUnitValue(thigh, fromUnit, toUnit),
      style: style,
    );
  }
}

class StitchingNotes {
  const StitchingNotes({
    this.collarStyle = '',
    this.placket = '',
    this.buttons = '',
    this.embroidery = '',
    this.cuttingMasterNotes = '',
  });

  final String collarStyle;
  final String placket;
  final String buttons;
  final String embroidery;
  final String cuttingMasterNotes;

  factory StitchingNotes.fromMap(Map<String, dynamic>? m) {
    final d = m ?? const <String, dynamic>{};
    return StitchingNotes(
      collarStyle: safeStr(d['collarStyle']),
      placket: safeStr(d['placket']),
      buttons: safeStr(d['buttons']),
      embroidery: safeStr(d['embroidery']),
      cuttingMasterNotes: safeStr(d['cuttingMasterNotes']),
    );
  }

  Map<String, dynamic> toMap() => {
        'collarStyle': clampStr(collarStyle, 120),
        'placket': clampStr(placket, 120),
        'buttons': clampStr(buttons, 120),
        'embroidery': clampStr(embroidery, 160),
        'cuttingMasterNotes': clampStr(cuttingMasterNotes, 400),
      };
}

class MeasurementProfile {
  const MeasurementProfile({
    required this.id,
    required this.customerId,
    required this.customerName,
    required this.label,
    this.version = 1,
    required this.measuredDate,
    this.unit = 'in',
    this.isActive = true,
    this.kameez = const KameezMeasurements(),
    this.shalwar = const ShalwarMeasurements(),
    this.stitchingNotes = const StitchingNotes(),
    this.createdBy = '',
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String customerId;
  final String customerName;
  final String label;
  final int version;
  final String measuredDate;
  final String unit; // 'in' | 'cm'
  final bool isActive;
  final KameezMeasurements kameez;
  final ShalwarMeasurements shalwar;
  final StitchingNotes stitchingNotes;
  final String createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  factory MeasurementProfile.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    final d = doc.data() ?? const <String, dynamic>{};
    final u = safeStr(d['unit'], 'in');
    return MeasurementProfile(
      id: doc.id,
      customerId: safeStr(d['customerId']),
      customerName: safeStr(d['customerName']),
      label: safeStr(d['label'], 'Standard Shalwar Kameez'),
      version: safeInt(d['version'], 1).clamp(1, 999),
      measuredDate: safeStr(d['measuredDate'], todayISO()),
      unit: u == 'cm' ? 'cm' : 'in',
      isActive: d['isActive'] != false,
      kameez: KameezMeasurements.fromMap(
        d['kameez'] is Map<String, dynamic> ? d['kameez'] as Map<String, dynamic> : null,
      ),
      shalwar: ShalwarMeasurements.fromMap(
        d['shalwar'] is Map<String, dynamic> ? d['shalwar'] as Map<String, dynamic> : null,
      ),
      stitchingNotes: StitchingNotes.fromMap(
        d['stitchingNotes'] is Map<String, dynamic>
            ? d['stitchingNotes'] as Map<String, dynamic>
            : null,
      ),
      createdBy: safeStr(d['createdBy']),
      createdAt: safeDateTime(d['createdAt']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }

  Map<String, dynamic> toFirestore({required String actorUid, bool isCreate = false}) {
    return {
      'customerId': clampStr(customerId, 128),
      'customerName': clampStr(customerName, 100),
      'label': clampStr(label, 60),
      'version': version.clamp(1, 999),
      'measuredDate': measuredDate,
      'unit': unit == 'cm' ? 'cm' : 'in',
      'isActive': isActive,
      'kameez': kameez.toMap(),
      'shalwar': shalwar.toMap(),
      'stitchingNotes': stitchingNotes.toMap(),
      if (isCreate) ...{
        'createdBy': actorUid,
        'createdAt': FieldValue.serverTimestamp(),
      },
      'updatedAt': FieldValue.serverTimestamp(),
    };
  }
}
