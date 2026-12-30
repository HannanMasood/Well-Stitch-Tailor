import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/atelier/presentation/atelier_providers.dart';
import '../../features/auth/presentation/auth_providers.dart';
import '../constants/app_constants.dart';
import '../theme/atelier_theme.dart';
import 'atelier_widgets.dart';
import 'quick_search_sheet.dart';

/// Responsive shell:
/// - Tablet/Desktop (>=840dp): Persistent charcoal left rail + main viewport
/// - Phone (<840dp): Top branded AppBar + Bottom NavigationBar + quick FAB sheet
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  void _openQuickActions(BuildContext context) {
    showAtelierSheet<void>(
      context: context,
      title: 'Quick Shop Action',
      subtitle: 'Single-thumb shop-floor shortcuts',
      builder: (ctx) => Column(
        children: [
          ListTile(
            leading: const CircleAvatar(
              backgroundColor: AtelierColors.brassTint,
              child: Icon(Icons.add_shopping_cart_rounded, color: AtelierColors.brassDark),
            ),
            title: const Text('New Tailoring Order'),
            subtitle: const Text('Create suit order with measurements & advance'),
            onTap: () {
              Navigator.of(ctx).pop();
              context.go('/orders');
            },
          ),
          const Divider(),
          ListTile(
            leading: const CircleAvatar(
              backgroundColor: AtelierColors.forestTint,
              child: Icon(Icons.payments_outlined, color: AtelierColors.forest),
            ),
            title: const Text('Collect Delivery Payment'),
            subtitle: const Text('Lookup customer, settle multi-order balance & print slip'),
            onTap: () {
              Navigator.of(ctx).pop();
              context.push('/delivery-payment');
            },
          ),
          const Divider(),
          ListTile(
            leading: const CircleAvatar(
              backgroundColor: AtelierColors.crimsonTint,
              child: Icon(Icons.receipt_long_outlined, color: AtelierColors.crimson),
            ),
            title: const Text('Purse & Add Expense'),
            subtitle: const Text('Record shop expense or view cash box ledger'),
            onTap: () {
              Navigator.of(ctx).pop();
              context.go('/purse');
            },
          ),
          const Divider(),
          ListTile(
            leading: const CircleAvatar(
              backgroundColor: AtelierColors.linen,
              child: Icon(Icons.straighten_rounded, color: AtelierColors.charcoal),
            ),
            title: const Text('Measurements Library'),
            subtitle: const Text('Shalwar kameez profiles (in / cm)'),
            onTap: () {
              Navigator.of(ctx).pop();
              context.push('/measurements');
            },
          ),
          const Divider(),
          ListTile(
            leading: const CircleAvatar(
              backgroundColor: AtelierColors.linen,
              child: Icon(Icons.assessment_outlined, color: AtelierColors.charcoal),
            ),
            title: const Text('Sales Ledger & CSV'),
            subtitle: const Text('Filter sales history and export report'),
            onTap: () {
              Navigator.of(ctx).pop();
              context.push('/sales');
            },
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isOffline = ref.watch(isOfflineProvider).valueOrNull ?? false;
    final hasPending = ref.watch(hasPendingWritesProvider);
    final session = ref.watch(sessionStateProvider).valueOrNull;
    final isDesktop = MediaQuery.of(context).size.width >= AppConstants.desktopBreakpoint;

    void onDestinationSelected(int index) {
      navigationShell.goBranch(
        index,
        initialLocation: index == navigationShell.currentIndex,
      );
    }

    if (isDesktop) {
      return Scaffold(
        body: Row(
          children: [
            Container(
              width: 228,
              color: AtelierColors.charcoal,
              child: SafeArea(
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 18, 16, 16),
                      child: Row(
                        children: [
                          Container(
                            width: 40,
                            height: 40,
                            padding: const EdgeInsets.all(3),
                            decoration: BoxDecoration(
                              color: AtelierColors.ivory,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const BrandLogo(size: 34, showBackdrop: false),
                          ),
                          const SizedBox(width: 10),
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Well Stitch',
                                  style: TextStyle(
                                    color: AtelierColors.ivory,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 15,
                                  ),
                                ),
                                Text(
                                  'ATELIER LEDGER',
                                  style: TextStyle(
                                    color: AtelierColors.brass,
                                    fontSize: 9.5,
                                    letterSpacing: 1.2,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Divider(color: Color(0xFF33302B)),
                    const SizedBox(height: 8),
                    _RailItem(
                      icon: Icons.dashboard_outlined,
                      label: 'Dashboard',
                      selected: navigationShell.currentIndex == 0,
                      onTap: () => onDestinationSelected(0),
                    ),
                    _RailItem(
                      icon: Icons.people_outline_rounded,
                      label: 'Customers',
                      selected: navigationShell.currentIndex == 1,
                      onTap: () => onDestinationSelected(1),
                    ),
                    _RailItem(
                      icon: Icons.checkroom_outlined,
                      label: 'Orders',
                      selected: navigationShell.currentIndex == 2,
                      onTap: () => onDestinationSelected(2),
                    ),
                    _RailItem(
                      icon: Icons.account_balance_wallet_outlined,
                      label: 'Purse & Expenses',
                      selected: navigationShell.currentIndex == 3,
                      onTap: () => onDestinationSelected(3),
                    ),
                    _RailItem(
                      icon: Icons.settings_outlined,
                      label: 'Settings',
                      selected: navigationShell.currentIndex == 4,
                      onTap: () => onDestinationSelected(4),
                    ),
                    const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      child: Divider(color: Color(0xFF33302B)),
                    ),
                    _RailItem(
                      icon: Icons.straighten_rounded,
                      label: 'Measurements',
                      selected: false,
                      onTap: () => context.push('/measurements'),
                    ),
                    _RailItem(
                      icon: Icons.payments_outlined,
                      label: 'Delivery Payment',
                      selected: false,
                      onTap: () => context.push('/delivery-payment'),
                    ),
                    _RailItem(
                      icon: Icons.assessment_outlined,
                      label: 'Sales Ledger',
                      selected: false,
                      onTap: () => context.push('/sales'),
                    ),
                    _RailItem(
                      icon: Icons.search_rounded,
                      label: 'Quick Search',
                      selected: false,
                      onTap: () => showQuickSearchSheet(context),
                    ),
                    const Spacer(),
                    Padding(
                      padding: const EdgeInsets.all(14),
                      child: Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AtelierColors.charcoalSoft,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    session?.displayName ?? 'Atelier User',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: AtelierColors.ivory,
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  Text(
                                    session?.role?.label.toUpperCase() ?? 'STAFF',
                                    style: const TextStyle(
                                      color: AtelierColors.brass,
                                      fontSize: 10,
                                      letterSpacing: 0.8,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              tooltip: 'Sign out',
                              onPressed: () => ref.read(authRepositoryProvider).signOut(),
                              icon: const Icon(Icons.logout_rounded,
                                  color: AtelierColors.parchment, size: 18),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: Column(
                children: [
                  OfflineSyncBanner(isOffline: isOffline, hasPendingWrites: hasPending),
                  Expanded(child: navigationShell),
                ],
              ),
            ),
          ],
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 14,
        title: Row(
          children: [
            const BrandLogo(size: 32, showBackdrop: true, borderRadius: 8),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                AppConstants.brandName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Quick Search',
            onPressed: () => showQuickSearchSheet(context),
            icon: const Icon(Icons.search_rounded),
          ),
          IconButton(
            tooltip: 'Delivery Payment Lookup',
            onPressed: () => context.push('/delivery-payment'),
            icon: const Icon(Icons.payments_outlined),
          ),
          IconButton(
            tooltip: 'Quick Actions',
            onPressed: () => _openQuickActions(context),
            icon: const Icon(Icons.apps_rounded),
          ),
        ],
      ),
      body: Column(
        children: [
          OfflineSyncBanner(isOffline: isOffline, hasPendingWrites: hasPending),
          Expanded(child: navigationShell),
        ],
      ),
      floatingActionButton: FloatingActionButton.small(
        onPressed: () => _openQuickActions(context),
        backgroundColor: AtelierColors.charcoal,
        foregroundColor: AtelierColors.ivory,
        tooltip: 'Quick Action',
        child: const Icon(Icons.add_rounded),
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: AtelierColors.parchment)),
        ),
        child: SafeArea(
          top: false,
          child: NavigationBar(
            selectedIndex: navigationShell.currentIndex,
            onDestinationSelected: onDestinationSelected,
            destinations: const [
              NavigationDestination(
                icon: Icon(Icons.dashboard_outlined),
                selectedIcon: Icon(Icons.dashboard_rounded),
                label: 'Home',
              ),
              NavigationDestination(
                icon: Icon(Icons.people_outline_rounded),
                selectedIcon: Icon(Icons.people_rounded),
                label: 'Clients',
              ),
              NavigationDestination(
                icon: Icon(Icons.checkroom_outlined),
                selectedIcon: Icon(Icons.checkroom_rounded),
                label: 'Orders',
              ),
              NavigationDestination(
                icon: Icon(Icons.account_balance_wallet_outlined),
                selectedIcon: Icon(Icons.account_balance_wallet_rounded),
                label: 'Purse',
              ),
              NavigationDestination(
                icon: Icon(Icons.settings_outlined),
                selectedIcon: Icon(Icons.settings_rounded),
                label: 'More',
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RailItem extends StatelessWidget {
  const _RailItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
      child: Material(
        color: selected ? AtelierColors.charcoalSoft : Colors.transparent,
        borderRadius: BorderRadius.circular(10),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
            child: Row(
              children: [
                Icon(
                  icon,
                  size: 19,
                  color: selected ? AtelierColors.brass : AtelierColors.parchment,
                ),
                const SizedBox(width: 11),
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    color: selected ? AtelierColors.ivory : AtelierColors.parchment,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
