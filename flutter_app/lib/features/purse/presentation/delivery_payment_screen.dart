import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/whatsapp_helper.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../../atelier/domain/customer_models.dart';
import '../../atelier/domain/measurement_models.dart';
import '../../atelier/domain/order_models.dart';
import '../../atelier/domain/shop_settings_model.dart';
import '../../atelier/presentation/atelier_providers.dart';
import '../../slips/pdf_slip_service.dart';
import '../domain/expense_purse_models.dart';

/// Customer-lookup delivery payment & multi-order sales settlement screen.
/// Atomically settles balances, marks orders Delivered, credits `purse/main`,
/// and produces a printable/shareable PDF + WhatsApp receipt.
class DeliveryPaymentScreen extends ConsumerStatefulWidget {
  const DeliveryPaymentScreen({
    super.key,
    this.initialCustomerId,
    this.initialQuery,
  });

  final String? initialCustomerId;
  final String? initialQuery;

  @override
  ConsumerState<DeliveryPaymentScreen> createState() => _DeliveryPaymentScreenState();
}

class _DeliveryPaymentScreenState extends ConsumerState<DeliveryPaymentScreen> {
  late final TextEditingController _searchCtrl =
      TextEditingController(text: widget.initialQuery ?? '');
  final TextEditingController _notesCtrl = TextEditingController();
  final Map<String, bool> _selectedOrders = {};
  final Map<String, TextEditingController> _amountControllers = {};

  String? _selectedCustomerId;
  PaymentMethod _paymentMethod = PaymentMethod.cash;
  bool _markDelivered = true;
  bool _saving = false;
  String? _error;
  String _idempotencyKey = generateIdempotencyKey('del');
  DeliveryReceiptSummary? _receipt;

