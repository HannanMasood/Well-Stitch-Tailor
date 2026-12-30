import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/whatsapp_helper.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../domain/customer_models.dart';
import '../domain/shop_settings_model.dart';
import 'atelier_providers.dart';

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  final _searchCtrl = TextEditingController();
  String? _selectedId;

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  void _openCustomerForm({Customer? existing}) {
    final nameCtrl = TextEditingController(text: existing?.name ?? '');
    final phoneCtrl = TextEditingController(text: existing?.phone ?? '');
    final waCtrl = TextEditingController(text: existing?.whatsapp ?? '');
    final cnicCtrl = TextEditingController(text: existing?.cnic ?? '');
    final addrCtrl = TextEditingController(text: existing?.address ?? '');
    final notesCtrl = TextEditingController(text: existing?.notes ?? '');
    var isVip = existing?.isVip ?? false;
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: existing == null ? 'Add Client' : 'Edit Client',
      subtitle: 'Store phone, WhatsApp, and tailoring notes',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          Future<void> save() async {
            final name = nameCtrl.text.trim();
            final phone = phoneCtrl.text.trim();
            if (name.length < 2) {
              setModalState(() => error = 'Enter client name.');
              return;
            }
            if (!isValidPhone(phone)) {
              setModalState(() => error = 'Enter a valid phone number.');
              return;
            }
            setModalState(() {
              saving = true;
              error = null;
            });
            try {
              final repo = ref.read(atelierRepositoryProvider);
              final model = Customer(
                id: existing?.id ?? '',
                name: name,
                phone: phone,
                whatsapp: waCtrl.text.trim().isEmpty ? phone : waCtrl.text.trim(),
                cnic: cnicCtrl.text.trim(),
                address: addrCtrl.text.trim(),
                notes: notesCtrl.text.trim(),
                isVip: isVip,
              );
              if (existing == null) {
                final id = await repo.createCustomer(model);
                if (mounted) setState(() => _selectedId = id);
              } else {
                await repo.updateCustomer(model);
              }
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
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'Full Name *'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Phone Number *'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: waCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'WhatsApp (optional)'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: addrCtrl,
                decoration: const InputDecoration(labelText: 'Address / Area'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: cnicCtrl,
                decoration: const InputDecoration(labelText: 'CNIC (optional)'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Fit / Preference Notes'),
              ),
              const SizedBox(height: 8),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('VIP Client'),
                subtitle: const Text('Highlight priority delivery & bespoke service'),
                value: isVip,
                activeColor: AtelierColors.brass,
                onChanged: (v) => setModalState(() => isVip = v),
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: saving ? null : save,
                child: Text(saving ? 'Saving...' : (existing == null ? 'Save Client' : 'Update Client')),
              ),
            ],
          );
        },
      ),
    );
  }

  void _openFabricIntakeForm(Customer customer) {
    final metersCtrl = TextEditingController(text: '4.5');
    final colorCtrl = TextEditingController();
    final defectCtrl = TextEditingController();
    var fabricType = FabricType.washAndWear;
    var unit = 'meters';
    var photoUrl = '';
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: 'Log Customer Fabric',
      subtitle: customer.name,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          Future<void> save() async {
            final meters = double.tryParse(metersCtrl.text.trim());
            if (meters == null || meters < AppConstants.minFabricMeters || meters > AppConstants.maxFabricMeters) {
              setModalState(() => error = 'Enter length between 0.25 and 200.');
              return;
            }
            if (colorCtrl.text.trim().isEmpty) {
              setModalState(() => error = 'Enter fabric color / shade.');
              return;
            }
            setModalState(() {
              saving = true;
              error = null;
            });
            try {
              await ref.read(atelierRepositoryProvider).createFabricIntake(
                    customer.id,
                    FabricIntake(
                      id: '',
                      customerId: customer.id,
                      fabricType: fabricType,
                      metersReceived: meters,
                      unit: unit,
                      color: colorCtrl.text.trim(),
                      defectNotes: defectCtrl.text.trim(),
                      photoUrl: photoUrl,
                      status: FabricIntakeStatus.inStorage,
                      receivedDate: todayISO(),
                    ),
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
              DropdownButtonFormField<FabricType>(
                value: fabricType,
                decoration: const InputDecoration(labelText: 'Fabric Type'),
                items: FabricType.values
                    .map((f) => DropdownMenuItem(value: f, child: Text(f.label)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setModalState(() => fabricType = v);
                },
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: metersCtrl,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(labelText: 'Length Received'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  SizedBox(
                    width: 120,
                    child: DropdownButtonFormField<String>(
                      value: unit,
                      decoration: const InputDecoration(labelText: 'Unit'),
                      items: const [
                        DropdownMenuItem(value: 'meters', child: Text('Meters')),
                        DropdownMenuItem(value: 'yards', child: Text('Yards')),
                      ],
                      onChanged: (v) {
                        if (v != null) setModalState(() => unit = v);
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(
                controller: colorCtrl,
                decoration: const InputDecoration(labelText: 'Color / Shade *'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: defectCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Defect / Handling Notes'),
              ),
              const SizedBox(height: 12),
              ImageCaptureField(
                label: 'Fabric Photo (auto-compressed)',
                folder: AppConstants.folderFabrics,
                value: photoUrl,
                onChanged: (url) => setModalState(() => photoUrl = url),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : save,
                child: Text(saving ? 'Saving...' : 'Save Fabric Intake'),
              ),
            ],
          );
        },
      ),
    );
  }

  void _openCustomerDetailSheet(Customer customer) {
    final shop = ref.read(shopSettingsStreamProvider).valueOrNull ?? ShopSettings.defaults;
    showAtelierSheet<void>(
      context: context,
      title: customer.name,
      subtitle: customer.phone,
      builder: (_) => _CustomerDetailPanel(
        customer: customer,
        shop: shop,
        onEdit: () {
          Navigator.of(context).pop();
          _openCustomerForm(existing: customer);
        },
        onLogFabric: () => _openFabricIntakeForm(customer),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final customers = ref.watch(customersStreamProvider).valueOrNull?.items ?? const <Customer>[];
    final shop = ref.watch(shopSettingsStreamProvider).valueOrNull ?? ShopSettings.defaults;
    final query = _searchCtrl.text.trim().toLowerCase();

    final filtered = query.isEmpty
        ? customers
        : customers.where((c) {
            return c.name.toLowerCase().contains(query) ||
                c.phone.toLowerCase().contains(query) ||
                c.whatsapp.toLowerCase().contains(query);
          }).toList();

    final isWide = MediaQuery.of(context).size.width >= AppConstants.desktopBreakpoint;
    Customer? selected;
    if (isWide && filtered.isNotEmpty) {
      selected = filtered.firstWhere(
        (c) => c.id == _selectedId,
        orElse: () => filtered.first,
      );
    }

    final listSection = RefreshIndicator(
      color: AtelierColors.brass,
      onRefresh: () async => ref.invalidate(customersStreamProvider),
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 10),
            sliver: SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text('Clients', style: Theme.of(context).textTheme.displayMedium),
                      ),
                      ElevatedButton.icon(
                        onPressed: () => _openCustomerForm(),
                        icon: const Icon(Icons.person_add_alt_1_rounded, size: 17),
                        label: const Text('Add Client'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _searchCtrl,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      hintText: 'Search by client name or phone...',
                      prefixIcon: Icon(Icons.search_rounded, size: 19),
                      isDense: true,
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (filtered.isEmpty)
            const SliverToBoxAdapter(
              child: EmptyStateCard(
                icon: Icons.people_outline_rounded,
                title: 'No Clients Found',
                message: 'Add a client to track measurements, fabrics, and orders.',
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 96),
              sliver: SliverList.separated(
                itemCount: filtered.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final c = filtered[i];
                  final isSelected = isWide && selected?.id == c.id;
                  return Material(
                    color: isSelected ? AtelierColors.brassTint : AtelierColors.cardSurface,
                    borderRadius: BorderRadius.circular(12),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () {
                        if (isWide) {
                          setState(() => _selectedId = c.id);
                        } else {
                          _openCustomerDetailSheet(c);
                        }
                      },
                      child: Container(
                        padding: const EdgeInsets.all(13),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(
                            color: isSelected ? AtelierColors.brass : AtelierColors.parchment,
                          ),
                        ),
                        child: Row(
                          children: [
                            CircleAvatar(
                              radius: 19,
                              backgroundColor:
                                  c.isVip ? AtelierColors.brass : AtelierColors.linen,
                              foregroundColor:
                                  c.isVip ? Colors.white : AtelierColors.charcoal,
                              child: Text(
                                c.name.isNotEmpty ? c.name[0].toUpperCase() : '?',
                                style: const TextStyle(fontWeight: FontWeight.w700),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          c.name,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w600,
                                            fontSize: 14,
                                          ),
                                        ),
                                      ),
                                      if (c.isVip) ...[
                                        const SizedBox(width: 6),
                                        const StatusTag(
                                          label: 'VIP',
                                          color: AtelierColors.brassDark,
                                          backgroundColor: AtelierColors.brassTint,
                                        ),
                                      ],
                                    ],
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${c.phone} · ${c.totalOrders} orders',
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
                                Text(
                                  c.pendingBalance > 0
                                      ? formatPKRCompact(c.pendingBalance)
                                      : 'Settled',
                                  style: AtelierTheme.mono(
                                    fontSize: 12,
                                    color: c.pendingBalance > 0
                                        ? AtelierColors.amber
                                        : AtelierColors.forest,
                                  ),
                                ),
                                const Icon(Icons.chevron_right_rounded,
                                    size: 18, color: AtelierColors.mutedInk),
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

    if (!isWide) return listSection;

    return Row(
      children: [
        Expanded(flex: 5, child: listSection),
        const VerticalDivider(width: 1),
        Expanded(
          flex: 6,
          child: selected == null
              ? const EmptyStateCard(
                  icon: Icons.person_search_outlined,
                  title: 'Select a Client',
                  message: 'View fabric intakes, balances, and measurements.',
                )
              : SingleChildScrollView(
                  padding: const EdgeInsets.all(20),
                  child: _CustomerDetailPanel(
                    customer: selected,
                    shop: shop,
                    onEdit: () => _openCustomerForm(existing: selected),
                    onLogFabric: () => _openFabricIntakeForm(selected!),
                  ),
                ),
        ),
      ],
    );
  }
}

class _CustomerDetailPanel extends ConsumerWidget {
  const _CustomerDetailPanel({
    required this.customer,
    required this.shop,
    required this.onEdit,
    required this.onLogFabric,
  });

  final Customer customer;
  final ShopSettings shop;
  final VoidCallback onEdit;
  final VoidCallback onLogFabric;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final intakesAsync = ref.watch(fabricIntakesStreamProvider(customer.id));
    final intakes = intakesAsync.valueOrNull ?? const <FabricIntake>[];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: KpiTile(
                label: 'Lifetime Spend',
                value: formatPKRCompact(customer.lifetimeSpend),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: KpiTile(
                label: 'Pending Balance',
                value: formatPKRCompact(customer.pendingBalance),
                valueColor: customer.pendingBalance > 0
                    ? AtelierColors.amber
                    : AtelierColors.forest,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ElevatedButton.icon(
              onPressed: () => context.push(
                Uri(path: '/delivery-payment', queryParameters: {'customerId': customer.id})
                    .toString(),
              ),
              icon: const Icon(Icons.payments_outlined, size: 16),
              label: const Text('Collect Payment'),
            ),
            OutlinedButton.icon(
              onPressed: () => context.push(
                Uri(path: '/measurements', queryParameters: {'customerId': customer.id})
                    .toString(),
              ),
              icon: const Icon(Icons.straighten_rounded, size: 16),
              label: const Text('Measurements'),
            ),
            OutlinedButton.icon(
              onPressed: () => WhatsAppHelper.launchWhatsApp(
                customer.effectiveWhatsApp,
                WhatsAppHelper.buildCustomerMessage(customer, shop),
              ),
              icon: const Icon(Icons.chat_outlined, size: 16),
              label: const Text('WhatsApp'),
            ),
            OutlinedButton.icon(
              onPressed: onEdit,
              icon: const Icon(Icons.edit_outlined, size: 16),
              label: const Text('Edit'),
            ),
            IconButton(
              tooltip: 'Delete client',
              onPressed: () async {
                final ok = await showAtelierConfirmDialog(
                  context,
                  title: 'Delete ${customer.name}?',
                  message:
                      'Removes this client profile from the directory. Existing orders remain in the sales ledger.',
                  confirmLabel: 'Delete',
                  destructive: true,
                );
                if (ok) {
                  await ref.read(atelierRepositoryProvider).deleteCustomer(customer.id);
                  if (context.mounted && Navigator.of(context).canPop()) {
                    Navigator.of(context).pop();
                  }
                }
              },
              icon: const Icon(Icons.delete_outline_rounded, size: 19, color: AtelierColors.crimson),
            ),
          ],
        ),
        if (customer.notes.isNotEmpty) ...[
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AtelierColors.linen,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(customer.notes, style: const TextStyle(fontSize: 12.5)),
          ),
        ],
        const SizedBox(height: 18),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text('Fabric Intake Log', style: Theme.of(context).textTheme.titleMedium),
            TextButton.icon(
              onPressed: onLogFabric,
              icon: const Icon(Icons.add_a_photo_outlined, size: 16),
              label: const Text('Log Fabric'),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (intakes.isEmpty)
          const Text(
            'No customer-supplied fabrics logged yet.',
            style: TextStyle(fontSize: 12.5, color: AtelierColors.mutedInk),
          )
        else
          ...intakes.map(
            (intake) => Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(11),
              decoration: BoxDecoration(
                color: AtelierColors.cardSurface,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AtelierColors.parchment),
              ),
              child: Row(
                children: [
                  if (intake.photoUrl.isNotEmpty) ...[
                    ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: Image.network(
                        intake.photoUrl,
                        width: 48,
                        height: 48,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const SizedBox(
                          width: 48,
                          height: 48,
                          child: Icon(Icons.texture_rounded, color: AtelierColors.mutedInk),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${intake.fabricType.label} · ${intake.metersReceived} ${intake.unit}',
                          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                        ),
                        Text(
                          '${intake.color} · ${formatDateShort(intake.receivedDate)}',
                          style: const TextStyle(fontSize: 11.5, color: AtelierColors.mutedInk),
                        ),
                      ],
                    ),
                  ),
                  DropdownButton<FabricIntakeStatus>(
                    value: intake.status,
                    underline: const SizedBox.shrink(),
                    style: const TextStyle(fontSize: 11.5, color: AtelierColors.charcoal),
                    items: FabricIntakeStatus.values
                        .map((s) => DropdownMenuItem(value: s, child: Text(s.label)))
                        .toList(),
                    onChanged: (next) {
                      if (next == null) return;
                      ref.read(atelierRepositoryProvider).updateFabricIntakeStatus(
                            customerId: customer.id,
                            intakeId: intake.id,
                            status: next,
                          );
                    },
                  ),
                  IconButton(
                    tooltip: 'Delete fabric log',
                    onPressed: () async {
                      final ok = await showAtelierConfirmDialog(
                        context,
                        title: 'Delete Fabric Intake?',
                        message:
                            'Remove ${intake.fabricType.label} (${intake.metersReceived} ${intake.unit}) from log?',
                        confirmLabel: 'Delete',
                        destructive: true,
                      );
                      if (ok) {
                        await ref
                            .read(atelierRepositoryProvider)
                            .deleteFabricIntake(customer.id, intake.id);
                      }
                    },
                    icon: const Icon(
                      Icons.delete_outline_rounded,
                      size: 17,
                      color: AtelierColors.mutedInk,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
