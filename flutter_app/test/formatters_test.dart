import 'package:flutter_test/flutter_test.dart';
import 'package:well_stitch_tailor/core/utils/formatters.dart';
import 'package:well_stitch_tailor/features/atelier/domain/order_models.dart';

void main() {
  group('PKR formatting & strict parsing', () {
    test('formats PKR amounts without decimals', () {
      expect(formatPKR(4500), 'PKR 4,500');
      expect(formatPKR(0), 'PKR 0');
      expect(formatPKR(null), 'PKR 0');
    });

    test('parses positive and non-negative PKR safely', () {
      expect(parseNonNegativePKR(''), 0);
      expect(parseNonNegativePKR('2,500'), 2500);
      expect(parseNonNegativePKR('-10'), isNull);
      expect(parseNonNegativePKR('abc'), isNull);
      expect(parsePositivePKR('0'), isNull);
      expect(parsePositivePKR('1500'), 1500);
    });
  });

  group('Measurement unit conversion', () {
    test('converts inches to cm and back cleanly', () {
      expect(convertUnitValue('40', 'in', 'cm'), '101.6');
      expect(convertUnitValue('101.6', 'cm', 'in'), '40');
      expect(convertUnitValue('', 'in', 'cm'), '');
    });
  });

  group('Email & WhatsApp normalization', () {
    test('normalizes and validates staff invite emails', () {
      expect(normalizeEmail('  Master@WellStitch.PK '), 'master@wellstitch.pk');
      expect(isValidEmail('master@wellstitch.pk'), isTrue);
      expect(isValidEmail('not-an-email'), isFalse);
    });

    test('normalizes Pakistani local mobile numbers for wa.me', () {
      expect(normalizeWhatsAppNumber('0300-2458910'), '923002458910');
      expect(normalizeWhatsAppNumber('+92 300 2458910'), '923002458910');
      expect(normalizeWhatsAppNumber('3002458910'), '923002458910');
    });
  });

  group('Payment status & order sequence', () {
    test('computes PaymentStatus correctly', () {
      expect(PaymentStatus.compute(5000, 0), PaymentStatus.unpaid);
      expect(PaymentStatus.compute(5000, 2000), PaymentStatus.partial);
      expect(PaymentStatus.compute(5000, 5000), PaymentStatus.paid);
      expect(PaymentStatus.compute(0, 0), PaymentStatus.paid);
    });

    test('progresses order stages in exact shop-floor order', () {
      expect(OrderStatus.fabricReceived.nextStage, OrderStatus.cutting);
      expect(OrderStatus.cutting.nextStage, OrderStatus.stitching);
      expect(OrderStatus.stitching.nextStage, OrderStatus.finishingIroning);
      expect(OrderStatus.finishingIroning.nextStage, OrderStatus.readyForPickup);
      expect(OrderStatus.readyForPickup.nextStage, OrderStatus.delivered);
      expect(OrderStatus.delivered.nextStage, isNull);
    });
  });
}
