import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/whatsapp_helper.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../../slips/pdf_slip_service.dart';
import '../domain/customer_models.dart';
import '../domain/measurement_models.dart';
import '../domain/order_models.dart';
import '../domain/shop_settings_model.dart';
import 'atelier_providers.dart';

class OrdersScreen extends ConsumerStatefulWidget {
  const OrdersScreen({super.key});

  @override
  ConsumerState<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends ConsumerState<OrdersScreen> {
  final _searchCtrl = TextEditingController();
  OrderStatus? _statusFilter;

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _advanceStatus(Order order) async {
    final next = order.status.nextStage;
    if (next == null) return;
    await ref.read(atelierRepositoryProvider).updateOrderStatus(order.id, next);
  }

  void _openPaymentSheet(Order order) {
    final amtCtrl = TextEditingController(text: order.remainingBalance.round().toString());
    var method = order.paymentMethod;
    final idempotencyKey = generateIdempotencyKey('pay');
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: 'Record Payment',
      subtitle: '${order.orderNumber} · Due ${formatPKR(order.remainingBalance)}',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          Future<void> submit() async {
            final amt = parsePositivePKR(amtCtrl.text);
            if (amt == null) {
              setModalState(() => error = 'Enter a positive PKR amount.');
              return;
            }
            setModalState(() {
              saving = true;
              error = null;
            });
            try {
              await ref.read(purseRepositoryProvider).recordOrderPayment(
                    order: order,
                    amount: amt,
                    paymentMethod: method,
                    idempotencyKey: idempotencyKey,
                  );
              if (ctx.mounted) Navigator.of(ctx).pop();
            } catch (e) {
              setModalState(() {
                error = e.toString().replaceFirst('Exception: ', '');
                saving = false;
              });
            }
          }

          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (error != null) ...[
                Text(error!, style: const TextStyle(color: AtelierColors.crimson, fontSize: 12.5)),
                const SizedBox(height: 10),
              ],
              TextField(
                controller: amtCtrl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Amount Received (PKR)'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<PaymentMethod>(
                value: method,
                decoration: const InputDecoration(labelText: 'Payment Method'),
                items: PaymentMethod.values
                    .map((m) => DropdownMenuItem(value: m, child: Text(m.label)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setModalState(() => method = v);
                },
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : submit,
                child: Text(saving ? 'Crediting Purse...' : 'Save Payment & Credit Purse'),
              ),
            ],
          );
        },
      ),
    );
  }

  void _openEditOrderSheet(Order existing) {
    var category = existing.category;
    var fabricType = existing.fabricType;
    var paymentMethod = existing.paymentMethod;
    var status = existing.status;
    final suitsCtrl = TextEditingController(text: existing.suitCount.toString());
    final colorCtrl = TextEditingController(text: existing.fabricColor);
    final metersCtrl = TextEditingController(text: existing.fabricMeters.toString());
    final stitchingCtrl = TextEditingController(text: existing.stitchingCharges.round().toString());
    final extraCtrl = TextEditingController(text: existing.extraCharges.round().toString());
    final discountCtrl = TextEditingController(text: existing.discount.round().toString());
    final advanceCtrl = TextEditingController(text: existing.advancePaid.round().toString());
    final deliveryCtrl = TextEditingController(text: existing.deliveryDate);
    final masterCtrl = TextEditingController(text: existing.assignedMaster);
    final notesCtrl = TextEditingController(text: existing.notes);
    var fabricPhotoUrl = existing.fabricPhotoUrl;
    var refPhotoUrl = existing.referencePhotoUrl;
    final adjKey = generateIdempotencyKey('adj');
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: 'Edit Order ${existing.orderNumber}',
      subtitle: '${existing.customerName} · auto-reverses purse delta on paid change',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final stitch = parseNonNegativePKR(stitchingCtrl.text) ?? 0;
          final extra = parseNonNegativePKR(extraCtrl.text) ?? 0;
          final disc = parseNonNegativePKR(discountCtrl.text) ?? 0;
          final total = (stitch + extra - disc).clamp(0, AppConstants.maxOrderChargePkr).toDouble();
          final adv = (parseNonNegativePKR(advanceCtrl.text) ?? 0).clamp(0, total).toDouble();

          Future<void> save({bool allowNegative = false}) async {
            if (parseNonNegativePKR(stitchingCtrl.text) == null ||
                parseNonNegativePKR(extraCtrl.text) == null ||
                parseNonNegativePKR(discountCtrl.text) == null ||
                parseNonNegativePKR(advanceCtrl.text) == null) {
              setModalState(() => error = 'Enter valid non-negative PKR figures.');
              return;
            }
            setModalState(() {
              saving = true;
              error = null;
            });
            try {
              final updated = Order(
                id: existing.id,
                orderNumber: existing.orderNumber,
                customerId: existing.customerId,
                customerName: existing.customerName,
                customerPhone: existing.customerPhone,
                measurementId: existing.measurementId,
                measurementLabel: existing.measurementLabel,
                category: category,
                fabricType: fabricType,
                fabricColor: colorCtrl.text.trim(),
                fabricMeters: double.tryParse(metersCtrl.text.trim()) ?? existing.fabricMeters,
                suitCount: int.tryParse(suitsCtrl.text.trim()) ?? existing.suitCount,
                status: status,
                stitchingCharges: stitch,
                extraCharges: extra,
                discount: disc,
                totalAmount: total,
                advancePaid: adv,
                remainingBalance: total - adv,
                paymentMethod: paymentMethod,
                orderDate: existing.orderDate,
                deliveryDate:
                    deliveryCtrl.text.trim().isEmpty ? existing.deliveryDate : deliveryCtrl.text.trim(),
                assignedMaster: masterCtrl.text.trim(),
                notes: notesCtrl.text.trim(),
                fabricPhotoUrl: fabricPhotoUrl,
                referencePhotoUrl: refPhotoUrl,
              );
              await ref.read(purseRepositoryProvider).updateOrderDetails(
                    previousOrder: existing,
                    updatedOrder: updated,
                    idempotencyKey: adjKey,
                    allowNegative: allowNegative,
                  );
              if (ctx.mounted) Navigator.of(ctx).pop();
            } on NegativeBalanceWarningException catch (warn) {
              setModalState(() => saving = false);
              if (!ctx.mounted) return;
              final proceed = await showNegativeBalanceDialog(
                ctx,
                projectedBalance: warn.projectedBalance,
              );
              if (proceed) {
                await save(allowNegative: true);
              }
            } catch (e) {
              setModalState(() {
                error = e.toString().replaceFirst('Exception: ', '');
                saving = false;
              });
            }
          }

          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (error != null) ...[
                Text(error!, style: const TextStyle(color: AtelierColors.crimson, fontSize: 12.5)),
                const SizedBox(height: 10),
              ],
              DropdownButtonFormField<OrderStatus>(
                value: status,
                decoration: const InputDecoration(labelText: 'Order Stage', isDense: true),
                items: OrderStatus.values
                    .map((s) => DropdownMenuItem(value: s, child: Text(s.label)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setModalState(() => status = v);
                },
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<OrderCategory>(
                      value: category,
                      decoration: const InputDecoration(labelText: 'Category', isDense: true),
                      items: OrderCategory.values
                          .map((c) => DropdownMenuItem(value: c, child: Text(c.label)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setModalState(() => category = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  SizedBox(
                    width: 84,
                    child: TextField(
                      controller: suitsCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Suits', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: kOrderFabricOptions.contains(fabricType)
                          ? fabricType
                          : kOrderFabricOptions.first,
                      decoration: const InputDecoration(labelText: 'Fabric', isDense: true),
                      items: kOrderFabricOptions
                          .map((f) => DropdownMenuItem(value: f, child: Text(f)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setModalState(() => fabricType = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: colorCtrl,
                      decoration: const InputDecoration(labelText: 'Color / Shade', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: stitchingCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Stitching (PKR)', isDense: true),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: extraCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Extra Work (PKR)', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: discountCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Discount (PKR)', isDense: true),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: advanceCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Total Paid (PKR)', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AtelierColors.linen,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Total: ${formatPKR(total)}', style: AtelierTheme.mono(fontSize: 12.5)),
                    Text(
                      'Due: ${formatPKR(total - adv)}',
                      style: AtelierTheme.mono(
                        fontSize: 12.5,
                        color: (total - adv) > 0 ? AtelierColors.amber : AtelierColors.forest,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<PaymentMethod>(
                      value: paymentMethod,
                      decoration: const InputDecoration(labelText: 'Method', isDense: true),
                      items: PaymentMethod.values
                          .map((m) => DropdownMenuItem(value: m, child: Text(m.label)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setModalState(() => paymentMethod = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: deliveryCtrl,
                      decoration: const InputDecoration(labelText: 'Delivery (YYYY-MM-DD)', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: masterCtrl,
                decoration: const InputDecoration(labelText: 'Assigned Cutting Master', isDense: true),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Order Notes', isDense: true),
              ),
              const SizedBox(height: 12),
              ImageCaptureField(
                label: 'Fabric Photo',
                folder: AppConstants.folderFabrics,
                value: fabricPhotoUrl,
                onChanged: (u) => setModalState(() => fabricPhotoUrl = u),
              ),
              const SizedBox(height: 10),
              ImageCaptureField(
                label: 'Design Reference Photo',
                folder: AppConstants.folderReferences,
                value: refPhotoUrl,
                onChanged: (u) => setModalState(() => refPhotoUrl = u),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : () => save(),
                child: Text(saving ? 'Updating Order...' : 'Save Changes'),
              ),
            ],
          );
        },
      ),
    );
  }

  void _openNewOrderSheet() {
    final customers = ref.read(customersStreamProvider).valueOrNull?.items ?? const <Customer>[];
    final measurements =
        ref.read(measurementsStreamProvider).valueOrNull?.items ?? const <MeasurementProfile>[];
    final existingOrders = ref.read(ordersStreamProvider).valueOrNull?.items ?? const <Order>[];
    final shop = ref.read(shopSettingsStreamProvider).valueOrNull ?? ShopSettings.defaults;

    if (customers.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Add a client first before creating an order.')),
      );
      return;
    }

    var customer = customers.first;
    MeasurementProfile? selectedMeasurement =
        measurements.where((m) => m.customerId == customer.id).firstOrNull;
    var category = OrderCategory.dailyWear;
    var fabricType = 'Customer Own';
    var paymentMethod = PaymentMethod.cash;
    final suitsCtrl = TextEditingController(text: '1');
    final colorCtrl = TextEditingController();
    final metersCtrl = TextEditingController(text: '4.5');
    final stitchingCtrl =
        TextEditingController(text: shop.defaultStitchingRate.round().toString());
    final extraCtrl = TextEditingController(text: '0');
    final discountCtrl = TextEditingController(text: '0');
    final advanceCtrl = TextEditingController(text: '0');
    final deliveryCtrl = TextEditingController(text: addDaysISO(5));
    final masterCtrl = TextEditingController();
    final notesCtrl = TextEditingController();
    var fabricPhotoUrl = '';
    var refPhotoUrl = '';
    final orderIdempotencyKey = generateIdempotencyKey('ord');
    final orderNo = generateOrderNumber(existingOrders.length);
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: 'New Tailoring Order',
      subtitle: 'Slip $orderNo · atomic purse credit for advance',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final custMeasures = measurements.where((m) => m.customerId == customer.id).toList();
          final stitch = parseNonNegativePKR(stitchingCtrl.text) ?? 0;
          final extra = parseNonNegativePKR(extraCtrl.text) ?? 0;
          final disc = parseNonNegativePKR(discountCtrl.text) ?? 0;
          final total = (stitch + extra - disc).clamp(0, AppConstants.maxOrderChargePkr).toDouble();
          final adv = (parseNonNegativePKR(advanceCtrl.text) ?? 0).clamp(0, total).toDouble();

          Future<void> save() async {
            if (parseNonNegativePKR(stitchingCtrl.text) == null ||
                parseNonNegativePKR(extraCtrl.text) == null ||
                parseNonNegativePKR(discountCtrl.text) == null ||
                parseNonNegativePKR(advanceCtrl.text) == null) {
              setModalState(() => error = 'Charges and advance must be valid non-negative PKR figures.');
              return;
            }
            setModalState(() {
              saving = true;
              error = null;
            });
            try {
              final model = Order(
                id: '',
                orderNumber: orderNo,
                customerId: customer.id,
                customerName: customer.name,
                customerPhone: customer.effectiveWhatsApp,
                measurementId: selectedMeasurement?.id ?? '',
                measurementLabel: selectedMeasurement?.label ?? '',
                category: category,
                fabricType: fabricType,
                fabricColor: colorCtrl.text.trim(),
                fabricMeters: double.tryParse(metersCtrl.text.trim()) ?? 0,
                suitCount: int.tryParse(suitsCtrl.text.trim()) ?? 1,
                status: OrderStatus.fabricReceived,
                stitchingCharges: stitch,
                extraCharges: extra,
                discount: disc,
                totalAmount: total,
                advancePaid: adv,
                remainingBalance: total - adv,
                paymentMethod: paymentMethod,
                orderDate: todayISO(),
                deliveryDate:
                    deliveryCtrl.text.trim().isEmpty ? addDaysISO(5) : deliveryCtrl.text.trim(),
                assignedMaster: masterCtrl.text.trim(),
                notes: notesCtrl.text.trim(),
                fabricPhotoUrl: fabricPhotoUrl,
                referencePhotoUrl: refPhotoUrl,
              );
              await ref.read(purseRepositoryProvider).createOrder(
                    order: model,
                    idempotencyKey: orderIdempotencyKey,
                  );
              if (ctx.mounted) Navigator.of(ctx).pop();
            } catch (e) {
              setModalState(() {
                error = e.toString().replaceFirst('Exception: ', '');
                saving = false;
              });
            }
          }

          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (error != null) ...[
                Text(error!, style: const TextStyle(color: AtelierColors.crimson, fontSize: 12.5)),
                const SizedBox(height: 10),
              ],
              DropdownButtonFormField<Customer>(
                value: customer,
                decoration: const InputDecoration(labelText: 'Client *'),
                items: customers
                    .map((c) => DropdownMenuItem(value: c, child: Text(c.name)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) {
                    setModalState(() {
                      customer = v;
                      selectedMeasurement =
                          measurements.where((m) => m.customerId == v.id).firstOrNull;
                    });
                  }
                },
              ),
              const SizedBox(height: 10),
              if (custMeasures.isNotEmpty) ...[
                DropdownButtonFormField<MeasurementProfile>(
                  value: selectedMeasurement,
                  decoration: const InputDecoration(labelText: 'Measurement Profile'),
                  items: custMeasures
                      .map((m) => DropdownMenuItem(
                            value: m,
                            child: Text('${m.label} (v${m.version} · ${m.unit})'),
                          ))
                      .toList(),
                  onChanged: (v) => setModalState(() => selectedMeasurement = v),
                ),
                const SizedBox(height: 10),
              ],
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<OrderCategory>(
                      value: category,
                      decoration: const InputDecoration(labelText: 'Category', isDense: true),
                      items: OrderCategory.values
                          .map((c) => DropdownMenuItem(value: c, child: Text(c.label)))
                          .toList(),
                      onChanged: (v) {
                        if (v == null) return;
                        setModalState(() {
                          category = v;
                          final rate = switch (v) {
                            OrderCategory.eidFormal => shop.formalStitchingRate,
                            OrderCategory.wedding => shop.weddingStitchingRate,
                            _ => shop.defaultStitchingRate,
                          };
                          stitchingCtrl.text = rate.round().toString();
                        });
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  SizedBox(
                    width: 84,
                    child: TextField(
                      controller: suitsCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Suits', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      value: fabricType,
                      decoration: const InputDecoration(labelText: 'Fabric', isDense: true),
                      items: kOrderFabricOptions
                          .map((f) => DropdownMenuItem(value: f, child: Text(f)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setModalState(() => fabricType = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: colorCtrl,
                      decoration: const InputDecoration(labelText: 'Color / Shade', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: stitchingCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Stitching (PKR)', isDense: true),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: extraCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Extra Work (PKR)', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: discountCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Discount (PKR)', isDense: true),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: advanceCtrl,
                      keyboardType: TextInputType.number,
                      onChanged: (_) => setModalState(() {}),
                      decoration: const InputDecoration(labelText: 'Advance Paid (PKR)', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: AtelierColors.linen,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Total: ${formatPKR(total)}', style: AtelierTheme.mono(fontSize: 12.5)),
                    Text(
                      'Due: ${formatPKR(total - adv)}',
                      style: AtelierTheme.mono(
                        fontSize: 12.5,
                        color: (total - adv) > 0 ? AtelierColors.amber : AtelierColors.forest,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<PaymentMethod>(
                      value: paymentMethod,
                      decoration: const InputDecoration(labelText: 'Advance Method', isDense: true),
                      items: PaymentMethod.values
                          .map((m) => DropdownMenuItem(value: m, child: Text(m.label)))
                          .toList(),
                      onChanged: (v) {
                        if (v != null) setModalState(() => paymentMethod = v);
                      },
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: deliveryCtrl,
                      decoration: const InputDecoration(labelText: 'Delivery (YYYY-MM-DD)', isDense: true),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: masterCtrl,
                decoration: const InputDecoration(labelText: 'Assigned Cutting Master', isDense: true),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Order Notes', isDense: true),
              ),
              const SizedBox(height: 12),
              ImageCaptureField(
                label: 'Fabric Photo',
                folder: AppConstants.folderFabrics,
                value: fabricPhotoUrl,
                onChanged: (u) => setModalState(() => fabricPhotoUrl = u),
              ),
              const SizedBox(height: 10),
              ImageCaptureField(
                label: 'Design Reference Photo',
                folder: AppConstants.folderReferences,
                value: refPhotoUrl,
                onChanged: (u) => setModalState(() => refPhotoUrl = u),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : save,
                child: Text(saving ? 'Creating Order...' : 'Create Order & Slip'),
              ),
            ],
          );
        },
      ),
    );
  }

  Future<void> _confirmDelete(Order order) async {
    final ok = await showAtelierConfirmDialog(
      context,
      title: 'Delete Order ${order.orderNumber}?',
      message: order.advancePaid > 0
          ? 'This will remove the order and reverse ${formatPKR(order.advancePaid)} from the shop purse.'
          : 'This will remove the order from the shop ledger.',
      confirmLabel: 'Delete Order',
      destructive: true,
    );
    if (!ok || !mounted) return;

    try {
      await ref.read(purseRepositoryProvider).deleteOrder(order);
    } on NegativeBalanceWarningException catch (warn) {
      if (!mounted) return;
      final proceed = await showNegativeBalanceDialog(
        context,
        projectedBalance: warn.projectedBalance,
      );
      if (proceed) {
        await ref.read(purseRepositoryProvider).deleteOrder(order, allowNegative: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final orders = ref.watch(ordersStreamProvider).valueOrNull?.items ?? const <Order>[];
    final measurements =
        ref.watch(measurementsStreamProvider).valueOrNull?.items ?? const <MeasurementProfile>[];
    final shop = ref.watch(shopSettingsStreamProvider).valueOrNull ?? ShopSettings.defaults;
    final q = _searchCtrl.text.trim().toLowerCase();

    final filtered = orders.where((o) {
      if (_statusFilter != null && o.status != _statusFilter) return false;
      if (q.isEmpty) return true;
      return o.orderNumber.toLowerCase().contains(q) ||
          o.customerName.toLowerCase().contains(q) ||
          o.customerPhone.toLowerCase().contains(q);
    }).toList();

    return RefreshIndicator(
      color: AtelierColors.brass,
      onRefresh: () async => ref.invalidate(ordersStreamProvider),
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
            sliver: SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text('Orders', style: Theme.of(context).textTheme.displayMedium),
                      ),
                      ElevatedButton.icon(
                        onPressed: _openNewOrderSheet,
                        icon: const Icon(Icons.add_rounded, size: 18),
                        label: const Text('New Order'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _searchCtrl,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      hintText: 'Search Slip #, client, or phone...',
                      prefixIcon: Icon(Icons.search_rounded, size: 19),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  // Horizontal stage filter strip
                  SizedBox(
                    height: 36,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            label: const Text('All'),
                            selected: _statusFilter == null,
                            onSelected: (_) => setState(() => _statusFilter = null),
                          ),
                        ),
                        ...OrderStatus.values.map(
                          (st) => Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: ChoiceChip(
                              label: Text(st.label),
                              selected: _statusFilter == st,
                              onSelected: (_) => setState(() => _statusFilter = st),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (filtered.isEmpty)
            const SliverToBoxAdapter(
              child: EmptyStateCard(
                icon: Icons.checkroom_outlined,
                title: 'No Orders Match',
                message: 'Tap New Order to book a suit and print its cutting slip.',
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
              sliver: SliverList.separated(
                itemCount: filtered.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (ctx, i) {
                  final o = filtered[i];
                  final nextStage = o.status.nextStage;
                  final profile = measurements
                      .where((m) => m.id == o.measurementId || m.customerId == o.customerId)
                      .firstOrNull;
                  return Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AtelierColors.cardSurface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AtelierColors.parchment),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${o.orderNumber} · ${o.customerName}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                      fontSize: 14,
                                    ),
                                  ),
                                  Text(
                                    '${o.category.label} · ${o.suitCount} suit · Due ${formatDateShort(o.deliveryDate)}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AtelierColors.mutedInk,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            StatusTag(
                              label: o.status.label,
                              color: o.status == OrderStatus.delivered
                                  ? AtelierColors.forest
                                  : AtelierColors.brassDark,
                              backgroundColor: o.status == OrderStatus.delivered
                                  ? AtelierColors.forestTint
                                  : AtelierColors.brassTint,
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Total ${formatPKR(o.totalAmount)}',
                              style: AtelierTheme.mono(fontSize: 12),
                            ),
                            Text(
                              o.remainingBalance > 0
                                  ? 'Due ${formatPKR(o.remainingBalance)}'
                                  : 'Fully Paid',
                              style: AtelierTheme.mono(
                                fontSize: 12,
                                color: o.remainingBalance > 0
                                    ? AtelierColors.amber
                                    : AtelierColors.forest,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            if (nextStage != null)
                              ElevatedButton.icon(
                                onPressed: () => _advanceStatus(o),
                                style: ElevatedButton.styleFrom(
                                  minimumSize: const Size(0, 34),
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                  textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                                ),
                                icon: const Icon(Icons.arrow_forward_rounded, size: 14),
                                label: Text(nextStage.label),
                              ),
                            if (o.remainingBalance > 0)
                              OutlinedButton.icon(
                                onPressed: () => _openPaymentSheet(o),
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(0, 34),
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                ),
                                icon: const Icon(Icons.payments_outlined, size: 14),
                                label: const Text('Pay', style: TextStyle(fontSize: 12)),
                              ),
                            OutlinedButton.icon(
                              onPressed: () => PdfSlipService.printOrShareOrderSlip(
                                order: o,
                                shop: shop,
                                measurement: profile,
                                isCuttingSlip: false,
                              ),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size(0, 34),
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              ),
                              icon: const Icon(Icons.receipt_outlined, size: 14),
                              label: const Text('Receipt', style: TextStyle(fontSize: 12)),
                            ),
                            OutlinedButton.icon(
                              onPressed: () => PdfSlipService.printOrShareOrderSlip(
                                order: o,
                                shop: shop,
                                measurement: profile,
                                isCuttingSlip: true,
                                hidePrices: true,
                              ),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size(0, 34),
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              ),
                              icon: const Icon(Icons.content_cut_rounded, size: 14),
                              label: const Text('Cutting', style: TextStyle(fontSize: 12)),
                            ),
                            IconButton(
                              tooltip: 'Send WhatsApp update',
                              onPressed: () => WhatsAppHelper.launchWhatsApp(
                                o.customerPhone,
                                WhatsAppHelper.buildOrderMessage(
                                  o,
                                  shop,
                                  template: o.status == OrderStatus.readyForPickup
                                      ? WhatsAppTemplate.pickup
                                      : WhatsAppTemplate.status,
                                ),
                              ),
                              icon: const Icon(Icons.chat_outlined, size: 18, color: AtelierColors.forest),
                            ),
                            IconButton(
                              tooltip: 'Edit order',
                              onPressed: () => _openEditOrderSheet(o),
                              icon: const Icon(Icons.edit_outlined, size: 18),
                            ),
                            IconButton(
                              tooltip: 'Delete order',
                              onPressed: () => _confirmDelete(o),
                              icon: const Icon(Icons.delete_outline_rounded,
                                  size: 18, color: AtelierColors.crimson),
                            ),
                          ],
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}
