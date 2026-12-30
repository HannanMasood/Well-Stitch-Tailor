import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../domain/customer_models.dart';
import '../domain/measurement_models.dart';
import 'atelier_providers.dart';

class MeasurementsScreen extends ConsumerStatefulWidget {
  const MeasurementsScreen({super.key, this.initialCustomerId});

  final String? initialCustomerId;

  @override
  ConsumerState<MeasurementsScreen> createState() => _MeasurementsScreenState();
}

class _MeasurementsScreenState extends ConsumerState<MeasurementsScreen> {
  final _searchCtrl = TextEditingController();
  late String? _customerFilterId = widget.initialCustomerId;

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  void _openMeasurementEditor({
    MeasurementProfile? existing,
    bool duplicateAsNewVersion = false,
  }) {
    final customers = ref.read(customersStreamProvider).valueOrNull?.items ?? const <Customer>[];
    if (customers.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Add a customer first before creating measurements.')),
      );
      return;
    }

    var selectedCustomer = existing != null
        ? customers.firstWhere(
            (c) => c.id == existing.customerId,
            orElse: () => customers.first,
          )
        : (_customerFilterId != null
            ? customers.firstWhere(
                (c) => c.id == _customerFilterId,
                orElse: () => customers.first,
              )
            : customers.first);

    var unit = existing?.unit ?? 'in';
    var damanStyle = existing?.kameez.damanStyle ?? 'Straight';
    var shalwarStyle = existing?.shalwar.style ?? 'Shalwar';
    final nextVersion = duplicateAsNewVersion && existing != null
        ? existing.version + 1
        : (existing?.version ?? 1);

    final labelCtrl = TextEditingController(
      text: duplicateAsNewVersion && existing != null
          ? '${existing.label} v$nextVersion'
          : (existing?.label ?? 'Regular Shalwar Kameez'),
    );
    final kLength = TextEditingController(text: existing?.kameez.length ?? '');
    final kChest = TextEditingController(text: existing?.kameez.chest ?? '');
    final kWaist = TextEditingController(text: existing?.kameez.waist ?? '');
    final kHip = TextEditingController(text: existing?.kameez.hip ?? '');
    final kShoulder = TextEditingController(text: existing?.kameez.shoulder ?? '');
    final kSleeve = TextEditingController(text: existing?.kameez.sleeveLength ?? '');
    final kCuff = TextEditingController(text: existing?.kameez.cuff ?? '');
    final kBicep = TextEditingController(text: existing?.kameez.bicep ?? '');
    final kCollar = TextEditingController(text: existing?.kameez.collarBan ?? '');
    final kNeck = TextEditingController(text: existing?.kameez.neckDepth ?? '');
    final sLength = TextEditingController(text: existing?.shalwar.length ?? '');
    final sWaist = TextEditingController(text: existing?.shalwar.waist ?? '');
    final sPaincha = TextEditingController(text: existing?.shalwar.paincha ?? '');
    final sThigh = TextEditingController(text: existing?.shalwar.thigh ?? '');
    final collarNote = TextEditingController(text: existing?.stitchingNotes.collarStyle ?? '');
    final placketNote = TextEditingController(text: existing?.stitchingNotes.placket ?? '');
    final buttonsNote = TextEditingController(text: existing?.stitchingNotes.buttons ?? '');
    final masterNote =
        TextEditingController(text: existing?.stitchingNotes.cuttingMasterNotes ?? '');
    var saving = false;

    void switchUnit(String newUnit, StateSetter setModalState) {
      if (newUnit == unit) return;
      for (final ctrl in [
        kLength,
        kChest,
        kWaist,
        kHip,
        kShoulder,
        kSleeve,
        kCuff,
        kBicep,
        kCollar,
        kNeck,
        sLength,
        sWaist,
        sPaincha,
        sThigh,
      ]) {
        ctrl.text = convertUnitValue(ctrl.text, unit, newUnit);
      }
      setModalState(() => unit = newUnit);
    }

