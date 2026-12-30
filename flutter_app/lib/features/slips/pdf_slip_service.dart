import 'package:flutter/services.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

import '../../core/constants/app_constants.dart';
import '../../core/utils/formatters.dart';
import '../atelier/domain/measurement_models.dart';
import '../atelier/domain/order_models.dart';
import '../atelier/domain/shop_settings_model.dart';
import '../purse/domain/expense_purse_models.dart';

/// Generates branded printable/shareable PDFs embedding the official Well Stitch
/// Tailor logo:
/// - Customer Receipt
/// - Master Cutting Slip (with full measurement grid & optional hide-prices)
/// - Multi-Order Delivery Payment Receipt
class PdfSlipService {
  const PdfSlipService._();

  static const PdfColor _charcoal = PdfColor.fromInt(0xFF1C1B19);
  static const PdfColor _brass = PdfColor.fromInt(0xFF9A7B3E);
  static const PdfColor _linen = PdfColor.fromInt(0xFFF2EDE4);
  static const PdfColor _parchment = PdfColor.fromInt(0xFFE7E0D3);
  static const PdfColor _muted = PdfColor.fromInt(0xFF6B655B);

  static Future<pw.MemoryImage?> _loadLogo() async {
    try {
      final bytes = await rootBundle.load(AppConstants.logoAsset);
      return pw.MemoryImage(bytes.buffer.asUint8List());
    } catch (_) {
      return null;
    }
  }

