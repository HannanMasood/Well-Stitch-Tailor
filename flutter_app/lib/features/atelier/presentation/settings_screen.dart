import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/constants/app_constants.dart';
import '../../../core/theme/atelier_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/atelier_widgets.dart';
import '../../auth/domain/staff_models.dart';
import '../../auth/presentation/auth_providers.dart';
import '../domain/shop_settings_model.dart';
import 'atelier_providers.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  final _brandCtrl = TextEditingController();
  final _taglineCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _waCtrl = TextEditingController();
  final _addrCtrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _defaultRateCtrl = TextEditingController();
  final _formalRateCtrl = TextEditingController();
  final _weddingRateCtrl = TextEditingController();
  final _extraRateCtrl = TextEditingController();
  final _budgetCtrl = TextEditingController();
  final _footerCtrl = TextEditingController();
  bool _hydrated = false;
  bool _savingShop = false;

  void _hydrate(ShopSettings s) {
    if (_hydrated) return;
    _hydrated = true;
    _brandCtrl.text = s.brandName;
    _taglineCtrl.text = s.tagline;
    _phoneCtrl.text = s.phone;
    _waCtrl.text = s.whatsapp;
    _addrCtrl.text = s.address;
    _cityCtrl.text = s.city;
    _defaultRateCtrl.text = s.defaultStitchingRate.round().toString();
    _formalRateCtrl.text = s.formalStitchingRate.round().toString();
    _weddingRateCtrl.text = s.weddingStitchingRate.round().toString();
    _extraRateCtrl.text = s.extraWorkRate.round().toString();
    _budgetCtrl.text = s.monthlyExpenseBudget.round().toString();
    _footerCtrl.text = s.receiptFooter;
  }

  @override
  void dispose() {
    _brandCtrl.dispose();
    _taglineCtrl.dispose();
    _phoneCtrl.dispose();
    _waCtrl.dispose();
    _addrCtrl.dispose();
    _cityCtrl.dispose();
    _defaultRateCtrl.dispose();
    _formalRateCtrl.dispose();
    _weddingRateCtrl.dispose();
    _extraRateCtrl.dispose();
    _budgetCtrl.dispose();
    _footerCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveShopSettings() async {
    setState(() => _savingShop = true);
    try {
      await ref.read(atelierRepositoryProvider).saveShopSettings(
            ShopSettings(
              brandName: _brandCtrl.text.trim(),
              tagline: _taglineCtrl.text.trim(),
              phone: _phoneCtrl.text.trim(),
              whatsapp: _waCtrl.text.trim(),
              address: _addrCtrl.text.trim(),
              city: _cityCtrl.text.trim(),
              defaultStitchingRate: parseNonNegativePKR(_defaultRateCtrl.text) ?? 2800,
              formalStitchingRate: parseNonNegativePKR(_formalRateCtrl.text) ?? 4200,
              weddingStitchingRate: parseNonNegativePKR(_weddingRateCtrl.text) ?? 8500,
              extraWorkRate: parseNonNegativePKR(_extraRateCtrl.text) ?? 900,
              monthlyExpenseBudget: parseNonNegativePKR(_budgetCtrl.text) ?? 185000,
              receiptFooter: _footerCtrl.text.trim(),
            ),
          );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Shop settings saved.')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => _savingShop = false);
    }
  }

  /// Email-only staff invite sheet (NO manual UID input!).
  void _openInviteStaffSheet() {
    final emailCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    var role = UserRole.staff;
    var saving = false;
    String? error;

    showAtelierSheet<void>(
      context: context,
      title: 'Invite Staff Member',
      subtitle: 'Auto-links Firebase UID on first verified sign-in',
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          Future<void> invite() async {
            final email = normalizeEmail(emailCtrl.text);
            if (!isValidEmail(email)) {
              setModalState(() => error = 'Enter a valid email address.');
              return;
            }
            if (nameCtrl.text.trim().length < 2) {
              setModalState(() => error = 'Enter the staff member\'s full name.');
              return;
            }
            setModalState(() {
              saving = true;
              error = null;
            });
            try {
              final res = await ref.read(atelierRepositoryProvider).inviteOrUpdateStaff(
                    email: email,
                    displayName: nameCtrl.text.trim(),
                    role: role,
                  );
              if (ctx.mounted) {
                Navigator.of(ctx).pop();
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      res.alreadyLinked
                          ? 'Updated ${res.emailKey}.'
                          : 'Invited ${res.emailKey}. Access activates automatically when they sign in.',
                    ),
                  ),
                );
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
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'Full Name *'),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: emailCtrl,
                keyboardType: TextInputType.emailAddress,
                autocorrect: false,
                decoration: const InputDecoration(
                  labelText: 'Email Address *',
                  hintText: 'staff@example.com',
                ),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<UserRole>(
                value: role,
                decoration: const InputDecoration(labelText: 'Shop Role'),
                items: const [
                  DropdownMenuItem(value: UserRole.staff, child: Text('Staff')),
                  DropdownMenuItem(value: UserRole.master, child: Text('Cutting Master')),
                  DropdownMenuItem(value: UserRole.admin, child: Text('Admin')),
                ],
                onChanged: (v) {
                  if (v != null) setModalState(() => role = v);
                },
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: saving ? null : invite,
                child: Text(saving ? 'Saving Invite...' : 'Save Staff Invite'),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(shopSettingsStreamProvider).valueOrNull ?? ShopSettings.defaults;
    _hydrate(settings);
    final session = ref.watch(sessionStateProvider).valueOrNull;
    final isOwnerOrAdmin = session?.isOwnerOrAdmin == true;
    final staffList = ref.watch(staffListStreamProvider).valueOrNull ?? const <StaffMember>[];
    final invites = ref.watch(staffInvitesStreamProvider).valueOrNull ?? const <StaffInvite>[];

    final invitedEmails = invites.map((i) => i.email).toSet();
    final legacyUnmirrored =
        staffList.where((m) => !invitedEmails.contains(m.email)).toList();

    return CustomScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      slivers: [
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
          sliver: SliverToBoxAdapter(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('More & Settings', style: Theme.of(context).textTheme.displayMedium),
                const SizedBox(height: 12),
                // Navigation shortcuts for Measurements & Sales Ledger
                Card(
                  child: Column(
                    children: [
                      ListTile(
                        leading: const Icon(Icons.straighten_rounded, color: AtelierColors.brass),
                        title: const Text('Measurements Library'),
                        subtitle: const Text('Shalwar kameez profiles (in / cm)'),
                        trailing: const Icon(Icons.chevron_right_rounded),
                        onTap: () => context.push('/measurements'),
                      ),
                      const Divider(),
                      ListTile(
                        leading: const Icon(Icons.payments_outlined, color: AtelierColors.forest),
                        title: const Text('Delivery Payment Lookup'),
                        subtitle: const Text('Multi-order settlement & PDF receipts'),
                        trailing: const Icon(Icons.chevron_right_rounded),
                        onTap: () => context.push('/delivery-payment'),
                      ),
                      const Divider(),
                      ListTile(
                        leading: const Icon(Icons.assessment_outlined, color: AtelierColors.charcoal),
                        title: const Text('Sales Ledger & CSV Export'),
                        trailing: const Icon(Icons.chevron_right_rounded),
                        onTap: () => context.push('/sales'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
                if (isOwnerOrAdmin) ...[
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('Staff Access (Email Invites)',
                          style: Theme.of(context).textTheme.titleMedium),
                      ElevatedButton.icon(
                        onPressed: _openInviteStaffSheet,
                        style: ElevatedButton.styleFrom(minimumSize: const Size(0, 36)),
                        icon: const Icon(Icons.person_add_outlined, size: 16),
                        label: const Text('Invite'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (legacyUnmirrored.isNotEmpty)
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AtelierColors.brassTint,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AtelierColors.brass.withValues(alpha: 0.4)),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              '${legacyUnmirrored.length} legacy staff record(s) found. Sync to email-based invite list.',
                              style: const TextStyle(fontSize: 12),
                            ),
                          ),
                          TextButton(
                            onPressed: () async {
                              for (final m in legacyUnmirrored) {
                                await ref
                                    .read(atelierRepositoryProvider)
                                    .migrateLegacyStaffMember(m);
                              }
                            },
                            child: const Text('Sync'),
                          ),
                        ],
                      ),
                    ),
                  if (invites.isEmpty)
                    const Text(
                      'No staff invited yet. Add an email to grant role-based access without UID typing.',
                      style: TextStyle(fontSize: 12.5, color: AtelierColors.mutedInk),
                    )
                  else
                    ...invites.map(
                      (inv) => Container(
                        margin: const EdgeInsets.only(bottom: 8),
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
                                  Text(inv.displayName,
                                      style: const TextStyle(fontWeight: FontWeight.w600)),
                                  Text(inv.email,
                                      style: const TextStyle(
                                          fontSize: 12, color: AtelierColors.mutedInk)),
                                ],
                              ),
                            ),
                            StatusTag(
                              label: '${inv.role.label} · ${inv.status.label}',
                              color: inv.status == StaffStatus.disabled
                                  ? AtelierColors.crimson
                                  : (inv.isLinked ? AtelierColors.forest : AtelierColors.amber),
                              backgroundColor: inv.status == StaffStatus.disabled
                                  ? AtelierColors.crimsonTint
                                  : (inv.isLinked
                                      ? AtelierColors.forestTint
                                      : AtelierColors.amberTint),
                            ),
                            PopupMenuButton<String>(
                              tooltip: 'Manage staff member',
                              icon: const Icon(Icons.more_vert_rounded, size: 20),
                              onSelected: (action) async {
                                final repo = ref.read(atelierRepositoryProvider);
                                if (action == 'toggle') {
                                  await repo.setStaffActiveState(
                                    email: inv.email,
                                    uid: inv.uid,
                                    active: !inv.active,
                                  );
                                } else if (action == 'role_staff') {
                                  await repo.updateStaffRole(
                                    email: inv.email,
                                    uid: inv.uid,
                                    role: UserRole.staff,
                                  );
                                } else if (action == 'role_master') {
                                  await repo.updateStaffRole(
                                    email: inv.email,
                                    uid: inv.uid,
                                    role: UserRole.master,
                                  );
                                } else if (action == 'role_admin') {
                                  await repo.updateStaffRole(
                                    email: inv.email,
                                    uid: inv.uid,
                                    role: UserRole.admin,
                                  );
                                } else if (action == 'remove') {
                                  final ok = await showAtelierConfirmDialog(
                                    context,
                                    title: 'Remove ${inv.displayName}?',
                                    message:
                                        'Removes invite & access for ${inv.email}. They will lose access immediately.',
                                    confirmLabel: 'Remove',
                                    destructive: true,
                                  );
                                  if (ok) {
                                    await repo.removeStaffRecord(
                                      email: inv.email,
                                      uid: inv.uid,
                                    );
                                  }
                                }
                              },
                              itemBuilder: (_) => [
                                PopupMenuItem(
                                  value: 'toggle',
                                  child: Text(inv.active ? 'Pause Access' : 'Reactivate Access'),
                                ),
                                const PopupMenuDivider(),
                                const PopupMenuItem(value: 'role_staff', child: Text('Set Role: Staff')),
                                const PopupMenuItem(
                                  value: 'role_master',
                                  child: Text('Set Role: Cutting Master'),
                                ),
                                const PopupMenuItem(value: 'role_admin', child: Text('Set Role: Admin')),
                                const PopupMenuDivider(),
                                const PopupMenuItem(
                                  value: 'remove',
                                  child: Text(
                                    'Remove Staff',
                                    style: TextStyle(color: AtelierColors.crimson),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  const SizedBox(height: 22),
                  Text('Shop Profile & Default Rates',
                      style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _brandCtrl,
                    decoration: const InputDecoration(labelText: 'Brand Name'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _taglineCtrl,
                    decoration: const InputDecoration(labelText: 'Tagline'),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _phoneCtrl,
                          decoration: const InputDecoration(labelText: 'Phone'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _cityCtrl,
                          decoration: const InputDecoration(labelText: 'City'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _addrCtrl,
                    decoration: const InputDecoration(labelText: 'Shop Address'),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _defaultRateCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Daily Rate (PKR)'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _formalRateCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Formal Rate (PKR)'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _weddingRateCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Wedding Rate (PKR)'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _budgetCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Expense Budget (PKR)'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _footerCtrl,
                    maxLines: 2,
                    decoration: const InputDecoration(labelText: 'Receipt Footer Note'),
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton(
                    onPressed: _savingShop ? null : _saveShopSettings,
                    child: Text(_savingShop ? 'Saving...' : 'Save Shop Settings'),
                  ),
                  const SizedBox(height: 22),
                ],
                // Account & Firebase DB Info
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AtelierColors.linen,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Signed in as ${session?.user?.email ?? ''}',
                          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                      const SizedBox(height: 2),
                      Text(
                        'Role: ${session?.role?.label ?? 'Staff'} · DB: ${AppConstants.firestoreDatabaseId}',
                        style: const TextStyle(fontSize: 11.5, color: AtelierColors.mutedInk),
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton.icon(
                        onPressed: () => ref.read(authRepositoryProvider).signOut(),
                        icon: const Icon(Icons.logout_rounded, size: 17),
                        label: const Text('Sign Out'),
                      ),
                    ],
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