    showAtelierSheet<void>(
      context: context,
      title: existing == null || duplicateAsNewVersion
          ? 'New Measurement Profile'
          : 'Edit Measurements',
      subtitle: 'Version v$nextVersion · auto-converts in ↔ cm',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          Future<void> save() async {
            setModalState(() => saving = true);
            try {
              final model = MeasurementProfile(
                id: duplicateAsNewVersion ? '' : (existing?.id ?? ''),
                customerId: selectedCustomer.id,
                customerName: selectedCustomer.name,
                label: labelCtrl.text.trim().isEmpty
                    ? 'Shalwar Kameez'
                    : labelCtrl.text.trim(),
                version: nextVersion,
                measuredDate: todayISO(),
                unit: unit,
                isActive: true,
                kameez: KameezMeasurements(
                  length: kLength.text.trim(),
                  chest: kChest.text.trim(),
                  waist: kWaist.text.trim(),
                  hip: kHip.text.trim(),
                  shoulder: kShoulder.text.trim(),
                  sleeveLength: kSleeve.text.trim(),
                  cuff: kCuff.text.trim(),
                  bicep: kBicep.text.trim(),
                  collarBan: kCollar.text.trim(),
                  neckDepth: kNeck.text.trim(),
                  damanStyle: damanStyle,
                ),
                shalwar: ShalwarMeasurements(
                  length: sLength.text.trim(),
                  waist: sWaist.text.trim(),
                  paincha: sPaincha.text.trim(),
                  thigh: sThigh.text.trim(),
                  style: shalwarStyle,
                ),
                stitchingNotes: StitchingNotes(
                  collarStyle: collarNote.text.trim(),
                  placket: placketNote.text.trim(),
                  buttons: buttonsNote.text.trim(),
                  cuttingMasterNotes: masterNote.text.trim(),
                ),
              );
              final repo = ref.read(atelierRepositoryProvider);
              if (existing == null || duplicateAsNewVersion) {
                await repo.createMeasurement(model);
              } else {
                await repo.updateMeasurement(model);
              }
              if (ctx.mounted) Navigator.of(ctx).pop();
            } catch (e) {
              if (ctx.mounted) {
                ScaffoldMessenger.of(ctx).showSnackBar(
                  SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
                );
              }
              setModalState(() => saving = false);
            }
          }

          Widget numPair(String l1, TextEditingController c1, String l2, TextEditingController c2) {
            return Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: c1,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    decoration: InputDecoration(labelText: '$l1 ($unit)', isDense: true),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: c2,
                    keyboardType: const TextInputType.numberWithOptions(decimal: true),
                    decoration: InputDecoration(labelText: '$l2 ($unit)', isDense: true),
                  ),
                ),
              ],
            );
          }

          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DropdownButtonFormField<Customer>(
                value: selectedCustomer,
                decoration: const InputDecoration(labelText: 'Client'),
                items: customers
                    .map((c) => DropdownMenuItem(value: c, child: Text(c.name)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setModalState(() => selectedCustomer = v);
                },
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: labelCtrl,
                      decoration: const InputDecoration(labelText: 'Profile Label', isDense: true),
                    ),
                  ),
                  const SizedBox(width: 10),
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: 'in', label: Text('in')),
                      ButtonSegment(value: 'cm', label: Text('cm')),
                    ],
                    selected: {unit},
                    onSelectionChanged: (sel) => switchUnit(sel.first, setModalState),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              const Text('KAMEEZ MEASUREMENTS',
                  style: TextStyle(
                      fontSize: 11, fontWeight: FontWeight.w700, color: AtelierColors.brassDark)),
              const SizedBox(height: 8),
              numPair('Length', kLength, 'Chest', kChest),
              const SizedBox(height: 8),
              numPair('Waist', kWaist, 'Hip', kHip),
              const SizedBox(height: 8),
              numPair('Shoulder', kShoulder, 'Sleeve', kSleeve),
              const SizedBox(height: 8),
              numPair('Cuff', kCuff, 'Bicep', kBicep),
              const SizedBox(height: 8),
              numPair('Collar/Ban', kCollar, 'Neck Depth', kNeck),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: damanStyle,
                decoration: const InputDecoration(labelText: 'Daman Style', isDense: true),
                items: const [
                  DropdownMenuItem(value: 'Straight', child: Text('Straight')),
                  DropdownMenuItem(value: 'Round', child: Text('Round')),
                  DropdownMenuItem(value: 'Chauk', child: Text('Chauk')),
                ],
                onChanged: (v) {
                  if (v != null) setModalState(() => damanStyle = v);
                },
              ),
              const SizedBox(height: 14),
              const Text('SHALWAR / TROUSER',
                  style: TextStyle(
                      fontSize: 11, fontWeight: FontWeight.w700, color: AtelierColors.brassDark)),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: shalwarStyle,
                decoration: const InputDecoration(labelText: 'Bottom Style', isDense: true),
                items: const [
                  DropdownMenuItem(value: 'Shalwar', child: Text('Shalwar')),
                  DropdownMenuItem(value: 'Trouser', child: Text('Trouser')),
                  DropdownMenuItem(value: 'Pajama', child: Text('Pajama')),
                ],
                onChanged: (v) {
                  if (v != null) setModalState(() => shalwarStyle = v);
                },
              ),
              const SizedBox(height: 8),
              numPair('Length', sLength, 'Waist', sWaist),
              const SizedBox(height: 8),
              numPair('Paincha', sPaincha, 'Thigh', sThigh),
              const SizedBox(height: 14),
              const Text('STITCHING NOTES',
                  style: TextStyle(
                      fontSize: 11, fontWeight: FontWeight.w700, color: AtelierColors.brassDark)),
              const SizedBox(height: 8),
              TextField(
                controller: collarNote,
                decoration: const InputDecoration(labelText: 'Collar / Ban Style', isDense: true),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: placketNote,
                decoration: const InputDecoration(labelText: 'Placket / Pati', isDense: true),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: buttonsNote,
                decoration: const InputDecoration(labelText: 'Buttons / Piping', isDense: true),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: masterNote,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'Cutting Master Notes', isDense: true),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : save,
                child: Text(saving ? 'Saving...' : 'Save Measurement Profile'),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final profiles =
        ref.watch(measurementsStreamProvider).valueOrNull?.items ?? const <MeasurementProfile>[];
    final q = _searchCtrl.text.trim().toLowerCase();

    final filtered = profiles.where((p) {
      if (_customerFilterId != null && p.customerId != _customerFilterId) return false;
      if (q.isEmpty) return true;
      return p.customerName.toLowerCase().contains(q) || p.label.toLowerCase().contains(q);
    }).toList();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Measurements'),
        actions: [
          if (_customerFilterId != null)
            TextButton(
              onPressed: () => setState(() => _customerFilterId = null),
              child: const Text('Show All'),
            ),
          IconButton(
            tooltip: 'New Profile',
            onPressed: () => _openMeasurementEditor(),
            icon: const Icon(Icons.add_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AtelierColors.brass,
        onRefresh: () async => ref.invalidate(measurementsStreamProvider),
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              sliver: SliverToBoxAdapter(
                child: TextField(
                  controller: _searchCtrl,
                  onChanged: (_) => setState(() {}),
                  decoration: const InputDecoration(
                    hintText: 'Filter by client name or profile label...',
                    prefixIcon: Icon(Icons.search_rounded, size: 19),
                    isDense: true,
                  ),
                ),
              ),
            ),
            if (filtered.isEmpty)
              const SliverToBoxAdapter(
                child: EmptyStateCard(
                  icon: Icons.straighten_rounded,
                  title: 'No Measurements Saved',
                  message: 'Create a versioned shalwar kameez measurement card for any client.',
                ),
              )
            else
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 6, 16, 36),
                sliver: SliverList.separated(
                  itemCount: filtered.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final m = filtered[i];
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
                                      '${m.customerName} — ${m.label}',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 14,
                                      ),
                                    ),
                                    Text(
                                      'Measured ${formatDateShort(m.measuredDate)}',
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        color: AtelierColors.mutedInk,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              StatusTag(
                                label: 'v${m.version} · ${m.unit}',
                                color: AtelierColors.brassDark,
                                backgroundColor: AtelierColors.brassTint,
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 12,
                            runSpacing: 6,
                            children: [
                              _chip('K-Len', m.kameez.length, m.unit),
                              _chip('Chest', m.kameez.chest, m.unit),
                              _chip('Shoulder', m.kameez.shoulder, m.unit),
                              _chip('Sleeve', m.kameez.sleeveLength, m.unit),
                              _chip('Collar', m.kameez.collarBan, m.unit),
                              _chip('${m.shalwar.style} L', m.shalwar.length, m.unit),
                              _chip('Paincha', m.shalwar.paincha, m.unit),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              TextButton.icon(
                                onPressed: () => _openMeasurementEditor(
                                  existing: m,
                                  duplicateAsNewVersion: true,
                                ),
                                icon: const Icon(Icons.copy_rounded, size: 15),
                                label: const Text('New Version'),
                              ),
                              const SizedBox(width: 6),
                              OutlinedButton.icon(
                                onPressed: () => _openMeasurementEditor(existing: m),
                                icon: const Icon(Icons.edit_outlined, size: 15),
                                label: const Text('Edit'),
                              ),
                              const SizedBox(width: 4),
                              IconButton(
                                tooltip: 'Delete profile',
                                onPressed: () async {
                                  final ok = await showAtelierConfirmDialog(
                                    context,
                                    title: 'Delete ${m.label}?',
                                    message: 'Remove this measurement version (v${m.version}) for ${m.customerName}?',
                                    confirmLabel: 'Delete',
                                    destructive: true,
                                  );
                                  if (ok) {
                                    await ref.read(atelierRepositoryProvider).deleteMeasurement(m.id);
                                  }
                                },
                                icon: const Icon(
                                  Icons.delete_outline_rounded,
                                  size: 18,
                                  color: AtelierColors.crimson,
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
      ),
    );
  }

  Widget _chip(String label, String value, String unit) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(
        color: AtelierColors.linen,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        '$label: ${value.isEmpty ? '—' : '$value $unit'}',
        style: AtelierTheme.mono(fontSize: 11.5),
      ),
    );
  }
}