  static Future<void> printOrShareOrderSlip({
    required Order order,
    required ShopSettings shop,
    MeasurementProfile? measurement,
    required bool isCuttingSlip,
    bool hidePrices = false,
  }) async {
    final logo = await _loadLogo();
    final doc = pw.Document();

    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a5,
        margin: const pw.EdgeInsets.all(20),
        build: (ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            _buildHeader(
              logo: logo,
              shop: shop,
              docType: isCuttingSlip ? 'MASTER CUTTING SLIP' : 'CUSTOMER RECEIPT',
              refCode: order.orderNumber,
            ),
            pw.SizedBox(height: 12),
            _infoGrid([
              ('Customer', order.customerName),
              ('Phone', order.customerPhone),
              ('Order Date', formatDateShort(order.orderDate)),
              ('Delivery Date', formatDateShort(order.deliveryDate)),
              ('Category', '${order.category.label} (${order.suitCount} suit${order.suitCount > 1 ? 's' : ''})'),
              ('Fabric', '${order.fabricType}${order.fabricColor.isNotEmpty ? ' · ${order.fabricColor}' : ''}'),
              ('Stage', order.status.label),
              ('Cutting Master', order.assignedMaster.isNotEmpty ? order.assignedMaster : 'Unassigned'),
            ]),
            if (isCuttingSlip && measurement != null) ...[
              pw.SizedBox(height: 12),
              pw.Container(
                width: double.infinity,
                padding: const pw.EdgeInsets.all(8),
                decoration: pw.BoxDecoration(
                  color: _linen,
                  border: pw.Border.all(color: _parchment),
                  borderRadius: pw.BorderRadius.circular(4),
                ),
                child: pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text(
                      'MEASUREMENTS · ${measurement.label} (v${measurement.version} · ${measurement.unit})',
                      style: pw.TextStyle(
                        fontSize: 8.5,
                        fontWeight: pw.FontWeight.bold,
                        color: _brass,
                      ),
                    ),
                    pw.SizedBox(height: 6),
                    pw.Text(
                      'KAMEEZ: L ${measurement.kameez.length} | Chest ${measurement.kameez.chest} | Waist ${measurement.kameez.waist} | Hip ${measurement.kameez.hip} | Shoulder ${measurement.kameez.shoulder} | Sleeve ${measurement.kameez.sleeveLength} | Cuff ${measurement.kameez.cuff} | Collar ${measurement.kameez.collarBan} | Daman ${measurement.kameez.damanStyle}',
                      style: const pw.TextStyle(fontSize: 8, color: _charcoal),
                    ),
                    pw.SizedBox(height: 4),
                    pw.Text(
                      '${measurement.shalwar.style.toUpperCase()}: L ${measurement.shalwar.length} | Waist ${measurement.shalwar.waist} | Paincha ${measurement.shalwar.paincha} | Thigh ${measurement.shalwar.thigh}',
                      style: const pw.TextStyle(fontSize: 8, color: _charcoal),
                    ),
                    if (measurement.stitchingNotes.collarStyle.isNotEmpty ||
                        measurement.stitchingNotes.cuttingMasterNotes.isNotEmpty) ...[
                      pw.SizedBox(height: 4),
                      pw.Text(
                        'Notes: ${[
                          measurement.stitchingNotes.collarStyle,
                          measurement.stitchingNotes.placket,
                          measurement.stitchingNotes.buttons,
                          measurement.stitchingNotes.cuttingMasterNotes,
                        ].where((s) => s.trim().isNotEmpty).join(' · ')}',
                        style: const pw.TextStyle(fontSize: 7.5, color: _muted),
                      ),
                    ],
                  ],
                ),
              ),
            ],
            if (!hidePrices) ...[
              pw.SizedBox(height: 12),
              pw.Container(
                padding: const pw.EdgeInsets.all(10),
                decoration: pw.BoxDecoration(
                  border: pw.Border.all(color: _parchment),
                  borderRadius: pw.BorderRadius.circular(4),
                ),
                child: pw.Column(
                  children: [
                    _priceRow('Stitching Charges', formatPKR(order.stitchingCharges)),
                    if (order.extraCharges > 0)
                      _priceRow('Extra Work / Embroidery', formatPKR(order.extraCharges)),
                    if (order.discount > 0)
                      _priceRow('Discount', '- ${formatPKR(order.discount)}'),
                    pw.Divider(color: _parchment),
                    _priceRow('Total Amount', formatPKR(order.totalAmount), bold: true),
                    _priceRow('Advance Paid (${order.paymentMethod.label})', formatPKR(order.advancePaid)),
                    _priceRow('Balance Due', formatPKR(order.remainingBalance), bold: true, color: _brass),
                  ],
                ),
              ),
            ],
            if (order.notes.isNotEmpty) ...[
              pw.SizedBox(height: 10),
              pw.Text('Order Notes: ${order.notes}', style: const pw.TextStyle(fontSize: 8, color: _muted)),
            ],
            pw.Spacer(),
            pw.Divider(color: _parchment),
            pw.Text(
              shop.receiptFooter,
              style: const pw.TextStyle(fontSize: 7.5, color: _muted),
            ),
          ],
        ),
      ),
    );

    final suffix = isCuttingSlip ? 'cutting' : 'receipt';
    await Printing.layoutPdf(
      name: '${order.orderNumber}-$suffix.pdf',
      onLayout: (_) async => doc.save(),
    );
  }

  static Future<void> printOrShareDeliveryReceipt({
    required DeliveryReceiptSummary receipt,
    required ShopSettings shop,
  }) async {
    final logo = await _loadLogo();
    final doc = pw.Document();

    doc.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a5,
        margin: const pw.EdgeInsets.all(20),
        build: (ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            _buildHeader(
              logo: logo,
              shop: shop,
              docType: 'DELIVERY PAYMENT RECEIPT',
              refCode: receipt.ledgerEntryId,
            ),
            pw.SizedBox(height: 12),
            _infoGrid([
              ('Customer', receipt.customerName),
              ('Phone', receipt.customerPhone),
              ('Date', formatDateShort(receipt.date)),
              ('Method', receipt.paymentMethod.label),
            ]),
            pw.SizedBox(height: 12),
            pw.TableHelper.fromTextArray(
              headerDecoration: const pw.BoxDecoration(color: _linen),
              headerStyle: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold, color: _charcoal),
              cellStyle: const pw.TextStyle(fontSize: 8, color: _charcoal),
              border: pw.TableBorder.all(color: _parchment, width: 0.6),
              headers: const ['Order #', 'Paid Now', 'Balance Left', 'Stage'],
              data: receipt.lines
                  .map((l) => [
                        l.orderNumber,
                        formatPKR(l.amountPaid),
                        formatPKR(l.remainingBalance),
                        l.newStatus.label,
                      ])
                  .toList(),
            ),
            pw.SizedBox(height: 12),
            pw.Container(
              padding: const pw.EdgeInsets.all(10),
              color: _linen,
              child: _priceRow(
                'Total Received (${receipt.paymentMethod.label})',
                formatPKR(receipt.totalPaid),
                bold: true,
                color: _brass,
              ),
            ),
            if (receipt.notes.isNotEmpty) ...[
              pw.SizedBox(height: 8),
              pw.Text('Note: ${receipt.notes}', style: const pw.TextStyle(fontSize: 8, color: _muted)),
            ],
            pw.Spacer(),
            pw.Divider(color: _parchment),
            pw.Text(shop.receiptFooter, style: const pw.TextStyle(fontSize: 7.5, color: _muted)),
          ],
        ),
      ),
    );

    await Printing.layoutPdf(
      name: '${receipt.ledgerEntryId}.pdf',
      onLayout: (_) async => doc.save(),
    );
  }

  static pw.Widget _buildHeader({
    required pw.MemoryImage? logo,
    required ShopSettings shop,
    required String docType,
    required String refCode,
  }) {
    return pw.Row(
      crossAxisAlignment: pw.CrossAxisAlignment.center,
      children: [
        if (logo != null) ...[
          pw.Image(logo, width: 42, height: 42, fit: pw.BoxFit.contain),
          pw.SizedBox(width: 10),
        ],
        pw.Expanded(
          child: pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Text(
                shop.brandName.toUpperCase(),
                style: pw.TextStyle(
                  fontSize: 13,
                  fontWeight: pw.FontWeight.bold,
                  color: _charcoal,
                ),
              ),
              pw.Text(
                shop.tagline,
                style: const pw.TextStyle(fontSize: 7.5, color: _muted),
              ),
              if (shop.address.isNotEmpty)
                pw.Text(
                  '${shop.address}, ${shop.city} · ${shop.phone}',
                  style: const pw.TextStyle(fontSize: 7, color: _muted),
                ),
            ],
          ),
        ),
        pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.end,
          children: [
            pw.Text(
              docType,
              style: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold, color: _brass),
            ),
            pw.SizedBox(height: 2),
            pw.Text(refCode, style: pw.TextStyle(fontSize: 8.5, fontWeight: pw.FontWeight.bold)),
          ],
        ),
      ],
    );
  }

  static pw.Widget _infoGrid(List<(String, String)> pairs) {
    return pw.Wrap(
      spacing: 12,
      runSpacing: 6,
      children: pairs
          .map(
            (pair) => pw.SizedBox(
              width: 165,
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text(
                    pair.$1.toUpperCase(),
                    style: const pw.TextStyle(fontSize: 6.5, color: _muted),
                  ),
                  pw.Text(
                    pair.$2,
                    style: pw.TextStyle(fontSize: 8.5, fontWeight: pw.FontWeight.bold, color: _charcoal),
                  ),
                ],
              ),
            ),
          )
          .toList(),
    );
  }

  static pw.Widget _priceRow(
    String label,
    String value, {
    bool bold = false,
    PdfColor color = _charcoal,
  }) {
    return pw.Padding(
      padding: const pw.EdgeInsets.symmetric(vertical: 2),
      child: pw.Row(
        mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
        children: [
          pw.Text(
            label,
            style: pw.TextStyle(
              fontSize: bold ? 9.5 : 8.5,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: color,
            ),
          ),
          pw.Text(
            value,
            style: pw.TextStyle(
              fontSize: bold ? 9.5 : 8.5,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}
