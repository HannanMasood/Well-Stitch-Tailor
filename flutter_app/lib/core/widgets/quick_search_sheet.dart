import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/atelier/domain/customer_models.dart';
import '../../features/atelier/domain/order_models.dart';
import '../../features/atelier/presentation/atelier_providers.dart';
import '../theme/atelier_theme.dart';
import '../utils/formatters.dart';
import 'atelier_widgets.dart';

/// Fast shop-floor search sheet across Slip/Order ID, customer name, and WhatsApp/phone.
Future<void> showQuickSearchSheet(BuildContext context) {
  return showAtelierSheet<void>(
    context: context,
    title: 'Quick Shop Search',
    subtitle: 'Jump to any slip, client, or delivery balance',
    builder: (_) => const _QuickSearchBody(),
  );
}

class _QuickSearchBody extends ConsumerStatefulWidget {
  const _QuickSearchBody();

  @override
  ConsumerState<_QuickSearchBody> createState() => _QuickSearchBodyState();
}

class _QuickSearchBodyState extends ConsumerState<_QuickSearchBody> {
  final _ctrl = TextEditingController();

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final orders = ref.watch(ordersStreamProvider).valueOrNull?.items ?? const <Order>[];
    final customers = ref.watch(customersStreamProvider).valueOrNull?.items ?? const <Customer>[];
    final q = _ctrl.text.trim().toLowerCase();

    final matchedOrders = q.isEmpty
        ? orders.take(5).toList()
        : orders
            .where((o) =>
                o.orderNumber.toLowerCase().contains(q) ||
                o.customerName.toLowerCase().contains(q) ||
                o.customerPhone.toLowerCase().contains(q))
            .take(8)
            .toList();

    final matchedClients = q.isEmpty
        ? customers.take(4).toList()
        : customers
            .where((c) =>
                c.name.toLowerCase().contains(q) ||
                c.phone.toLowerCase().contains(q) ||
                c.whatsapp.toLowerCase().contains(q))
            .take(6)
            .toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          controller: _ctrl,
          autofocus: true,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
            hintText: 'Slip ID (WST-...), name, or WhatsApp number...',
            prefixIcon: Icon(Icons.search_rounded, size: 19),
          ),
        ),
        const SizedBox(height: 14),
        Text(
          'MATCHING ORDERS (${matchedOrders.length})',
          style: const TextStyle(
            fontSize: 10.5,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.9,
            color: AtelierColors.brassDark,
          ),
        ),
        const SizedBox(height: 6),
        if (matchedOrders.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 8),
            child: Text('No matching orders.', style: TextStyle(color: AtelierColors.mutedInk)),
          )
        else
          ...matchedOrders.map(
            (o) => ListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.checkroom_outlined, color: AtelierColors.brass),
              title: Text('${o.orderNumber} · ${o.customerName}',
                  style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text('${o.status.label} · Due ${formatDateShort(o.deliveryDate)}'),
              trailing: Text(
                o.remainingBalance > 0 ? formatPKRCompact(o.remainingBalance) : 'Paid',
                style: AtelierTheme.mono(
                  fontSize: 12,
                  color: o.remainingBalance > 0 ? AtelierColors.amber : AtelierColors.forest,
                ),
              ),
              onTap: () {
                Navigator.of(context).pop();
                context.push(
                  Uri(path: '/delivery-payment', queryParameters: {'q': o.orderNumber}).toString(),
                );
              },
            ),
          ),
        const Divider(height: 20),
        Text(
          'MATCHING CLIENTS (${matchedClients.length})',
          style: const TextStyle(
            fontSize: 10.5,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.9,
            color: AtelierColors.brassDark,
          ),
        ),
        const SizedBox(height: 6),
        if (matchedClients.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 8),
            child: Text('No matching clients.', style: TextStyle(color: AtelierColors.mutedInk)),
          )
        else
          ...matchedClients.map(
            (c) => ListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.person_outline_rounded, color: AtelierColors.charcoal),
              title: Text(c.name, style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text('${c.phone} · ${c.totalOrders} orders'),
              trailing: Text(
                c.pendingBalance > 0 ? formatPKRCompact(c.pendingBalance) : 'Settled',
                style: AtelierTheme.mono(
                  fontSize: 12,
                  color: c.pendingBalance > 0 ? AtelierColors.amber : AtelierColors.forest,
                ),
              ),
              onTap: () {
                Navigator.of(context).pop();
                context.push(
                  Uri(path: '/delivery-payment', queryParameters: {'customerId': c.id}).toString(),
                );
              },
            ),
          ),
      ],
    );
  }
}
