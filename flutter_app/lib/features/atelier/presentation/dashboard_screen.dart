import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../../purse/domain/expense_purse_models.dart';
import '../domain/order_models.dart';
import 'atelier_providers.dart';

class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  final _searchCtrl = TextEditingController();

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    ref.invalidate(ordersStreamProvider);
    ref.invalidate(customersStreamProvider);
    ref.invalidate(expensesStreamProvider);
    ref.invalidate(purseStreamProvider);
    await Future<void>.delayed(const Duration(milliseconds: 350));
  }

  void _openDeliverySearch() {
    final q = _searchCtrl.text.trim();
    final uri = Uri(
      path: '/delivery-payment',
      queryParameters: q.isEmpty ? null : {'q': q},
    );
    context.push(uri.toString());
  }

  @override
  Widget build(BuildContext context) {
    final orders = ref.watch(ordersStreamProvider).valueOrNull?.items ?? const <Order>[];
    final customers = ref.watch(customersStreamProvider).valueOrNull?.items ?? const [];
    final expenses = ref.watch(expensesStreamProvider).valueOrNull?.items ?? const <Expense>[];
    final purse = ref.watch(purseStreamProvider).valueOrNull?.items ?? PurseState.empty;

    final totalSales = orders.fold<double>(0, (s, o) => s + o.totalAmount);
    final totalCollected = orders.fold<double>(0, (s, o) => s + o.advancePaid);
    final pendingReceivables = orders.fold<double>(0, (s, o) => s + o.remainingBalance);
    final totalExpenses = expenses.fold<double>(0, (s, e) => s + e.amount);
    final netCashflow = totalCollected - totalExpenses;
    final activeOrders =
        orders.where((o) => o.status != OrderStatus.delivered).toList(growable: false);
    final readyCount =
        orders.where((o) => o.status == OrderStatus.readyForPickup).length;

    final dueSoon = [...activeOrders]
      ..sort((a, b) => a.deliveryDate.compareTo(b.deliveryDate));
    final topDueSoon = dueSoon.take(6).toList();

    final screenWidth = MediaQuery.of(context).size.width;
    final crossAxisCount = screenWidth >= 980 ? 3 : 2;

    return RefreshIndicator(
      color: AtelierColors.brass,
      onRefresh: _refresh,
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
                  Text('Atelier Overview', style: Theme.of(context).textTheme.displayMedium),
                  const SizedBox(height: 2),
                  Text(
                    'Daily orders, cash box purse & stitching schedule',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 14),
                  // Fast shop-floor search bar jumping straight to Delivery Payment / lookup
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _searchCtrl,
                          onSubmitted: (_) => _openDeliverySearch(),
                          decoration: const InputDecoration(
                            hintText: 'Search Slip ID, customer name, or WhatsApp...',
                            prefixIcon: Icon(Icons.search_rounded, size: 19),
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      ElevatedButton(
                        onPressed: _openDeliverySearch,
                        style: ElevatedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                        ),
                        child: const Text('Lookup'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  // Live Purse Balance Hero Card
                  _PurseBalanceHero(
                    purse: purse,
                    onTapManage: () => context.go('/purse'),
                    onTapDelivery: () => context.push('/delivery-payment'),
                  ),
                ],
              ),
            ),
          ),
          // 6 KPI tiles
          SliverPadding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            sliver: SliverGrid.count(
              crossAxisCount: crossAxisCount,
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: screenWidth >= 600 ? 1.85 : 1.48,
              children: [
                KpiTile(
                  label: 'Total Booked',
                  value: formatPKRCompact(totalSales),
                  subtitle: '${orders.length} total orders',
                  icon: Icons.checkroom_outlined,
                ),
                KpiTile(
                  label: 'Collected',
                  value: formatPKRCompact(totalCollected),
                  subtitle: 'Advances & deliveries',
                  icon: Icons.south_west_rounded,
                  accentColor: AtelierColors.forest,
                  valueColor: AtelierColors.forest,
                ),
                KpiTile(
                  label: 'Receivables',
                  value: formatPKRCompact(pendingReceivables),
                  subtitle: '${orders.where((o) => o.remainingBalance > 0).length} unpaid slips',
                  icon: Icons.schedule_rounded,
                  accentColor: AtelierColors.amber,
                  valueColor: pendingReceivables > 0 ? AtelierColors.amber : AtelierColors.charcoal,
                ),
                KpiTile(
                  label: 'Expenses',
                  value: formatPKRCompact(totalExpenses),
                  subtitle: '${expenses.length} recorded bills',
                  icon: Icons.north_east_rounded,
                  accentColor: AtelierColors.crimson,
                  valueColor: AtelierColors.crimson,
                ),
                KpiTile(
                  label: 'Net Cashflow',
                  value: formatPKRCompact(netCashflow),
                  subtitle: 'Collected minus bills',
                  icon: Icons.trending_up_rounded,
                  valueColor: netCashflow >= 0 ? AtelierColors.forest : AtelierColors.crimson,
                ),
                KpiTile(
                  label: 'Ready / Clients',
                  value: '$readyCount ready',
                  subtitle: '${customers.length} clients in book',
                  icon: Icons.verified_outlined,
                ),
              ],
            ),
          ),
          // Chart: Collected vs Expenses Bar Chart
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            sliver: SliverToBoxAdapter(
              child: Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AtelierColors.cardSurface,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AtelierColors.parchment),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Financial Pulse', style: Theme.of(context).textTheme.titleMedium),
                        Text('PKR', style: Theme.of(context).textTheme.labelSmall),
                      ],
                    ),
                    const SizedBox(height: 14),
                    SizedBox(
                      height: 180,
                      child: BarChart(
                        BarChartData(
                          alignment: BarChartAlignment.spaceAround,
                          borderData: FlBorderData(show: false),
                          gridData: FlGridData(
                            show: true,
                            drawVerticalLine: false,
                            getDrawingHorizontalLine: (_) => const FlLine(
                              color: AtelierColors.parchment,
                              strokeWidth: 1,
                            ),
                          ),
                          titlesData: FlTitlesData(
                            topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                            rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                            leftTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                reservedSize: 52,
                                getTitlesWidget: (val, _) => Text(
                                  formatPKRCompact(val),
                                  style: const TextStyle(fontSize: 10, color: AtelierColors.mutedInk),
                                ),
                              ),
                            ),
                            bottomTitles: AxisTitles(
                              sideTitles: SideTitles(
                                showTitles: true,
                                getTitlesWidget: (val, _) {
                                  const labels = ['Booked', 'Collected', 'Due', 'Expenses'];
                                  final i = val.toInt();
                                  return Padding(
                                    padding: const EdgeInsets.only(top: 6),
                                    child: Text(
                                      (i >= 0 && i < labels.length) ? labels[i] : '',
                                      style: const TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w600,
                                        color: AtelierColors.mutedInk,
                                      ),
                                    ),
                                  );
                                },
                              ),
                            ),
                          ),
                          barGroups: [
                            _bar(0, totalSales, AtelierColors.charcoal),
                            _bar(1, totalCollected, AtelierColors.forest),
                            _bar(2, pendingReceivables, AtelierColors.amber),
                            _bar(3, totalExpenses, AtelierColors.crimson),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          // Orders Due Soon Header
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            sliver: SliverToBoxAdapter(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Upcoming Deliveries', style: Theme.of(context).textTheme.titleMedium),
                  TextButton(
                    onPressed: () => context.go('/orders'),
                    child: const Text('All Orders'),
                  ),
                ],
              ),
            ),
          ),
          if (topDueSoon.isEmpty)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: 16, vertical: 20),
                child: EmptyStateCard(
                  icon: Icons.checkroom_outlined,
                  title: 'No Active Deliveries',
                  message: 'Create a new order from the Orders tab to track stitching stages.',
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
              sliver: SliverList.separated(
                itemCount: topDueSoon.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final o = topDueSoon[i];
                  final days = daysUntilDelivery(o.deliveryDate);
                  final urgent = days <= 2;
                  return Material(
                    color: AtelierColors.cardSurface,
                    borderRadius: BorderRadius.circular(12),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () => context.push(
                        Uri(path: '/delivery-payment', queryParameters: {'q': o.orderNumber})
                            .toString(),
                      ),
                      child: Container(
                        padding: const EdgeInsets.all(13),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AtelierColors.parchment),
                        ),
                        child: Row(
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
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    '${o.category.label} · ${o.status.label}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AtelierColors.mutedInk,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Column(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                StatusTag(
                                  label: days < 0
                                      ? '${days.abs()}d overdue'
                                      : days == 0
                                          ? 'Due today'
                                          : 'In ${days}d',
                                  color: urgent ? AtelierColors.crimson : AtelierColors.brassDark,
                                  backgroundColor: urgent
                                      ? AtelierColors.crimsonTint
                                      : AtelierColors.brassTint,
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  o.remainingBalance > 0
                                      ? formatPKR(o.remainingBalance)
                                      : 'Paid',
                                  style: AtelierTheme.mono(
                                    fontSize: 11.5,
                                    color: o.remainingBalance > 0
                                        ? AtelierColors.amber
                                        : AtelierColors.forest,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }

  BarChartGroupData _bar(int x, double y, Color color) {
    return BarChartGroupData(
      x: x,
      barRods: [
        BarChartRodData(
          toY: y < 0 ? 0 : y,
          color: color,
          width: 24,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
        ),
      ],
    );
  }
}

class _PurseBalanceHero extends StatelessWidget {
  const _PurseBalanceHero({
    required this.purse,
    required this.onTapManage,
    required this.onTapDelivery,
  });

  final PurseState purse;
  final VoidCallback onTapManage;
  final VoidCallback onTapDelivery;

  @override
  Widget build(BuildContext context) {
    final isNeg = purse.balance < 0;
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AtelierColors.charcoal,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.account_balance_wallet_outlined,
                  color: AtelierColors.brass, size: 18),
              const SizedBox(width: 8),
              const Text(
                'SHOP PURSE · LIVE CASH BOX',
                style: TextStyle(
                  color: AtelierColors.brass,
                  fontSize: 10.5,
                  letterSpacing: 1.2,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const Spacer(),
              TextButton(
                onPressed: onTapManage,
                style: TextButton.styleFrom(
                  foregroundColor: AtelierColors.ivory,
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  minimumSize: Size.zero,
                ),
                child: const Text('Ledger →'),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            formatPKR(purse.balance),
            style: AtelierTheme.mono(
              fontSize: 28,
              fontWeight: FontWeight.w700,
              color: isNeg ? const Color(0xFFFFB4B4) : AtelierColors.ivory,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 16,
            runSpacing: 8,
            alignment: WrapAlignment.spaceBetween,
            children: [
              Text(
                'In: ${formatPKR(purse.totalIn)}',
                style: const TextStyle(color: Color(0xFF9EE0BC), fontSize: 12),
              ),
              Text(
                'Out: ${formatPKR(purse.totalOut)}',
                style: const TextStyle(color: Color(0xFFF5B7B7), fontSize: 12),
              ),
              InkWell(
                onTap: onTapDelivery,
                child: const Text(
                  '+ Collect Delivery',
                  style: TextStyle(
                    color: AtelierColors.brass,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
