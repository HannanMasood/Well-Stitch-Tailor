import { useEffect, useState, useCallback } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  formatReadableError,
  testFirestoreConnection,
} from './lib/firebase';
import { DEFAULT_SHOP_SETTINGS } from './lib/format';
import { seedAtelierStarterData } from './lib/seedData';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { useViewportKeyboard } from './hooks/useViewportKeyboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SplashScreen } from './components/SplashScreen';
import { AuthScreen, UnauthorizedScreen } from './components/AuthScreen';
import { AppShell } from './components/AppShell';
import { QuickSearchModal } from './components/QuickSearchModal';
import { DashboardView } from './components/DashboardView';
import { OrdersView } from './components/OrdersView';
import { CustomersView } from './components/CustomersView';
import { MeasurementsView } from './components/MeasurementsView';
import { SalesLedgerView } from './components/SalesLedgerView';
import { ExpensesView } from './components/ExpensesView';
import { SettingsView } from './components/SettingsView';
import { PrintableSlipModal } from './components/PrintableSlipModal';
import { DeliveryPaymentModal } from './components/DeliveryPaymentModal';
import type {
  AppRoute,
  Customer,
  MeasurementProfile,
  Order,
  Expense,
  ShopSettings,
  StaffMember,
  StaffInvite,
  PurseState,
  PurseTransaction,
} from './types';

