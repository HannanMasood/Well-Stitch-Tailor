import 'dart:math';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:intl/intl.dart';
import 'package:uuid/uuid.dart';

const _uuid = Uuid();
final _pkrFormat = NumberFormat('#,##0', 'en_PK');
final _isoDateFormat = DateFormat('yyyy-MM-dd');
final _shortDateFormat = DateFormat('dd MMM yyyy');
final _emailRegex = RegExp(r'^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$');
final _phoneRegex = RegExp(r'^[+0-9\s\-()]{7,24}$');

/// Thrown when an expense, withdrawal, order refund edit, or deletion would drop
/// the shop purse below PKR 0. UI catches this to show a confirmation dialog.
class NegativeBalanceWarningException implements Exception {
  NegativeBalanceWarningException(this.projectedBalance);

  final double projectedBalance;

  @override
  String toString() =>
      'This entry will take the shop purse negative (${formatPKR(projectedBalance)}). Confirm to continue.';
}

double roundPKR(num value) => (value * 100).roundToDouble() / 100;

double safeDouble(Object? value, [double fallback = 0]) {
  if (value is num) {
    final d = value.toDouble();
    return d.isFinite ? d : fallback;
  }
  if (value is String) {
    final parsed = double.tryParse(value.trim());
    if (parsed != null && parsed.isFinite) return parsed;
  }
  return fallback;
}

int safeInt(Object? value, [int fallback = 0]) {
  if (value is num) {
    final d = value.toDouble();
    return d.isFinite ? d.round() : fallback;
  }
  if (value is String) {
    final parsed = num.tryParse(value.trim());
    if (parsed != null && parsed.isFinite) return parsed.round();
  }
  return fallback;
}

String safeStr(Object? value, [String fallback = '']) {
  if (value == null) return fallback;
  return value.toString();
}

DateTime? safeDateTime(Object? value) {
  if (value is Timestamp) return value.toDate();
  if (value is DateTime) return value;
  return null;
}

double clampDouble(double value, double minVal, double maxVal) {
  if (!value.isFinite) return minVal;
  return value.clamp(minVal, maxVal).toDouble();
}

String clampStr(String input, int maxLength) {
  final trimmed = input.trim();
  return trimmed.length <= maxLength ? trimmed : trimmed.substring(0, maxLength);
}

String formatPKR(num? amount) {
  final safe = (amount == null || !amount.isFinite) ? 0 : amount.round();
  return 'PKR ${_pkrFormat.format(safe)}';
}

String formatPKRCompact(num amount) {
  final val = amount.isFinite ? amount.toDouble() : 0.0;
  if (val.abs() >= 1000000) {
    return 'Rs ${(val / 1000000).toStringAsFixed(1)}M';
  }
  if (val.abs() >= 1000) {
    final scaled = val / 1000;
    final fixed = (val % 1000 == 0) ? scaled.toStringAsFixed(0) : scaled.toStringAsFixed(1);
    return 'Rs ${fixed}k';
  }
  return 'Rs ${val.round()}';
}

String todayISO() => _isoDateFormat.format(DateTime.now());

String addDaysISO(int days) => _isoDateFormat.format(DateTime.now().add(Duration(days: days)));

String formatDateShort(String? dateStr) {
  if (dateStr == null || dateStr.trim().isEmpty) return '—';
  try {
    final parsed = DateTime.parse(dateStr.trim());
    return _shortDateFormat.format(parsed);
  } catch (_) {
    return dateStr;
  }
}

int daysUntilDelivery(String deliveryDate) {
  try {
    final target = DateTime.parse(deliveryDate.trim());
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final targetDay = DateTime(target.year, target.month, target.day);
    return targetDay.difference(today).inDays;
  } catch (_) {
    return 999;
  }
}

String generateOrderNumber(int existingCount) {
  final now = DateTime.now();
  final yy = (now.year % 100).toString().padLeft(2, '0');
  final mm = now.month.toString().padLeft(2, '0');
  final seq = (existingCount + 1).toString().padLeft(3, '0');
  final rand = Random().nextInt(90) + 10;
  return 'WST-$yy$mm-$seq$rand';
}

String generateIdempotencyKey(String prefix) {
  final cleanPrefix = prefix.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '');
  final compactUuid = _uuid.v4().replaceAll('-', '').substring(0, 12);
  final ts = DateTime.now().millisecondsSinceEpoch.toRadixString(36);
  final key = '${cleanPrefix}_${ts}_$compactUuid';
  return key.length <= 64 ? key : key.substring(0, 64);
}

String sanitizeId(String raw, [int maxLen = 120]) {
  final clean = raw.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '');
  return clean.length <= maxLen ? clean : clean.substring(0, maxLen);
}

String normalizeEmail(String raw) => raw.trim().toLowerCase();

bool isValidEmail(String raw) {
  final norm = normalizeEmail(raw);
  return norm.length >= 5 && norm.length <= 160 && _emailRegex.hasMatch(norm);
}

bool isValidPhone(String raw) {
  final trimmed = raw.trim();
  return _phoneRegex.hasMatch(trimmed);
}

/// Converts a single measurement string between inches and centimeters.
String convertUnitValue(String raw, String fromUnit, String toUnit) {
  if (fromUnit == toUnit || raw.trim().isEmpty) return raw;
  final num? parsed = double.tryParse(raw.trim());
  if (parsed == null || !parsed.isFinite) return raw;
  final converted = fromUnit == 'in' ? parsed * 2.54 : parsed / 2.54;
  return converted.toStringAsFixed(1).replaceAll(RegExp(r'\.0$'), '');
}

double? parseNonNegativePKR(String raw) {
  final clean = raw.replaceAll(',', '').trim();
  if (clean.isEmpty) return 0;
  final parsed = double.tryParse(clean);
  if (parsed == null || !parsed.isFinite || parsed < 0) return null;
  return roundPKR(parsed);
}

double? parsePositivePKR(String raw) {
  final clean = raw.replaceAll(',', '').trim();
  final parsed = double.tryParse(clean);
  if (parsed == null || !parsed.isFinite || parsed <= 0) return null;
  return roundPKR(parsed);
}

String normalizeWhatsAppNumber(String? rawPhone) {
  if (rawPhone == null || rawPhone.isEmpty) return '';
  var digits = rawPhone.replaceAll(RegExp(r'\D'), '');
  if (digits.isEmpty) return '';
  if (digits.startsWith('00')) {
    digits = digits.substring(2);
  } else if (digits.startsWith('0') && digits.length == 11) {
    digits = '92${digits.substring(1)}';
  } else if (digits.length == 10 && digits.startsWith('3')) {
    digits = '92$digits';
  }
  return digits;
}
