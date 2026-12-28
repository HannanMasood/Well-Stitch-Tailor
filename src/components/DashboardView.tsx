import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Plus,
  Wallet,
  Search,
  ArrowRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  formatPKR,
  formatPKRCompact,
  formatDateShort,
  daysUntilDelivery,
  todayISO,
} from '../lib/format';
import { safeNumber } from '../lib/validation';
import { PurseBalanceCard } from './PurseBalanceCard';
import { ORDER_STATUS_SEQUENCE, type Order, type Expense, type PurseState, type AppRoute } from '../types';

interface DashboardViewProps {
  orders: Order[];
  expenses: Expense[];
  purse: PurseState | null;
  loading: boolean;
  onNewOrder: () => void;
  onLogExpense: () => void;
  onCollectDelivery: () => void;
  onNavigate: (route: AppRoute) => void;
  onSelectOrder: (order: Order) => void;
  onSeedSampleData: () => Promise<void>;
}

const CHART_COLORS = ['#1C1B19', '#9A7B3E', '#5E584F', '#C6A969', '#2E5A44', '#8A8175'];

export function DashboardView({
  orders,
  expenses,
  purse,
  loading,
  onNewOrder,
  onLogExpense,
  onCollectDelivery,
  onNavigate,
  onSelectOrder,
  onSeedSampleData,
}: DashboardViewProps) {
  const [quickSearch, setQuickSearch] = useState('');
  const [seeding, setSeeding] = useState(false);

  const today = todayISO();
  const currentMonthPrefix = today.slice(0, 7);

  const metrics = useMemo(() => {
    const todayOrders = orders.filter((o) => String(o.orderDate || '') === today);
    const monthOrders = orders.filter((o) => String(o.orderDate || '').startsWith(currentMonthPrefix));
    const monthExpenses = expenses.filter((e) => String(e.date || '').startsWith(currentMonthPrefix));

    const totalSalesMonth = monthOrders.reduce((s, o) => s + safeNumber(o.totalAmount, 0), 0);
    const totalSalesToday = todayOrders.reduce((s, o) => s + safeNumber(o.totalAmount, 0), 0);
    const advanceCollectedMonth = monthOrders.reduce((s, o) => s + safeNumber(o.advancePaid, 0), 0);
    const pendingBalanceAll = orders.reduce((s, o) => s + safeNumber(o.remainingBalance, 0), 0);
    const totalExpensesMonth = monthExpenses.reduce((s, e) => s + safeNumber(e.amount, 0), 0);
    const netProfitMonth = advanceCollectedMonth - totalExpensesMonth;

    const activeOrders = orders.filter((o) => o.status !== 'Delivered / Returned');
    const dueSoon = activeOrders
      .filter((o) => {
        const d = daysUntilDelivery(String(o.deliveryDate || ''));
        return d <= 3;
      })
      .sort((a, b) => String(a.deliveryDate || '').localeCompare(String(b.deliveryDate || '')));

    return {
      totalSalesMonth,
      totalSalesToday,
      advanceCollectedMonth,
      pendingBalanceAll,
      totalExpensesMonth,
      netProfitMonth,
      activeCount: activeOrders.length,
      dueSoon,
    };
  }, [orders, expenses, today, currentMonthPrefix]);

  // Monthly Sales vs Expenses trend (last 6 buckets by month or recent dates)
  const trendData = useMemo(() => {
    const map = new Map<string, { label: string; sales: number; expenses: number }>();
    const allDates = [...orders.map((o) => o.orderDate), ...expenses.map((e) => e.date)]
      .filter(Boolean)
      .sort();

    if (allDates.length === 0) return [];

    // Group by short date if within ~45 days, else by month
    const distinctDays = new Set(allDates);
    const useDay = distinctDays.size <= 14;

    orders.forEach((o) => {
      if (!o.orderDate) return;
      const key = useDay ? o.orderDate : o.orderDate.slice(0, 7);
      const label = useDay ? formatDateShort(o.orderDate).slice(0, 6) : key;
      const prev = map.get(key) || { label, sales: 0, expenses: 0 };
      prev.sales += safeNumber(o.totalAmount, 0);
      map.set(key, prev);
    });

    expenses.forEach((e) => {
      if (!e.date) return;
      const key = useDay ? e.date : e.date.slice(0, 7);
      const label = useDay ? formatDateShort(e.date).slice(0, 6) : key;
      const prev = map.get(key) || { label, sales: 0, expenses: 0 };
      prev.expenses += safeNumber(e.amount, 0);
      map.set(key, prev);
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([, val]) => val);
  }, [orders, expenses]);

  const statusData = useMemo(() => {
    const counts = new Map<string, number>();
    ORDER_STATUS_SEQUENCE.forEach((st) => counts.set(st, 0));
    orders.forEach((o) => counts.set(o.status, (counts.get(o.status) || 0) + 1));
    return Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .filter((d) => d.value > 0);
  }, [orders]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => map.set(o.category, (map.get(o.category) || 0) + o.totalAmount));
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [orders]);

  const searchResults = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    return orders
      .filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [orders, quickSearch]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSampleData();
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 bg-[#F2EDE4] rounded-lg" />
          ))}
        </div>
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-72 bg-[#F2EDE4] rounded-lg" />
          <div className="h-72 bg-[#F2EDE4] rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Quick Search & Actions Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E7E0D3]">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#948C7F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder="Search slip ID, customer name, or phone..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] placeholder:text-[#948C7F] focus:border-[#9A7B3E] focus:outline-none"
          />
          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white border border-[#E7E0D3] rounded-md shadow-lg divide-y divide-[#F2EDE4] max-h-72 overflow-y-auto overscroll-contain">
              {searchResults.map((o) => (
                <button
                  key={o.id}
                  onClick={() => {
                    onSelectOrder(o);
                    setQuickSearch('');
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#FAF8F4] flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#1C1B19] truncate">{o.customerName}</div>
                    <div className="text-xs text-[#6B655B] font-mono tabular-nums">
                      {o.orderNumber} · {o.customerPhone}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono tabular-nums text-[#1C1B19]">{formatPKR(o.remainingBalance)} due</div>
                    <div className="text-xs text-[#785D2A]">{o.status}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={onLogExpense}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#E7E0D3] text-[#1C1B19] text-sm font-medium rounded-md hover:bg-[#F2EDE4] transition-colors whitespace-nowrap"
          >
            <Wallet className="w-4 h-4 text-[#785D2A]" />
            Log Expense
          </button>
          <button
            onClick={onNewOrder}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#C6A969]" />
            New Customer Order
          </button>
        </div>
      </div>

      {/* Empty state prompt with optional starter data */}
      {orders.length === 0 && expenses.length === 0 && (
        <div className="bg-white border border-[#E7E0D3] rounded-lg p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-display text-3xl font-semibold text-[#1C1B19] mb-2">
              Your atelier ledger is ready
            </h2>
            <p className="text-sm text-[#6B655B] leading-relaxed">
              Start by adding your first customer and tailoring order, or load a compact sample set of Karachi Shalwar Kameez records to explore the dashboard, cutting slips, and reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F2EDE4] border border-[#E7E0D3] text-[#1C1B19] text-sm font-medium rounded-md hover:bg-[#E7E0D3] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-[#785D2A]" />
              {seeding ? 'Loading Records...' : 'Load Sample Records'}
            </button>
            <button
              onClick={onNewOrder}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-[#C6A969]" />
              Create First Order
            </button>
          </div>
        </div>
      )}

      {/* Live Shop Purse Cash Box */}
      <PurseBalanceCard
        purse={purse}
        compact
        onCollectDelivery={onCollectDelivery}
        onOpenLedger={() => onNavigate('expenses')}
      />

      {/* KPI Grid (6 metrics — clean hairline separation, no heavy nested boxes) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#E7E0D3] border border-[#E7E0D3] rounded-lg overflow-hidden">
        <KpiCell
          label="Monthly Sales"
          value={formatPKR(metrics.totalSalesMonth)}
          sub={`Today: ${formatPKR(metrics.totalSalesToday)}`}
        />
        <KpiCell
          label="Shop Expenses (Month)"
          value={formatPKR(metrics.totalExpensesMonth)}
          sub="Wages, utilities, trims & misc"
        />
        <KpiCell
          label="Net Profit (Collected)"
          value={formatPKR(metrics.netProfitMonth)}
          sub="Advance collected minus expenses"
          highlight={metrics.netProfitMonth >= 0 ? 'positive' : 'negative'}
        />
        <KpiCell
          label="Advance Collected"
          value={formatPKR(metrics.advanceCollectedMonth)}
          sub="This month's cash & digital receipts"
        />
        <KpiCell
          label="Pending Customer Balance"
          value={formatPKR(metrics.pendingBalanceAll)}
          sub="Total balance due across all orders"
          highlight={metrics.pendingBalanceAll > 0 ? 'amber' : undefined}
        />
        <KpiCell
          label="Active Orders"
          value={String(metrics.activeCount)}
          sub={`${metrics.dueSoon.length} due within 3 days`}
        />
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-[#E7E0D3] rounded-lg p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1C1B19]">
                Sales vs. Expenses
              </h2>
              <p className="text-xs text-[#6B655B] mt-0.5">
                Order revenue against operating costs in PKR
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#6B655B]">
              <span>● Sales</span>
              <span className="text-[#9A7B3E]">● Expenses</span>
            </div>
          </div>

          {trendData.length === 0 ? (
            <EmptyChartState label="Add orders or expenses to view the trend chart." />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B655B' }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={formatPKRCompact} tick={{ fontSize: 11, fill: '#6B655B' }} axisLine={false} tickLine={false} width={60} />
                  <Tooltip
                    formatter={(val: unknown) => formatPKR(Number(val))}
                    contentStyle={{
                      backgroundColor: '#1C1B19',
                      border: 'none',
                      borderRadius: '6px',
                      color: '#FAF8F4',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#C6A969', marginBottom: '4px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sales"
                    name="Sales"
                    stroke="#1C1B19"
                    strokeWidth={2}
                    fill="#1C1B19"
                    fillOpacity={0.07}
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#9A7B3E"
                    strokeWidth={2}
                    fill="#9A7B3E"
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white border border-[#E7E0D3] rounded-lg p-6">
          <div className="mb-5">
            <h2 className="font-display text-2xl font-semibold text-[#1C1B19]">
              Order Status
            </h2>
            <p className="text-xs text-[#6B655B] mt-0.5">
              Workshop pipeline distribution
            </p>
          </div>
          {statusData.length === 0 ? (
            <EmptyChartState label="No orders in the pipeline yet." />
          ) : (
            <div className="flex flex-col min-h-[260px]">
              <div className="h-[160px] w-full shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {statusData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1C1B19',
                        border: 'none',
                        borderRadius: '6px',
                        color: '#FAF8F4',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                {statusData.map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[#6B655B] truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                      />
                      <span className="truncate">{d.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#1C1B19] font-medium">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Top Categories + Orders Due Soon */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-[#E7E0D3] rounded-lg p-6">
          <div className="mb-5">
            <h2 className="font-display text-2xl font-semibold text-[#1C1B19]">
              Top Tailoring Categories
            </h2>
            <p className="text-xs text-[#6B655B] mt-0.5">
              Revenue contribution by garment type
            </p>
          </div>
          {categoryData.length === 0 ? (
            <EmptyChartState label="Category breakdown appears after orders are logged." />
          ) : (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" horizontal={false} />
                  <XAxis type="number" tickFormatter={formatPKRCompact} tick={{ fontSize: 11, fill: '#6B655B' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="category" tick={{ fontSize: 11, fill: '#1C1B19' }} axisLine={false} tickLine={false} width={92} />
                  <Tooltip
                    formatter={(val: unknown) => formatPKR(Number(val))}
                    contentStyle={{
                      backgroundColor: '#1C1B19',
                      border: 'none',
                      borderRadius: '6px',
                      color: '#FAF8F4',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="amount" fill="#9A7B3E" radius={[0, 4, 4, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white border border-[#E7E0D3] rounded-lg p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#1C1B19]">
                Orders Due Soon
              </h2>
              <p className="text-xs text-[#6B655B] mt-0.5">
                Prioritize cutting, finishing, and pickup calls
              </p>
            </div>
            <button
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#785D2A] hover:text-[#1C1B19] transition-colors whitespace-nowrap"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {metrics.dueSoon.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <Clock className="w-5 h-5 text-[#948C7F] mb-2" />
              <p className="text-sm text-[#6B655B]">No orders due within the next 3 days.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#F2EDE4] -mx-2">
              {metrics.dueSoon.slice(0, 6).map((o) => {
                const days = daysUntilDelivery(o.deliveryDate);
                const dueLabel =
                  days < 0
                    ? `${Math.abs(days)}d overdue`
                    : days === 0
                    ? 'Due today'
                    : `In ${days}d`;
                return (
                  <button
                    key={o.id}
                    onClick={() => onSelectOrder(o)}
                    className="w-full px-2 py-3 hover:bg-[#FAF8F4] flex items-center justify-between gap-4 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#1C1B19] truncate">
                        {o.customerName}
                      </div>
                      <div className="text-xs text-[#6B655B] mt-0.5 font-mono tabular-nums truncate">
                        {o.orderNumber} · {o.category} · {o.status}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-medium ${
                          days < 0
                            ? 'text-[#943232]'
                            : days === 0
                            ? 'text-[#9E621C]'
                            : 'text-[#6B655B]'
                        }`}
                      >
                        {dueLabel}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#1C1B19] mt-0.5">
                        {o.remainingBalance > 0 ? `${formatPKR(o.remainingBalance)} due` : 'Paid'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function KpiCell({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: 'positive' | 'negative' | 'amber';
}) {
  const colorClass =
    highlight === 'positive'
      ? 'text-[#2E5A44]'
      : highlight === 'negative'
      ? 'text-[#943232]'
      : highlight === 'amber'
      ? 'text-[#9E621C]'
      : 'text-[#1C1B19]';

  return (
    <div className="bg-white p-5 sm:p-6">
      <div className="text-xs text-[#6B655B] font-medium mb-2">{label}</div>
      <div className={`font-mono text-2xl sm:text-[26px] font-semibold tracking-tight tabular-nums ${colorClass}`}>
        {value}
      </div>
      <div className="text-xs text-[#948C7F] mt-1.5">{sub}</div>
    </div>
  );
}

function EmptyChartState({ label }: { label: string }) {
  return (
    <div className="h-[220px] flex items-center justify-center text-sm text-[#948C7F] border border-dashed border-[#E7E0D3] rounded-md">
      {label}
    </div>
  );
}
