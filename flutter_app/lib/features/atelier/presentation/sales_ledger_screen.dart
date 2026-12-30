import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/whatsapp_helper.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../domain/order_models.dart';
import 'atelier_providers.dart';

class SalesLedgerScreen extends ConsumerStatefulWidget {
  const SalesLedgerScreen({super.key});

  @override
  ConsumerState<SalesLedgerScreen> createState() => _SalesLedgerScreenState();
}

class _SalesLedgerScreenState extends ConsumerState<SalesLedgerScreen> {
  final _searchCtrl = TextEditingController();
  PaymentStatus? _payFilter;
  PaymentMethod? _methodFilter;

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final orders = ref.watch(ordersStreamProvider).valueOrNull?.items ?? const <Order>[];
    final q = _searchCtrl.text.trim().toLowerCase();

    final filtered = orders.where((o) {
      if (_payFilter != null && o.paymentStatus != _payFilter) return false;
      if (_methodFilter != null && o.paymentMethod != _methodFilter) return false;
      if (q.isEmpty) return true;
      return o.orderNumber.toLowerCase().contains(q) ||
          o.customerName.toLowerCase().contains(q);
    }).toList();

    final totalBooked = filtered.fold<double>(0, (s, o) => s + o.totalAmount);
    final totalPaid = filtered.fold<double>(0, (s, o) => s + o.advancePaid);
    final totalDue = filtered.fold<double>(0, (s, o) => s + o.remainingBalance);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Sales Ledger'),
        actions: [
          IconButton(
            tooltip: 'Export CSV',
            onPressed: filtered.isEmpty
                ? null
                : () => WhatsAppHelper.shareText(
                      'well-stitch-sales-${todayISO()}.csv',
                      WhatsAppHelper.buildSalesCsv(filtered),
                    ),
            icon: const Icon(Icons.share_outlined),
          ),
        ],
      ),
      body: CustomScrollView(
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
            sliver: SliverToBoxAdapter(
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: KpiTile(label: 'Booked', value: formatPKRCompact(totalBooked)),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: KpiTile(
                          label: 'Collected',
                          value: formatPKRCompact(totalPaid),
                          valueColor: AtelierColors.forest,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: KpiTile(
                          label: 'Due',
                          value: formatPKRCompact(totalDue),
                          valueColor: AtelierColors.amber,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _searchCtrl,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      hintText: 'Search slip or client...',
                      prefixIcon: Icon(Icons.search_rounded, size: 19),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    height: 36,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            label: const Text('All'),
                            selected: _payFilter == null,
                            onSelected: (_) => setState(() => _payFilter = null),
                          ),
                        ),
                        ...PaymentStatus.values.map(
                          (p) => Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: ChoiceChip(
                              label: Text(p.label),
                              selected: _payFilter == p,
                              onSelected: (_) => setState(() => _payFilter = p),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 6),
                  SizedBox(
                    height: 36,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            label: const Text('Any Method'),
                            selected: _methodFilter == null,
                            onSelected: (_) => setState(() => _methodFilter = null),
                          ),
                        ),
                        ...PaymentMethod.values.map(
                          (m) => Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: ChoiceChip(
                              label: Text(m.label),
                              selected: _methodFilter == m,
                              onSelected: (_) => setState(() => _methodFilter = m),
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
                icon: Icons.assessment_outlined,
                title: 'No Matching Sales',
                message: 'Adjust payment filters to inspect historical orders.',
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 36),
              sliver: SliverList.separated(
                itemCount: filtered.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (_, i) {
                  final o = filtered[i];
                  return Container(
                    padding: const EdgeInsets.all(13),
                    decoration: BoxDecoration(
                      color: AtelierColors.cardSurface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AtelierColors.parchment),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${o.orderNumber} · ${o.customerName}',
                                  style: const TextStyle(fontWeight: FontWeight.w600)),
                              Text(
                                '${formatDateShort(o.orderDate)} · ${o.paymentMethod.label} · ${o.category.label}',
                                style: const TextStyle(
                                    fontSize: 11.5, color: AtelierColors.mutedInk),
                              ),
                            ],
                          ),
                        ),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(formatPKR(o.totalAmount), style: AtelierTheme.mono(fontSize: 12.5)),
                            Text(
                              o.remainingBalance > 0
                                  ? 'Due ${formatPKRCompact(o.remainingBalance)}'
                                  : 'Paid',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: o.remainingBalance > 0
                                    ? AtelierColors.amber
                                    : AtelierColors.forest,
                              ),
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
