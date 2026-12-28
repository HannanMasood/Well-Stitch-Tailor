import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Ruler,
  Receipt,
  Wallet,
  Settings,
  LogOut,
  Plus,
  Search,
  MoreHorizontal,
  WifiOff,
  RefreshCw,
  Banknote,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { PWAInstallButton } from './PWAInstallButton';
import { PullToRefresh } from './PullToRefresh';
import { BrandLogo } from './BrandLogo';
import { USER_ROLE_LABELS, type AppRoute, type ShopSettings } from '../types';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onQuickNewOrder: () => void;
  onQuickNewExpense: () => void;
  onQuickDeliveryPayment: () => void;
  onOpenSearch: () => void;
  onRefresh: () => Promise<void> | void;
  hasPendingWrites: boolean;
  isUsingCache: boolean;
  shop: ShopSettings;
  children: ReactNode;
}

const DESKTOP_NAV: { id: AppRoute; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'measurements', label: 'Measurements', icon: Ruler },
  { id: 'sales', label: 'Sales Ledger', icon: Receipt },
  { id: 'expenses', label: 'Purse & Expenses', icon: Wallet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_PRIMARY_TABS: { id: AppRoute; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'expenses', label: 'Purse', icon: Wallet },
];

const ROUTE_TITLES: Record<AppRoute, { title: string; breadcrumb: string }> = {
  dashboard: { title: 'Overview', breadcrumb: 'Atelier / Dashboard' },
  orders: { title: 'Orders', breadcrumb: 'Atelier / Orders' },
  customers: { title: 'Customers', breadcrumb: 'Atelier / Customers' },
  measurements: { title: 'Measurements', breadcrumb: 'Atelier / Measurements' },
  sales: { title: 'Sales Ledger', breadcrumb: 'Atelier / Sales' },
  expenses: { title: 'Purse & Expenses', breadcrumb: 'Atelier / Purse & Expenses' },
  settings: { title: 'Settings', breadcrumb: 'Atelier / Settings' },
};

