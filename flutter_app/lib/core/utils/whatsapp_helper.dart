import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../features/atelier/domain/customer_models.dart';
import '../../features/atelier/domain/order_models.dart';
import '../../features/atelier/domain/shop_settings_model.dart';
import '../../features/purse/domain/expense_purse_models.dart';
import 'formatters.dart';

enum WhatsAppTemplate { status, pickup, balance }

class WhatsAppHelper {
  const WhatsAppHelper._();

  static String buildOrderMessage(
    Order order,
    ShopSettings shop, {
    WhatsAppTemplate template = WhatsAppTemplate.status,
  }) {
    final header = '*${shop.brandName}*';
    final footerParts = <String>[
      if (shop.address.isNotEmpty) 'Location: ${shop.address}, ${shop.city}',
      if (shop.phone.isNotEmpty) 'Contact: ${shop.phone}',
      'Thank you for choosing Well Stitch Tailor.',
    ];
    final footer = footerParts.join('\n');
    final suitWord = order.suitCount > 1 ? 'suits' : 'suit';

    if (template == WhatsAppTemplate.pickup) {
      return [
        header,
        'Assalam-o-Alaikum ${order.customerName},',
        '',
        'Your bespoke order *${order.orderNumber}* (${order.suitCount} $suitWord · ${order.category.label}) is *${order.status.label}* and ready for pickup.',
        order.remainingBalance > 0
            ? 'Remaining Balance: *${formatPKR(order.remainingBalance)}*'
            : 'Payment Status: *Fully Paid*',
        '',
        footer,
      ].join('\n');
    }

    if (template == WhatsAppTemplate.balance) {
      return [
        header,
        'Assalam-o-Alaikum ${order.customerName},',
        '',
        'Friendly payment reminder for order *${order.orderNumber}*:',
        'Total: ${formatPKR(order.totalAmount)}',
        'Paid: ${formatPKR(order.advancePaid)}',
        'Remaining Balance Due: *${formatPKR(order.remainingBalance)}*',
        'Delivery Date: ${formatDateShort(order.deliveryDate)}',
        '',
        footer,
      ].join('\n');
    }

    final colorSuffix = order.fabricColor.isNotEmpty ? ' — ${order.fabricColor}' : '';
    return [
      header,
      'Order Slip: ${order.orderNumber}',
      'Customer: ${order.customerName}',
      'Category: ${order.category.label} (${order.suitCount} $suitWord)',
      'Fabric: ${order.fabricType}$colorSuffix',
      'Current Stage: *${order.status.label}*',
      'Delivery Date: ${formatDateShort(order.deliveryDate)}',
      'Total: ${formatPKR(order.totalAmount)}',
      'Advance Paid: ${formatPKR(order.advancePaid)}',
      'Balance Due: *${formatPKR(order.remainingBalance)}*',
      '',
      footer,
    ].join('\n');
  }

  static String buildCustomerMessage(Customer customer, ShopSettings shop) {
    return [
      '*${shop.brandName}*',
      'Assalam-o-Alaikum ${customer.name},',
      customer.pendingBalance > 0
          ? 'Your current atelier balance is *${formatPKR(customer.pendingBalance)}*. Please let us know how we can assist you.'
          : 'Thank you for being a valued client at ${shop.brandName}. How may we assist with your next suit?',
    ].join('\n');
  }

  static String buildDeliveryReceiptMessage(
    DeliveryReceiptSummary receipt,
    ShopSettings shop,
  ) {
    final lineItems = receipt.lines.map((l) {
      final statusNote =
          l.remainingBalance == 0 ? 'Fully Paid' : 'Bal: ${formatPKR(l.remainingBalance)}';
      return '• ${l.orderNumber}: Paid ${formatPKR(l.amountPaid)} ($statusNote) — ${l.newStatus.label}';
    });

    return [
      '*${shop.brandName}* — Payment Receipt',
      'Date: ${formatDateShort(receipt.date)}',
      'Customer: ${receipt.customerName}',
      'Ref: ${receipt.ledgerEntryId}',
      '',
      ...lineItems,
      '',
      'Total Received: *${formatPKR(receipt.totalPaid)}* (${receipt.paymentMethod.label})',
      if (receipt.markedDelivered) 'Garment Status: *Delivered*',
      if (receipt.notes.isNotEmpty) 'Note: ${receipt.notes}',
      '',
      if (shop.address.isNotEmpty) 'Location: ${shop.address}, ${shop.city}',
      if (shop.phone.isNotEmpty) 'Contact: ${shop.phone}',
      'Thank you for choosing Well Stitch Tailor.',
    ].join('\n');
  }

  static Future<bool> launchWhatsApp(String? rawPhone, String message) async {
    final digits = normalizeWhatsAppNumber(rawPhone);
    final encoded = Uri.encodeComponent(message);
    final uri = Uri.parse(
      digits.isNotEmpty
          ? 'https://wa.me/$digits?text=$encoded'
          : 'https://wa.me/?text=$encoded',
    );
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  static Future<void> shareText(String title, String message) async {
    await Share.share(message, subject: title);
  }

  static String buildSalesCsv(List<Order> orders) {
    String esc(Object? v) {
      final s = v?.toString() ?? '';
      if (s.contains(',') || s.contains('"') || s.contains('\n')) {
        return '"${s.replaceAll('"', '""')}"';
      }
      return s;
    }

    const headers = [
      'Order Number',
      'Order Date',
      'Delivery Date',
      'Customer Name',
      'Phone',
      'Category',
      'Fabric',
      'Suits',
      'Order Status',
      'Payment Method',
      'Payment Status',
      'Stitching Charges (PKR)',
      'Extra Charges (PKR)',
      'Discount (PKR)',
      'Total Amount (PKR)',
      'Advance Paid (PKR)',
      'Remaining Balance (PKR)',
    ];

    final rows = orders.map((o) => [
          o.orderNumber,
          o.orderDate,
          o.deliveryDate,
          o.customerName,
          o.customerPhone,
          o.category.label,
          o.fabricType,
          o.suitCount,
          o.status.label,
          o.paymentMethod.label,
          o.paymentStatus.label,
          o.stitchingCharges,
          o.extraCharges,
          o.discount,
          o.totalAmount,
          o.advancePaid,
          o.remainingBalance,
        ].map(esc).join(','));

    return [headers.join(','), ...rows].join('\n');
  }
}
