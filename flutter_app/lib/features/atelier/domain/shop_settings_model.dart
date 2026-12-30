import 'package:cloud_firestore/cloud_firestore.dart';

import '../../../core/utils/formatters.dart';

class ShopSettings {
  const ShopSettings({
    this.brandName = 'Well Stitch Tailor',
    this.tagline = "Bespoke Men's Shalwar Kameez · Karachi",
    this.phone = '+92 300 2458910',
    this.whatsapp = '+92 300 2458910',
    this.address = 'Shop 14, Zamzama Commercial Lane 6, Phase 5 DHA',
    this.city = 'Karachi',
    this.currency = 'PKR',
    this.defaultStitchingRate = 2800,
    this.formalStitchingRate = 4200,
    this.weddingStitchingRate = 8500,
    this.extraWorkRate = 900,
    this.monthlyExpenseBudget = 185000,
    this.receiptFooter =
        'Please bring this slip at the time of garment pickup. Minor alterations within 7 days are complimentary.',
    this.updatedBy = '',
    this.updatedAt,
  });

  final String brandName;
  final String tagline;
  final String phone;
  final String whatsapp;
  final String address;
  final String city;
  final String currency;
  final double defaultStitchingRate;
  final double formalStitchingRate;
  final double weddingStitchingRate;
  final double extraWorkRate;
  final double monthlyExpenseBudget;
  final String receiptFooter;
  final String updatedBy;
  final DateTime? updatedAt;

  static const ShopSettings defaults = ShopSettings();

  factory ShopSettings.fromFirestore(DocumentSnapshot<Map<String, dynamic>> doc) {
    if (!doc.exists) return ShopSettings.defaults;
    final d = doc.data() ?? const <String, dynamic>{};
    return ShopSettings(
      brandName: safeStr(d['brandName'], defaults.brandName),
      tagline: safeStr(d['tagline'], defaults.tagline),
      phone: safeStr(d['phone'], defaults.phone),
      whatsapp: safeStr(d['whatsapp'], defaults.whatsapp),
      address: safeStr(d['address'], defaults.address),
      city: safeStr(d['city'], defaults.city),
      currency: 'PKR',
      defaultStitchingRate:
          clampDouble(safeDouble(d['defaultStitchingRate'], 2800), 0, 500000),
      formalStitchingRate:
          clampDouble(safeDouble(d['formalStitchingRate'], 4200), 0, 500000),
      weddingStitchingRate:
          clampDouble(safeDouble(d['weddingStitchingRate'], 8500), 0, 500000),
      extraWorkRate: clampDouble(safeDouble(d['extraWorkRate'], 900), 0, 500000),
      monthlyExpenseBudget:
          clampDouble(safeDouble(d['monthlyExpenseBudget'], 185000), 0, 50000000),
      receiptFooter: safeStr(d['receiptFooter'], defaults.receiptFooter),
      updatedBy: safeStr(d['updatedBy']),
      updatedAt: safeDateTime(d['updatedAt']),
    );
  }

  Map<String, dynamic> toFirestore({required String actorUid}) {
    return {
      'brandName': clampStr(brandName, 80),
      'tagline': clampStr(tagline, 140),
      'phone': clampStr(phone, 24),
      'whatsapp': clampStr(whatsapp, 24),
      'address': clampStr(address, 220),
      'city': clampStr(city.isNotEmpty ? city : 'Karachi', 60),
      'currency': 'PKR',
      'defaultStitchingRate': clampDouble(defaultStitchingRate, 0, 500000),
      'formalStitchingRate': clampDouble(formalStitchingRate, 0, 500000),
      'weddingStitchingRate': clampDouble(weddingStitchingRate, 0, 500000),
      'extraWorkRate': clampDouble(extraWorkRate, 0, 500000),
      'monthlyExpenseBudget': clampDouble(monthlyExpenseBudget, 0, 50000000),
      'receiptFooter': clampStr(receiptFooter, 240),
      'updatedBy': actorUid,
      'updatedAt': FieldValue.serverTimestamp(),
    };
  }
}