function AtelierWorkspace() {
  const {
    user,
    authReady,
    isAuthorizedTeam,
    isOwner,
    justLinkedNotice,
    clearJustLinkedNotice,
  } = useAuth();
  const { showToast } = useToast();

  const [route, setRoute] = useState<AppRoute>('dashboard');
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [route]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [measurements, setMeasurements] = useState<MeasurementProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [purse, setPurse] = useState<PurseState | null>(null);
  const [purseTransactions, setPurseTransactions] = useState<PurseTransaction[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [shop, setShop] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
  const [configReady, setConfigReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);

  // Track real Firestore offline cache & queued local writes
  const [pendingMap, setPendingMap] = useState<Record<string, boolean>>({});
  const [cacheMap, setCacheMap] = useState<Record<string, boolean>>({});

  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [showNewExpenseModal, setShowNewExpenseModal] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [deliveryCustomerId, setDeliveryCustomerId] = useState<string | undefined>();
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [slipOrder, setSlipOrder] = useState<Order | null>(null);
  const [preselectedCustomerId, setPreselectedCustomerId] = useState<string | undefined>();

  const updateMeta = useCallback((key: string, hasPending: boolean, fromCache: boolean) => {
    setPendingMap((prev) => (prev[key] === hasPending ? prev : { ...prev, [key]: hasPending }));
    setCacheMap((prev) => (prev[key] === fromCache ? prev : { ...prev, [key]: fromCache }));
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isAuthorizedTeam) {
      setDataLoading(false);
      if (authReady) setConfigReady(true);
      return;
    }

    setConfigReady(false);
    setDataLoading(true);
    let loaded = 0;
    const seen = new Set<string>();
    const markLoaded = (key: string) => {
      if (!seen.has(key)) {
        seen.add(key);
        loaded += 1;
        if (loaded >= 3) setDataLoading(false);
      }
    };

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'customers'), orderBy('name', 'asc'), limit(150)),
        { includeMetadataChanges: true },
        (snap) => {
          setCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Customer));
          updateMeta('customers', snap.metadata.hasPendingWrites, snap.metadata.fromCache);
          markLoaded('customers');
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'customers');
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'measurements'), orderBy('measuredDate', 'desc'), limit(200)),
        { includeMetadataChanges: true },
        (snap) => {
          setMeasurements(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as MeasurementProfile));
          updateMeta('measurements', snap.metadata.hasPendingWrites, snap.metadata.fromCache);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'measurements'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'orders'), orderBy('orderDate', 'desc'), limit(200)),
        { includeMetadataChanges: true },
        (snap) => {
          setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Order));
          updateMeta('orders', snap.metadata.hasPendingWrites, snap.metadata.fromCache);
          markLoaded('orders');
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'orders');
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'expenses'), orderBy('date', 'desc'), limit(200)),
        { includeMetadataChanges: true },
        (snap) => {
          setExpenses(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Expense));
          updateMeta('expenses', snap.metadata.hasPendingWrites, snap.metadata.fromCache);
          markLoaded('expenses');
        },
        (error) => {
          setDataLoading(false);
          handleFirestoreError(error, OperationType.LIST, 'expenses');
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'shop'),
        (snap) => {
          if (snap.exists()) {
            setShop({ ...DEFAULT_SHOP_SETTINGS, ...(snap.data() as Partial<ShopSettings>) });
          }
          setConfigReady(true);
        },
        (error) => {
          setConfigReady(true);
          showToast(formatReadableError(error), 'error');
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'purse', 'main'),
        { includeMetadataChanges: true },
        (snap) => {
          if (snap.exists()) {
            setPurse(snap.data() as PurseState);
          } else {
            setPurse(null);
          }
          updateMeta('purse', snap.metadata.hasPendingWrites, snap.metadata.fromCache);
        },
        (error) => {
          showToast(formatReadableError(error), 'error');
        },
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'purse_transactions'), orderBy('createdAt', 'desc'), limit(200)),
        { includeMetadataChanges: true },
        (snap) => {
          setPurseTransactions(
            snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PurseTransaction),
          );
          updateMeta('purse_transactions', snap.metadata.hasPendingWrites, snap.metadata.fromCache);
        },
        (error) => {
          // Non-fatal fallback for brand-new databases or transient index errors
          console.error('Purse ledger stream error:', error);
          showToast('Purse history could not load right now. Pull to refresh.', 'error');
        },
      ),
    );

    if (isOwner) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'staff'), limit(50)),
          (snap) => {
            setStaff(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StaffMember));
          },
          (error) => handleFirestoreError(error, OperationType.LIST, 'staff'),
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'staff_invites'), limit(100)),
          (snap) => {
            setStaffInvites(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StaffInvite));
          },
          (error) => {
            console.error('Staff invites stream error:', error);
            showToast(formatReadableError(error), 'error');
          },
        ),
      );
    } else {
      setStaff([]);
      setStaffInvites([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isAuthorizedTeam, isOwner, updateMeta, showToast]);

  useEffect(() => {
    if (justLinkedNotice) {
      showToast(justLinkedNotice, 'success');
      clearJustLinkedNotice();
    }
  }, [justLinkedNotice, showToast, clearJustLinkedNotice]);

  const hasPendingWrites = Object.values(pendingMap).some(Boolean);
  const isUsingCache = Object.values(cacheMap).some(Boolean);

  const handleRefresh = useCallback(async () => {
    const ok = await testFirestoreConnection();
    if (!ok) {
      showToast('Offline — showing saved device records.', 'info');
    } else if (hasPendingWrites) {
      showToast('Syncing queued changes to cloud...', 'info');
    } else {
      showToast('Records are up to date.', 'success');
    }
  }, [hasPendingWrites, showToast]);

  const bootReady = authReady && (!user || !isAuthorizedTeam || configReady);

  if (!authReady) {
    return <SplashScreen ready={false} />;
  }

  if (!user) {
    return (
      <>
        <AuthScreen />
        <SplashScreen ready={bootReady} />
      </>
    );
  }

  if (!isAuthorizedTeam) {
    return (
      <>
        <UnauthorizedScreen />
        <SplashScreen ready={bootReady} />
      </>
    );
  }

  const handleSeedSampleData = async () => {
    try {
      await seedAtelierStarterData();
      showToast('Starter Karachi tailoring records loaded.', 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    }
  };

  const linkedMeasurement = slipOrder?.measurementId
    ? measurements.find((m) => m.id === slipOrder.measurementId) || null
    : null;

  return (
    <AppShell
      route={route}
      onNavigate={setRoute}
      shop={shop}
      hasPendingWrites={hasPendingWrites}
      isUsingCache={isUsingCache}
      onOpenSearch={() => setShowQuickSearch(true)}
      onRefresh={handleRefresh}
      onQuickNewOrder={() => {
        setPreselectedCustomerId(undefined);
        setRoute('orders');
        setShowNewOrderModal(true);
      }}
      onQuickNewExpense={() => {
        setRoute('expenses');
        setShowNewExpenseModal(true);
      }}
      onQuickDeliveryPayment={() => {
        setDeliveryCustomerId(undefined);
        setShowDeliveryModal(true);
      }}
    >
      {route === 'dashboard' && (
        <DashboardView
          orders={orders}
          expenses={expenses}
          purse={purse}
          loading={dataLoading}
          onNavigate={setRoute}
          onNewOrder={() => {
            setPreselectedCustomerId(undefined);
            setRoute('orders');
            setShowNewOrderModal(true);
          }}
          onLogExpense={() => {
            setRoute('expenses');
            setShowNewExpenseModal(true);
          }}
          onCollectDelivery={() => {
            setDeliveryCustomerId(undefined);
            setShowDeliveryModal(true);
          }}
          onSelectOrder={(order) => setSlipOrder(order)}
          onSeedSampleData={handleSeedSampleData}
        />
      )}

      {route === 'orders' && (
        <OrdersView
          orders={orders}
          customers={customers}
          measurements={measurements}
          shop={shop}
          showNewModal={showNewOrderModal}
          onOpenNewModal={() => setShowNewOrderModal(true)}
          onCloseNewModal={() => {
            setShowNewOrderModal(false);
            setPreselectedCustomerId(undefined);
          }}
          onPrintSlip={(o) => setSlipOrder(o)}
          onOpenDeliveryPayment={(custId) => {
            setDeliveryCustomerId(custId);
            setShowDeliveryModal(true);
          }}
          initialCustomerId={preselectedCustomerId}
        />
      )}

      {route === 'customers' && (
        <CustomersView
          customers={customers}
          shop={shop}
          onBookOrderForCustomer={(custId) => {
            setPreselectedCustomerId(custId);
            setRoute('orders');
            setShowNewOrderModal(true);
          }}
          onManageMeasurements={(custId) => {
            setPreselectedCustomerId(custId);
            setRoute('measurements');
          }}
        />
      )}

      {route === 'measurements' && (
        <MeasurementsView
          customers={customers}
          measurements={measurements}
          initialCustomerId={preselectedCustomerId}
        />
      )}

      {route === 'sales' && (
        <SalesLedgerView orders={orders} onPrintSlip={(o) => setSlipOrder(o)} />
      )}

      {route === 'expenses' && (
        <ExpensesView
          expenses={expenses}
          orders={orders}
          purse={purse}
          purseTransactions={purseTransactions}
          shop={shop}
          showNewModal={showNewExpenseModal}
          onOpenNewModal={() => setShowNewExpenseModal(true)}
          onCloseNewModal={() => setShowNewExpenseModal(false)}
          onOpenDeliveryPayment={() => {
            setDeliveryCustomerId(undefined);
            setShowDeliveryModal(true);
          }}
        />
      )}

      {route === 'settings' && (
        <SettingsView
          shop={shop}
          staff={staff}
          staffInvites={staffInvites}
          onSeedSampleData={handleSeedSampleData}
        />
      )}

      <QuickSearchModal
        open={showQuickSearch}
        onClose={() => setShowQuickSearch(false)}
        orders={orders}
        customers={customers}
        shop={shop}
        onSelectOrder={(order) => setSlipOrder(order)}
        onSelectCustomer={(customerId) => {
          setPreselectedCustomerId(customerId);
          setRoute('customers');
        }}
      />

      {slipOrder && (
        <PrintableSlipModal
          order={slipOrder}
          measurement={linkedMeasurement}
          shop={shop}
          onClose={() => setSlipOrder(null)}
        />
      )}

      {showDeliveryModal && (
        <DeliveryPaymentModal
          customers={customers}
          orders={orders}
          measurements={measurements}
          shop={shop}
          initialCustomerId={deliveryCustomerId}
          onClose={() => {
            setShowDeliveryModal(false);
            setDeliveryCustomerId(undefined);
          }}
        />
      )}
      <SplashScreen ready={bootReady} />
    </AppShell>
  );
}

export default function App() {
  useViewportKeyboard();
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AtelierWorkspace />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