  @override
  void initState() {
    super.initState();
    _selectedCustomerId = widget.initialCustomerId;
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    _notesCtrl.dispose();
    for (final c in _amountControllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  TextEditingController _controllerFor(Order order) {
    return _amountControllers.putIfAbsent(
      order.id,
      () => TextEditingController(text: order.remainingBalance.round().toString()),
    );
  }

  void _selectCustomer(Customer customer, List<Order> orders) {
    setState(() {
      _selectedCustomerId = customer.id;
      _error = null;
      _receipt = null;
      _idempotencyKey = generateIdempotencyKey('del');
      _selectedOrders.clear();
      for (final o in orders.where((x) => x.customerId == customer.id)) {
        final ctrl = _controllerFor(o);
        ctrl.text = o.remainingBalance.round().toString();
        if (o.remainingBalance > 0 || o.status == OrderStatus.readyForPickup) {
          _selectedOrders[o.id] = true;
        }
      }
    });
  }

  Future<void> _settle(Customer customer, List<Order> customerOrders) async {
    final allocs = <DeliveryAllocation>[];
    for (final o in customerOrders) {
      if (_selectedOrders[o.id] != true) continue;
      final raw = _controllerFor(o).text;
      final amt = parseNonNegativePKR(raw);
      if (amt == null) {
        setState(() => _error = 'Invalid PKR amount for ${o.orderNumber}.');
        return;
      }
      if (amt > o.remainingBalance + 0.01) {
        setState(
          () => _error =
              'Payment for ${o.orderNumber} exceeds balance (${formatPKR(o.remainingBalance)}).',
        );
        return;
      }
      allocs.add(DeliveryAllocation(orderId: o.id, amount: amt));
    }

    if (allocs.isEmpty) {
      setState(() => _error = 'Select at least one order to settle or mark delivered.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      final summary = await ref.read(purseRepositoryProvider).collectDeliveryPayment(
            customerId: customer.id,
            allocations: allocs,
            paymentMethod: _paymentMethod,
            markDelivered: _markDelivered,
            notes: _notesCtrl.text.trim(),
            idempotencyKey: _idempotencyKey,
          );
      if (!mounted) return;
      setState(() {
        _receipt = summary;
        _saving = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _saving = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final customers = ref.watch(customersStreamProvider).valueOrNull?.items ?? const <Customer>[];
    final orders = ref.watch(ordersStreamProvider).valueOrNull?.items ?? const <Order>[];
    final measurements =
        ref.watch(measurementsStreamProvider).valueOrNull?.items ?? const <MeasurementProfile>[];
    final shop = ref.watch(shopSettingsStreamProvider).valueOrNull ?? ShopSettings.defaults;

    final q = _searchCtrl.text.trim().toLowerCase();
    final matchedCustomers = q.isEmpty
        ? customers.take(15).toList()
        : customers.where((c) {
            final matchDirect = c.name.toLowerCase().contains(q) ||
                c.phone.toLowerCase().contains(q) ||
                c.whatsapp.toLowerCase().contains(q);
            if (matchDirect) return true;
            return orders.any(
              (o) => o.customerId == c.id && o.orderNumber.toLowerCase().contains(q),
            );
          }).toList();

    final selectedCustomer = _selectedCustomerId != null
        ? customers.where((c) => c.id == _selectedCustomerId).firstOrNull
        : (matchedCustomers.length == 1 ? matchedCustomers.first : null);

    final customerOrders = selectedCustomer == null
        ? const <Order>[]
        : orders
            .where((o) => o.customerId == selectedCustomer.id)
            .toList(growable: false);
    final openOrders = customerOrders
        .where((o) => o.remainingBalance > 0 || o.status != OrderStatus.delivered)
        .toList();
    final latestMeasurement = selectedCustomer == null
        ? null
        : measurements.where((m) => m.customerId == selectedCustomer.id).firstOrNull;

    double totalSelected = 0;
    for (final o in openOrders) {
      if (_selectedOrders[o.id] == true) {
        totalSelected += parseNonNegativePKR(_controllerFor(o).text) ?? 0;
      }
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Delivery Payment')),
      body: _receipt != null
          ? _ReceiptSuccessView(
              receipt: _receipt!,
              shop: shop,
              onDone: () => setState(() {
                _receipt = null;
                _notesCtrl.clear();
                _idempotencyKey = generateIdempotencyKey('del');
              }),
            )
          : CustomScrollView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              slivers: [
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
                  sliver: SliverToBoxAdapter(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextField(
                          controller: _searchCtrl,
                          onChanged: (_) => setState(() {}),
                          decoration: const InputDecoration(
                            hintText: 'Search by Slip #, customer name, or WhatsApp...',
                            prefixIcon: Icon(Icons.search_rounded, size: 19),
                          ),
                        ),
                        const SizedBox(height: 10),
                        if (selectedCustomer == null) ...[
                          if (matchedCustomers.isEmpty)
                            const EmptyStateCard(
                              icon: Icons.person_search_outlined,
                              title: 'No Matching Client',
                              message: 'Try searching by phone digits, name, or WST slip number.',
                            )
                          else
                            ...matchedCustomers.map(
                              (c) => Card(
                                margin: const EdgeInsets.only(bottom: 8),
                                child: ListTile(
                                  title: Text(c.name,
                                      style: const TextStyle(fontWeight: FontWeight.w600)),
                                  subtitle: Text('${c.phone} · ${c.totalOrders} orders'),
                                  trailing: Text(
                                    c.pendingBalance > 0
                                        ? formatPKR(c.pendingBalance)
                                        : 'Settled',
                                    style: AtelierTheme.mono(
                                      fontSize: 12,
                                      color: c.pendingBalance > 0
                                          ? AtelierColors.amber
                                          : AtelierColors.forest,
                                    ),
                                  ),
                                  onTap: () => _selectCustomer(c, orders),
                                ),
                              ),
                            ),
                        ] else ...[
                          // Selected customer card
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: AtelierColors.linen,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: AtelierColors.parchment),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(selectedCustomer.name,
                                          style: Theme.of(context).textTheme.titleLarge),
                                      Text(
                                        '${selectedCustomer.phone} · Balance ${formatPKR(selectedCustomer.pendingBalance)}',
                                        style: const TextStyle(
                                            fontSize: 12, color: AtelierColors.mutedInk),
                                      ),
                                      if (latestMeasurement != null)
                                        Padding(
                                          padding: const EdgeInsets.only(top: 4),
                                          child: Text(
                                            'Latest Fit: ${latestMeasurement.label} (v${latestMeasurement.version} · L ${latestMeasurement.kameez.length}, Ch ${latestMeasurement.kameez.chest} ${latestMeasurement.unit})',
                                            style: const TextStyle(
                                              fontSize: 11.5,
                                              color: AtelierColors.brassDark,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                                TextButton(
                                  onPressed: () => setState(() => _selectedCustomerId = null),
                                  child: const Text('Change'),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                          if (_error != null) ...[
                            Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: AtelierColors.crimsonTint,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(_error!,
                                  style: const TextStyle(
                                      color: AtelierColors.crimson, fontSize: 12.5)),
                            ),
                            const SizedBox(height: 10),
                          ],
                          Text('Open / Unpaid Orders',
                              style: Theme.of(context).textTheme.titleMedium),
                          const SizedBox(height: 8),
                          if (openOrders.isEmpty)
                            const Text('All orders for this client are delivered and paid.',
                                style: TextStyle(color: AtelierColors.mutedInk)),
                          ...openOrders.map((o) {
                            final checked = _selectedOrders[o.id] == true;
                            final ctrl = _controllerFor(o);
                            return Container(
                              margin: const EdgeInsets.only(bottom: 8),
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: AtelierColors.cardSurface,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color:
                                      checked ? AtelierColors.brass : AtelierColors.parchment,
                                ),
                              ),
                              child: Column(
                                children: [
                                  CheckboxListTile(
                                    contentPadding: EdgeInsets.zero,
                                    dense: true,
                                    controlAffinity: ListTileControlAffinity.leading,
                                    value: checked,
                                    activeColor: AtelierColors.brass,
                                    onChanged: (v) =>
                                        setState(() => _selectedOrders[o.id] = v == true),
                                    title: Text(
                                      '${o.orderNumber} · ${o.category.label}',
                                      style: const TextStyle(fontWeight: FontWeight.w600),
                                    ),
                                    subtitle: Text(
                                      '${o.status.label} · Balance ${formatPKR(o.remainingBalance)}',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  ),
                                  if (checked && o.remainingBalance > 0)
                                    TextField(
                                      controller: ctrl,
                                      keyboardType: TextInputType.number,
                                      onChanged: (_) => setState(() {}),
                                      decoration: const InputDecoration(
                                        labelText: 'Pay Now (PKR)',
                                        isDense: true,
                                      ),
                                    ),
                                ],
                              ),
                            );
                          }),
                          if (openOrders.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            DropdownButtonFormField<PaymentMethod>(
                              value: _paymentMethod,
                              decoration: const InputDecoration(labelText: 'Payment Method'),
                              items: PaymentMethod.values
                                  .map((m) => DropdownMenuItem(value: m, child: Text(m.label)))
                                  .toList(),
                              onChanged: (v) {
                                if (v != null) setState(() => _paymentMethod = v);
                              },
                            ),
                            const SizedBox(height: 8),
                            SwitchListTile(
                              contentPadding: EdgeInsets.zero,
                              title: const Text('Mark Selected Orders as Delivered'),
                              value: _markDelivered,
                              activeColor: AtelierColors.brass,
                              onChanged: (v) => setState(() => _markDelivered = v),
                            ),
                            TextField(
                              controller: _notesCtrl,
                              decoration:
                                  const InputDecoration(labelText: 'Receipt Note (optional)'),
                            ),
                            const SizedBox(height: 16),
                            Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: AtelierColors.charcoal,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Text('TOTAL TO CREDIT PURSE',
                                      style: TextStyle(
                                          color: AtelierColors.brass,
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700)),
                                  Text(
                                    formatPKR(totalSelected),
                                    style: AtelierTheme.mono(
                                        fontSize: 18, color: AtelierColors.ivory),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 12),
                            ElevatedButton(
                              onPressed: _saving
                                  ? null
                                  : () => _settle(selectedCustomer, openOrders),
                              child: Text(_saving
                                  ? 'Processing Settlement...'
                                  : 'Confirm Payment & Deliver'),
                            ),
                          ],
                        ],
                      ],
                    ),
                  ),
                ),
                const SliverToBoxAdapter(child: SizedBox(height: 36)),
              ],
            ),
    );
  }
}

class _ReceiptSuccessView extends StatelessWidget {
  const _ReceiptSuccessView({
    required this.receipt,
    required this.shop,
    required this.onDone,
  });

  final DeliveryReceiptSummary receipt;
  final ShopSettings shop;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: AtelierColors.cardSurface,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AtelierColors.parchment),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Center(
              child: CircleAvatar(
                radius: 28,
                backgroundColor: AtelierColors.forestTint,
                child: Icon(Icons.check_rounded, color: AtelierColors.forest, size: 32),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'Payment Recorded',
              style: Theme.of(context).textTheme.headlineMedium,
              textAlign: TextAlign.center,
            ),
            Text(
              'Ref: ${receipt.ledgerEntryId}',
              style: AtelierTheme.mono(fontSize: 11.5, color: AtelierColors.mutedInk),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            Text(
              'Purse Balance After: ${formatPKR(receipt.purseBalanceAfter)}',
              style: AtelierTheme.mono(fontSize: 13.5, color: AtelierColors.forest),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            const Divider(),
            ...receipt.lines.map(
              (l) => Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('${l.orderNumber} (${l.newStatus.label})'),
                    Text(formatPKR(l.amountPaid), style: AtelierTheme.mono(fontSize: 12.5)),
                  ],
                ),
              ),
            ),
            const Divider(),
            const SizedBox(height: 16),
            ElevatedButton.icon(
              onPressed: () => PdfSlipService.printOrShareDeliveryReceipt(
                receipt: receipt,
                shop: shop,
              ),
              icon: const Icon(Icons.print_outlined, size: 18),
              label: const Text('Print / Share PDF Receipt'),
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => WhatsAppHelper.launchWhatsApp(
                receipt.customerPhone,
                WhatsAppHelper.buildDeliveryReceiptMessage(receipt, shop),
              ),
              icon: const Icon(Icons.chat_outlined, size: 18, color: AtelierColors.forest),
              label: const Text('Send WhatsApp Receipt'),
            ),
            const SizedBox(height: 8),
            TextButton(onPressed: onDone, child: const Text('Record Another Payment')),
          ],
        ),
      ),
    );
  }
}
