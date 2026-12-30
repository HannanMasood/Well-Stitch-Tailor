import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/atelier/presentation/customers_screen.dart';
import '../../features/atelier/presentation/dashboard_screen.dart';
import '../../features/atelier/presentation/measurements_screen.dart';
import '../../features/atelier/presentation/orders_screen.dart';
import '../../features/atelier/presentation/sales_ledger_screen.dart';
import '../../features/atelier/presentation/settings_screen.dart';
import '../../features/auth/presentation/auth_providers.dart';
import '../../features/auth/presentation/auth_screen.dart';
import '../../features/auth/presentation/splash_screen.dart';
import '../../features/auth/presentation/unauthorized_screen.dart';
import '../../features/purse/presentation/delivery_payment_screen.dart';
import '../../features/purse/presentation/purse_expenses_screen.dart';
import '../widgets/app_shell.dart';

final _rootNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'root');

final splashCompleteProvider = StateProvider<bool>((ref) => false);

final appRouterProvider = Provider<GoRouter>((ref) {
  final sessionAsync = ref.watch(sessionStateProvider);
  final splashDone = ref.watch(splashCompleteProvider);

  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/splash',
    redirect: (context, state) {
      final path = state.uri.path;

      // Always allow splash to display briefly until initial session check or timeout.
      if (!splashDone) {
        return path == '/splash' ? null : '/splash';
      }

      if (sessionAsync.isLoading) {
        return path == '/splash' ? null : '/splash';
      }

      final session = sessionAsync.valueOrNull;
      final signedIn = session?.user != null;
      final authorized = session?.isAuthorized == true;

      if (!signedIn) {
        return path == '/auth' ? null : '/auth';
      }

      if (!authorized) {
        return path == '/unauthorized' ? null : '/unauthorized';
      }

      if (path == '/splash' || path == '/auth' || path == '/unauthorized') {
        return '/dashboard';
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/splash',
        builder: (_, __) => const SplashScreen(),
      ),
      GoRoute(
        path: '/auth',
        builder: (_, __) => const AuthScreen(),
      ),
      GoRoute(
        path: '/unauthorized',
        builder: (_, __) => const UnauthorizedScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => AppShell(navigationShell: shell),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/dashboard',
                builder: (_, __) => const DashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/customers',
                builder: (_, __) => const CustomersScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/orders',
                builder: (_, __) => const OrdersScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/purse',
                builder: (_, __) => const PurseExpensesScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/settings',
                builder: (_, __) => const SettingsScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        parentNavigatorKey: _rootNavigatorKey,
        path: '/measurements',
        builder: (_, state) => MeasurementsScreen(
          initialCustomerId: state.uri.queryParameters['customerId'],
        ),
      ),
      GoRoute(
        parentNavigatorKey: _rootNavigatorKey,
        path: '/sales',
        builder: (_, __) => const SalesLedgerScreen(),
      ),
      GoRoute(
        parentNavigatorKey: _rootNavigatorKey,
        path: '/delivery-payment',
        builder: (_, state) => DeliveryPaymentScreen(
          initialCustomerId: state.uri.queryParameters['customerId'],
          initialQuery: state.uri.queryParameters['q'],
        ),
      ),
    ],
  );
});