export function AppShell({
  route,
  onNavigate,
  onQuickNewOrder,
  onQuickNewExpense,
  onQuickDeliveryPayment,
  onOpenSearch,
  onRefresh,
  hasPendingWrites,
  isUsingCache,
  shop,
  children,
}: AppShellProps) {
  const { user, role, signOut } = useAuth();
  const isOnline = useOnlineStatus();
  const [moreOpen, setMoreOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  useBodyScrollLock(moreOpen);

  const isMoreActive = route === 'measurements' || route === 'sales' || route === 'settings';

  const handleSelect = (next: AppRoute) => {
    onNavigate(next);
    setMoreOpen(false);
    setFabOpen(false);
  };

  return (
    <div className="min-h-dvh flex bg-[#FAF8F4] overflow-x-clip">
      {/* Desktop persistent charcoal sidebar */}
      <aside className="no-print hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-[100dvh] bg-[#1C1B19] text-[#FAF8F4]">
        <div className="px-6 py-6 border-b border-[#2F2D29]">
          <button
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-3 text-left min-w-0"
          >
            <BrandLogo onDark className="w-10 h-10" alt={`${shop.brandName} logo`} />
            <span className="font-display text-xl font-semibold tracking-tight leading-tight whitespace-nowrap truncate">
              {shop.brandName}
            </span>
          </button>
        </div>

        <nav className="flex-1 min-h-0 px-3 py-5 space-y-1 overflow-y-auto overscroll-contain" aria-label="Primary navigation">
          {DESKTOP_NAV.map(({ id, label, icon: Icon }) => {
            const active = route === id;
            return (
              <button
                key={id}
                onClick={() => handleSelect(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-sm transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#2B2926] text-[#FAF8F4] font-medium'
                    : 'text-[#B5AEA2] hover:text-[#FAF8F4] hover:bg-[#252320]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C6A969]' : 'text-[#8C8478]'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#2F2D29] space-y-3">
          <PWAInstallButton fullWidth />
          <div className="px-2">
            <div className="text-sm font-medium text-[#FAF8F4] truncate">
              {user?.displayName || user?.email?.split('@')[0] || 'Atelier User'}
            </div>
            <div className="text-xs text-[#948C7F] truncate mt-0.5">
              {role ? USER_ROLE_LABELS[role] : 'Staff'} · {shop.city}
            </div>
          </div>
          <button
            onClick={signOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#B5AEA2] hover:text-[#FAF8F4] hover:bg-[#252320] rounded-md transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact sticky top bar (<= 54px on mobile + safe-area top) */}
        <header className="no-print sticky top-0 z-30 pt-safe bg-[#FAF8F4]/95 backdrop-blur-md border-b border-[#E7E0D3]">
          <div className="px-4 sm:px-6 lg:px-8 h-[52px] lg:h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo className="lg:hidden w-9 h-9" alt={`${shop.brandName} logo`} />
              <div className="min-w-0">
                <div className="text-xs text-[#6B655B] hidden lg:block whitespace-nowrap">
                  {ROUTE_TITLES[route].breadcrumb}
                </div>
                <h1 className="font-display text-xl lg:text-2xl font-semibold text-[#1C1B19] leading-none truncate">
                  {ROUTE_TITLES[route].title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={onOpenSearch}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-2 px-2.5 lg:px-3.5 text-sm text-[#1C1B19] bg-white lg:border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4] transition-colors whitespace-nowrap shrink-0"
                aria-label="Search orders and customers"
              >
                <Search className="w-4 h-4 text-[#785D2A]" />
                <span className="hidden lg:inline text-xs text-[#6B655B]">Search Slip / Phone</span>
              </button>

              <button
                onClick={onQuickNewOrder}
                className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 text-[#C6A969]" />
                <span>New Order</span>
              </button>
            </div>
          </div>

          {/* Non-intrusive Offline / Syncing pending changes bar */}
          {(!isOnline || hasPendingWrites || isUsingCache) && (
            <div
              className={`px-4 sm:px-6 lg:px-8 py-1.5 text-xs font-medium flex items-center justify-center gap-2 border-t ${
                !isOnline
                  ? 'bg-[#1C1B19] text-[#FAF8F4] border-[#2F2D29]'
                  : 'bg-[#F2EDE4] text-[#785D2A] border-[#E7E0D3]'
              }`}
              role="status"
              aria-live="polite"
            >
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-[#C6A969] shrink-0" />
                  <span>
                    Offline — showing cached data{hasPendingWrites ? ' · changes queued to sync' : ''}
                  </span>
                </>
              ) : hasPendingWrites ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Syncing pending changes...</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Weak signal — displaying offline cache</span>
                </>
              )}
            </div>
          )}
        </header>

        <PullToRefresh onRefresh={onRefresh}>
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 lg:py-8 pb-mobile-nav lg:pb-10 max-w-[1360px] w-full mx-auto min-w-0">
            {children}
          </main>
        </PullToRefresh>
      </div>

      {/* Single-thumb FAB Speed Dial (Mobile/Tablet < lg) */}
      {fabOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-30 bg-[#1C1B19]/35"
          onClick={() => setFabOpen(false)}
          aria-hidden="true"
        />
      )}
      <div className="no-print hide-on-keyboard transition-all duration-150 lg:hidden fixed right-4 bottom-above-nav z-40 flex flex-col items-end gap-2.5">
        {fabOpen && (
          <div className="flex flex-col items-end gap-2 animate-sheet-up">
            <button
              onClick={() => {
                setFabOpen(false);
                onQuickDeliveryPayment();
              }}
              className="min-h-[46px] inline-flex items-center gap-2.5 pl-4 pr-3.5 bg-white text-[#1C1B19] border border-[#C6A969]/60 rounded-full shadow-lg text-sm font-medium whitespace-nowrap"
            >
              <span>Delivery Payment</span>
              <span className="w-8 h-8 rounded-full bg-[#F2EDE4] flex items-center justify-center text-[#785D2A]">
                <Banknote className="w-4 h-4" />
              </span>
            </button>
            <button
              onClick={() => {
                setFabOpen(false);
                onQuickNewExpense();
              }}
              className="min-h-[46px] inline-flex items-center gap-2.5 pl-4 pr-3.5 bg-white text-[#1C1B19] border border-[#E7E0D3] rounded-full shadow-lg text-sm font-medium whitespace-nowrap"
            >
              <span>Add Expense</span>
              <span className="w-8 h-8 rounded-full bg-[#F2EDE4] flex items-center justify-center text-[#785D2A]">
                <Wallet className="w-4 h-4" />
              </span>
            </button>
            <button
              onClick={() => {
                setFabOpen(false);
                onQuickNewOrder();
              }}
              className="min-h-[46px] inline-flex items-center gap-2.5 pl-4 pr-3.5 bg-[#1C1B19] text-[#FAF8F4] rounded-full shadow-lg text-sm font-medium whitespace-nowrap"
            >
              <span>New Order</span>
              <span className="w-8 h-8 rounded-full bg-[#2B2926] flex items-center justify-center text-[#C6A969]">
                <ClipboardList className="w-4 h-4" />
              </span>
            </button>
          </div>
        )}
        <button
          onClick={() => setFabOpen((o) => !o)}
          className="w-14 h-14 rounded-full bg-[#1C1B19] text-[#C6A969] shadow-xl border border-[#3E3A33] flex items-center justify-center active:scale-95 transition-transform"
          aria-label={fabOpen ? 'Close quick actions' : 'Quick actions: New Order or Add Expense'}
          aria-expanded={fabOpen}
        >
          {fabOpen ? <X className="w-6 h-6 text-[#FAF8F4]" /> : <Plus className="w-6 h-6" />}
        </button>
      </div>

      {/* Fixed Thumb-Friendly Bottom Navigation Bar (Mobile/Tablet < lg) */}
      <nav
        className="no-print hide-on-keyboard transition-all duration-150 lg:hidden fixed bottom-0 left-0 right-0 z-30 pb-safe bg-[#FAF8F4]/95 backdrop-blur-md border-t border-[#E7E0D3]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 h-[58px]">
          {MOBILE_PRIMARY_TABS.map(({ id, label, icon: Icon }) => {
            const active = route === id;
            return (
              <button
                key={id}
                onClick={() => handleSelect(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-[#1C1B19]' : 'text-[#6B655B]'
                }`}
              >
                <Icon className={`w-[21px] h-[21px] ${active ? 'text-[#785D2A]' : ''}`} strokeWidth={active ? 2.2 : 1.8} />
                <span className={`text-[10px] tracking-tight leading-none ${active ? 'font-semibold' : 'font-medium'}`}>
                  {label}
                </span>
              </button>
            );
          })}
          <button
            onClick={() => setMoreOpen(true)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isMoreActive ? 'text-[#1C1B19]' : 'text-[#6B655B]'
            }`}
          >
            <MoreHorizontal className={`w-[21px] h-[21px] ${isMoreActive ? 'text-[#785D2A]' : ''}`} />
            <span className={`text-[10px] tracking-tight leading-none ${isMoreActive ? 'font-semibold' : 'font-medium'}`}>
              More
            </span>
          </button>
        </div>
      </nav>

      {/* "More" Bottom Sheet */}
      {moreOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 bg-[#1C1B19]/45 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="More navigation"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-h-sheet flex flex-col overflow-hidden bg-white rounded-t-2xl shadow-2xl border-t border-[#E7E0D3] animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0">
              <div className="w-10 h-1 bg-[#D6CEBE] rounded-full mx-auto my-3" />
              <div className="px-5 pb-3 border-b border-[#F2EDE4] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandLogo className="w-11 h-11" alt={`${shop.brandName} logo`} />
                  <div className="min-w-0">
                    <div className="font-display text-2xl font-semibold text-[#1C1B19] leading-none truncate">
                      {shop.brandName}
                    </div>
                    <div className="text-xs text-[#6B655B] mt-1 truncate">
                      {user?.displayName || user?.email} · {role ? USER_ROLE_LABELS[role] : 'Staff'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setMoreOpen(false)}
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B]"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="scroll-body pb-keyboard-safe">
              <div className="p-3 space-y-1">
                {[
                  { id: 'measurements' as AppRoute, label: 'Measurement Profiles', desc: 'Versioned Shalwar Kameez specs', icon: Ruler },
                  { id: 'sales' as AppRoute, label: 'Sales Ledger & CSV', desc: 'Filter receipts and export reports', icon: Receipt },
                  { id: 'settings' as AppRoute, label: 'Settings & Staff Access', desc: 'Shop details, rates, and roles', icon: Settings },
                ].map(({ id, label, desc, icon: Icon }) => {
                  const active = route === id;
                  return (
                    <button
                      key={id}
                      onClick={() => handleSelect(id)}
                      className={`w-full min-h-[56px] px-3 py-2.5 rounded-lg flex items-center gap-3.5 text-left transition-colors ${
                        active ? 'bg-[#F2EDE4]' : 'hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg bg-[#FAF8F4] border border-[#E7E0D3] flex items-center justify-center text-[#785D2A] shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#1C1B19]">{label}</div>
                        <div className="text-xs text-[#6B655B] truncate">{desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="px-4 pt-2 border-t border-[#F2EDE4] space-y-2.5">
                <PWAInstallButton fullWidth />
                <button
                  onClick={signOut}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 border border-[#E7E0D3] rounded-md text-sm font-medium text-[#943232] hover:bg-[#FAF8F4]"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
