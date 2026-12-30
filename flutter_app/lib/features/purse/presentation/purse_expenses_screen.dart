import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../../atelier/domain/order_models.dart';
import '../../atelier/presentation/atelier_providers.dart';
import '../../auth/presentation/auth_providers.dart';
import '../domain/expense_purse_models.dart';

class PurseExpensesScreen extends ConsumerStatefulWidget {
  const PurseExpensesScreen({super.key});

  @override
  ConsumerState<PurseExpensesScreen> createState() => _PurseExpensesScreenState();
}

class _PurseExpensesScreenState extends ConsumerState<PurseExpensesScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabCtrl = TabController(length: 2, vsync: this);
  final _ledgerSearchCtrl = TextEditingController();
  String _directionFilter = 'all'; // 'all' | 'in' | 'out'

  @override
  void dispose() {
    _tabCtrl.dispose();
    _ledgerSearchCtrl.dispose();
    super.dispose();
  }

  void _openAddExpenseSheet() {
    var category = ExpenseCategory.threadsButtons;
    final amtCtrl = TextEditingController();
    final paidByCtrl = TextEditingController(
      text: ref.read(sessionStateProvider).valueOrNull?.displayName ?? 'Shop Cash',
    );
    final dateCtrl = TextEditingController(text: todayISO());
    final notesCtrl = TextEditingController();
    var billPhotoUrl = '';
    final idempotencyKey = generateIdempotencyKey('exp');
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: 'Record Shop Expense',
      subtitle: 'Atomically debits the live shop purse',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          Future<void> submit({bool allowNegative = false}) async {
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
              await ref.read(purseRepositoryProvider).createExpense(
                    expense: Expense(
                      id: '',
                      date: dateCtrl.text.trim().isEmpty ? todayISO() : dateCtrl.text.trim(),
                      category: category,
                      amount: amt,
                      paidBy: paidByCtrl.text.trim().isEmpty ? 'Shop Cash' : paidByCtrl.text.trim(),
                      notes: notesCtrl.text.trim(),
                      billPhotoUrl: billPhotoUrl,
                    ),
                    idempotencyKey: idempotencyKey,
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
                await submit(allowNegative: true);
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
              DropdownButtonFormField<ExpenseCategory>(
                value: category,
                decoration: const InputDecoration(labelText: 'Expense Category'),
                items: ExpenseCategory.values
                    .map((c) => DropdownMenuItem(value: c, child: Text(c.label)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setModalState(() => category = v);
                },
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: amtCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Amount (PKR) *'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: dateCtrl,
                      decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                controller: paidByCtrl,
                decoration: const InputDecoration(labelText: 'Paid By'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Notes / Vendor'),
              ),
              const SizedBox(height: 12),
              ImageCaptureField(
                label: 'Bill / Receipt Photo',
                folder: AppConstants.folderBills,
                value: billPhotoUrl,
                onChanged: (u) => setModalState(() => billPhotoUrl = u),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : () => submit(),
                child: Text(saving ? 'Saving...' : 'Save Expense & Debit Purse'),
              ),
            ],
          );
        },
      ),
    );
  }

  void _openOwnerAdjustmentSheet(PurseState purse) {
    var type = purse.openingBalanceSet
        ? PurseTransactionType.deposit
        : PurseTransactionType.openingBalance;
    var method = PaymentMethod.cash;
    final amtCtrl = TextEditingController();
    final reasonCtrl = TextEditingController();
    final idempotencyKey = generateIdempotencyKey('man');
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: 'Owner Purse Adjustment',
      subtitle: 'Audit-logged movement · Live ${formatPKR(purse.balance)}',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          Future<void> submit({bool allowNegative = false}) async {
            final amt = type == PurseTransactionType.openingBalance ||
                    type == PurseTransactionType.reconciliation
                ? parseNonNegativePKR(amtCtrl.text)
                : parsePositivePKR(amtCtrl.text);
            if (amt == null) {
              setModalState(() => error = 'Enter a valid PKR figure.');
              return;
            }
            if (reasonCtrl.text.trim().length < 3) {
              setModalState(() => error = 'Enter a short reason (min 3 characters).');
              return;
            }
            setModalState(() {
              saving = true;
              error = null;
            });
            try {
              await ref.read(purseRepositoryProvider).recordPurseAdjustment(
                    type: type,
                    amount: amt,
                    paymentMethod: method,
                    date: todayISO(),
                    reason: reasonCtrl.text.trim(),
                    idempotencyKey: idempotencyKey,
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
                await submit(allowNegative: true);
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
              DropdownButtonFormField<PurseTransactionType>(
                value: type,
                decoration: const InputDecoration(labelText: 'Adjustment Type'),
                items: [
                  if (!purse.openingBalanceSet)
                    const DropdownMenuItem(
                      value: PurseTransactionType.openingBalance,
                      child: Text('Set Opening Balance'),
                    ),
                  const DropdownMenuItem(
                    value: PurseTransactionType.deposit,
                    child: Text('Owner Deposit (+)'),
                  ),
                  const DropdownMenuItem(
                    value: PurseTransactionType.withdrawal,
                    child: Text('Owner Withdrawal (-)'),
                  ),
                  const DropdownMenuItem(
                    value: PurseTransactionType.reconciliation,
                    child: Text('Cash Box Reconciliation'),
                  ),
                ],
                onChanged: (v) {
                  if (v != null) setModalState(() => type = v);
                },
              ),
              const SizedBox(height: 12),
              TextField(
                controller: amtCtrl,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: type == PurseTransactionType.reconciliation
                      ? 'Actual Counted Cash (PKR)'
                      : type == PurseTransactionType.openingBalance
                          ? 'Opening Balance (PKR)'
                          : 'Amount (PKR)',
                ),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<PaymentMethod>(
                value: method,
                decoration: const InputDecoration(labelText: 'Method'),
                items: PaymentMethod.values
                    .map((m) => DropdownMenuItem(value: m, child: Text(m.label)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setModalState(() => method = v);
                },
              ),
              const SizedBox(height: 12),
              TextField(
                controller: reasonCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Audit Reason *'),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : () => submit(),
                child: Text(saving ? 'Applying...' : 'Apply Purse Adjustment'),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final purse = ref.watch(purseStreamProvider).valueOrNull?.items ?? PurseState.empty;
    final txs =
        ref.watch(purseTransactionsStreamProvider).valueOrNull?.items ?? const <PurseTransaction>[];
    final expenses = ref.watch(expensesStreamProvider).valueOrNull?.items ?? const <Expense>[];
    final isOwnerOrAdmin = ref.watch(sessionStateProvider).valueOrNull?.isOwnerOrAdmin == true;

    final q = _ledgerSearchCtrl.text.trim().toLowerCase();
    final filteredTxs = txs.where((t) {
      if (_directionFilter != 'all' && t.direction != _directionFilter) return false;
      if (q.isEmpty) return true;
      return t.reference.toLowerCase().contains(q) ||
          t.reason.toLowerCase().contains(q) ||
          t.type.label.toLowerCase().contains(q);
    }).toList();

    // Category spend aggregation for pie chart
    final byCat = <ExpenseCategory, double>{};
    for (final e in expenses) {
      byCat[e.category] = (byCat[e.category] ?? 0) + e.amount;
    }

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AtelierColors.charcoal,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Text(
                      'LIVE SHOP PURSE',
                      style: TextStyle(
                        color: AtelierColors.brass,
                        fontSize: 10.5,
                        letterSpacing: 1.2,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const Spacer(),
                    if (isOwnerOrAdmin)
                      TextButton(
                        onPressed: () => _openOwnerAdjustmentSheet(purse),
                        style: TextButton.styleFrom(
                          foregroundColor: AtelierColors.ivory,
                          minimumSize: Size.zero,
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        ),
                        child: const Text('Adjust'),
                      ),
                  ],
                ),
                Text(
                  formatPKR(purse.balance),
                  style: AtelierTheme.mono(
                    fontSize: 26,
                    color: purse.balance < 0 ? const Color(0xFFFFB4B4) : AtelierColors.ivory,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 10,
                  runSpacing: 8,
                  children: [
                    ElevatedButton.icon(
                      onPressed: _openAddExpenseSheet,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AtelierColors.brass,
                        foregroundColor: Colors.white,
                        minimumSize: const Size(0, 36),
                      ),
                      icon: const Icon(Icons.add_rounded, size: 16),
                      label: const Text('Add Expense'),
                    ),
                    Text(
                      'In ${formatPKRCompact(purse.totalIn)} · Out ${formatPKRCompact(purse.totalOut)}',
                      style: const TextStyle(color: AtelierColors.parchment, fontSize: 12),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        TabBar(
          controller: _tabCtrl,
          labelColor: AtelierColors.charcoal,
          unselectedLabelColor: AtelierColors.mutedInk,
          indicatorColor: AtelierColors.brass,
          tabs: [
            Tab(text: 'Purse Ledger (${txs.length})'),
            Tab(text: 'Expenses (${expenses.length})'),
          ],
        ),
        Expanded(
          child: TabBarView(
            controller: _tabCtrl,
            children: [
              // TAB 1: Immutable Purse Ledger
              RefreshIndicator(
                color: AtelierColors.brass,
                onRefresh: () async => ref.invalidate(purseTransactionsStreamProvider),
                child: CustomScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  slivers: [
                    SliverPadding(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                      sliver: SliverToBoxAdapter(
                        child: Column(
                          children: [
                            TextField(
                              controller: _ledgerSearchCtrl,
                              onChanged: (_) => setState(() {}),
                              decoration: const InputDecoration(
                                hintText: 'Search reference, slip, or reason...',
                                prefixIcon: Icon(Icons.search_rounded, size: 18),
                                isDense: true,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                for (final f in [('all', 'All'), ('in', 'Credits +'), ('out', 'Debits -')])
                                  Padding(
                                    padding: const EdgeInsets.only(right: 6),
                                    child: ChoiceChip(
                                      label: Text(f.$2),
                                      selected: _directionFilter == f.$1,
                                      onSelected: (_) => setState(() => _directionFilter = f.$1),
                                    ),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                    if (filteredTxs.isEmpty)
                      const SliverToBoxAdapter(
                        child: EmptyStateCard(
                          icon: Icons.account_balance_wallet_outlined,
                          title: 'No Ledger Entries',
                          message: 'Every sale, delivery, expense, and adjustment logs here.',
                        ),
                      )
                    else
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                        sliver: SliverList.separated(
                          itemCount: filteredTxs.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 8),
                          itemBuilder: (_, i) {
                            final tx = filteredTxs[i];
                            final color =
                                tx.isCredit ? AtelierColors.forest : AtelierColors.crimson;
                            return Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: AtelierColors.cardSurface,
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(color: AtelierColors.parchment),
                              ),
                              child: Row(
                                children: [
                                  CircleAvatar(
                                    radius: 17,
                                    backgroundColor: tx.isCredit
                                        ? AtelierColors.forestTint
                                        : AtelierColors.crimsonTint,
                                    child: Icon(
                                      tx.isCredit
                                          ? Icons.south_west_rounded
                                          : Icons.north_east_rounded,
                                      size: 16,
                                      color: color,
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          tx.reference,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                              fontWeight: FontWeight.w600, fontSize: 13),
                                        ),
                                        Text(
                                          '${tx.type.label} · ${formatDateShort(tx.date)} · ${tx.paymentMethod.label}',
                                          style: const TextStyle(
                                              fontSize: 11.5, color: AtelierColors.mutedInk),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: [
                                      Text(
                                        '${tx.isCredit ? '+' : '-'}${formatPKRCompact(tx.amount)}',
                                        style: AtelierTheme.mono(fontSize: 12.5, color: color),
                                      ),
                                      Text(
                                        'Bal ${formatPKRCompact(tx.balanceAfter)}',
                                        style: const TextStyle(
                                            fontSize: 10.5, color: AtelierColors.mutedInk),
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
              ),
              // TAB 2: Shop Expenses + Chart
              RefreshIndicator(
                color: AtelierColors.brass,
                onRefresh: () async => ref.invalidate(expensesStreamProvider),
                child: CustomScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  slivers: [
                    if (byCat.isNotEmpty)
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                        sliver: SliverToBoxAdapter(
                          child: Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: AtelierColors.cardSurface,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: AtelierColors.parchment),
                            ),
                            child: SizedBox(
                              height: 150,
                              child: PieChart(
                                PieChartData(
                                  centerSpaceRadius: 34,
                                  sectionsSpace: 2,
                                  sections: [
                                    for (final entry in byCat.entries)
                                      PieChartSectionData(
                                        value: entry.value,
                                        title: '',
                                        radius: 40,
                                        color: _catColor(entry.key),
                                      ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    if (expenses.isEmpty)
                      const SliverToBoxAdapter(
                        child: EmptyStateCard(
                          icon: Icons.receipt_long_outlined,
                          title: 'No Shop Expenses',
                          message: 'Tap Add Expense to record bills and deduct from purse.',
                        ),
                      )
                    else
                      SliverPadding(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
                        sliver: SliverList.separated(
                          itemCount: expenses.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 8),
                          itemBuilder: (ctx, i) {
                            final e = expenses[i];
                            return Container(
                              padding: const EdgeInsets.all(12),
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
                                        Text(e.category.label,
                                            style: const TextStyle(
                                                fontWeight: FontWeight.w600, fontSize: 13.5)),
                                        Text(
                                          '${formatDateShort(e.date)} · ${e.paidBy}${e.notes.isNotEmpty ? ' · ${e.notes}' : ''}',
                                          maxLines: 2,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                              fontSize: 11.5, color: AtelierColors.mutedInk),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Text(
                                    formatPKR(e.amount),
                                    style: AtelierTheme.mono(
                                        fontSize: 12.5, color: AtelierColors.crimson),
                                  ),
                                  IconButton(
                                    tooltip: 'Delete & refund to purse',
                                    onPressed: () async {
                                      final ok = await showAtelierConfirmDialog(
                                        ctx,
                                        title: 'Delete Expense?',
                                        message: e.ledgerEntryId.isNotEmpty
                                            ? '${formatPKR(e.amount)} will be refunded back into the shop purse.'
                                            : 'Remove this historical expense record?',
                                        confirmLabel: 'Delete',
                                        destructive: true,
                                      );
                                      if (ok) {
                                        await ref
                                            .read(purseRepositoryProvider)
                                            .deleteExpense(e.id);
                                      }
                                    },
                                    icon: const Icon(Icons.delete_outline_rounded,
                                        size: 18, color: AtelierColors.mutedInk),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Color _catColor(ExpenseCategory cat) => switch (cat) {
        ExpenseCategory.rent => AtelierColors.charcoal,
        ExpenseCategory.electricity => AtelierColors.amber,
        ExpenseCategory.karigarWages => AtelierColors.brass,
        ExpenseCategory.threadsButtons => AtelierColors.forest,
        ExpenseCategory.packaging => const Color(0xFF5E6A75),
        ExpenseCategory.teaMisc => AtelierColors.crimson,
      };
}
