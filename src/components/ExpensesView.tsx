import { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Plus,
  Trash2,
  X,
  ExternalLink,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  AlertTriangle,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
  type Order,
  type ShopSettings,
  type PurseState,
  type PurseTransaction,
  type PurseTransactionType,
} from '../types';
import { formatPKR, formatPKRCompact, formatDateShort, todayISO } from '../lib/format';
import {
  createExpense,
  deleteExpense,
  isNegativeBalanceWarning,
} from '../lib/store';
import {
  validateExpenseInput,
  parseStrictPositivePKR,
  generateIdempotencyKey,
  safeNumber,
} from '../lib/validation';
import { formatReadableError } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ConfirmDialog } from './ConfirmDialog';
import { ImageField } from './ImageField';
import { PurseBalanceCard, type PurseActionType } from './PurseBalanceCard';
import { PurseAdjustmentModal } from './PurseAdjustmentModal';

interface ExpensesViewProps {
  expenses: Expense[];
  orders: Order[];
  purse: PurseState | null;
  purseTransactions: PurseTransaction[];
  shop: ShopSettings;
  showNewModal: boolean;
  onOpenNewModal: () => void;
  onCloseNewModal: () => void;
  onOpenDeliveryPayment: () => void;
}

const TX_TYPE_LABELS: Record<PurseTransactionType, string> = {
  sale_in: 'Sale / Advance In',
  delivery_in: 'Delivery Payment In',
  expense_out: 'Shop Expense Out',
  opening_balance: 'Opening Balance',
  deposit: 'Owner Deposit',
  withdrawal: 'Owner Withdrawal',
  reconciliation: 'Reconciliation',
  reversal_in: 'Expense Reversal',
  reversal_out: 'Order Reversal',
};

export function ExpensesView({
  expenses,
  orders,
  purse,
  purseTransactions,
  shop,
  showNewModal,
  onOpenNewModal,
  onCloseNewModal,
  onOpenDeliveryPayment,
}: ExpensesViewProps) {
  const { isOwner } = useAuth();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'ledger' | 'expenses'>('ledger');
  const [catFilter, setCatFilter] = useState<ExpenseCategory | 'All'>('All');
  const [txDirFilter, setTxDirFilter] = useState<'all' | 'in' | 'out'>('all');
  const [txSearch, setTxSearch] = useState('');
  const [purseAction, setPurseAction] = useState<PurseActionType | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);

  const monthPrefix = todayISO().slice(0, 7);

  const summary = useMemo(() => {
    const monthExpenses = expenses.filter((e) => String(e.date || '').startsWith(monthPrefix));
    const totalExpenses = monthExpenses.reduce((s, e) => s + safeNumber(e.amount, 0), 0);
    const salesCollected = orders
      .filter((o) => String(o.orderDate || '').startsWith(monthPrefix))
      .reduce((s, o) => s + safeNumber(o.advancePaid, 0), 0);
    const netProfit = salesCollected - totalExpenses;
    const budgetCap = safeNumber(shop.monthlyExpenseBudget, 0);
    const budgetUsedPct =
      budgetCap > 0 ? Math.min(100, Math.round((totalExpenses / budgetCap) * 100)) : 0;

    const byCategory = new Map<string, number>();
    monthExpenses.forEach((e) => {
      const cat = e.category || 'Tea / Misc';
      byCategory.set(cat, (byCategory.get(cat) || 0) + safeNumber(e.amount, 0));
    });
    const chartData = Array.from(byCategory.entries())
      .map(([category, amount]) => ({
        category: category.split(' / ')[0],
        amount,
      }))
      .sort((a, b) => b.amount - a.amount);

    return { totalExpenses, salesCollected, netProfit, budgetUsedPct, chartData, budgetCap };
  }, [expenses, orders, monthPrefix, shop.monthlyExpenseBudget]);

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => (catFilter === 'All' ? true : e.category === catFilter)),
    [expenses, catFilter],
  );

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return purseTransactions.filter((tx) => {
      if (txDirFilter !== 'all' && tx.direction !== txDirFilter) return false;
      if (!q) return true;
      return (
        String(tx.reference || '').toLowerCase().includes(q) ||
        String(tx.reason || '').toLowerCase().includes(q) ||
        String(tx.type || '').toLowerCase().includes(q) ||
        String(tx.ledgerEntryId || '').toLowerCase().includes(q) ||
        String(tx.paymentMethod || '').toLowerCase().includes(q)
      );
    });
  }, [purseTransactions, txDirFilter, txSearch]);

  const handleDelete = async () => {
    if (!deleting || busy) return;
    setBusy(true);
    try {
      await deleteExpense(deleting.id);
      showToast(
        deleting.ledgerEntryId
          ? 'Expense deleted and amount refunded to shop purse.'
          : 'Historical expense entry deleted.',
        'success',
      );
      setDeleting(null);
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Automatic Cash Box Card */}
      <PurseBalanceCard
        purse={purse}
        isOwner={isOwner}
        onOpenAction={(type) => setPurseAction(type)}
        onCollectDelivery={onOpenDeliveryPayment}
      />

      {/* Profit & Budget summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E7E0D3] border border-[#E7E0D3] rounded-lg overflow-hidden">
        <div className="bg-white p-4 sm:p-5">
          <div className="text-xs text-[#6B655B]">Sales Collected (Month)</div>
          <div className="font-mono text-lg sm:text-xl font-semibold tabular-nums mt-1 text-[#1C1B19]">
            {formatPKR(summary.salesCollected)}
          </div>
        </div>
        <div className="bg-white p-4 sm:p-5">
          <div className="text-xs text-[#6B655B]">Shop Expenses (Month)</div>
          <div className="font-mono text-lg sm:text-xl font-semibold tabular-nums mt-1 text-[#9E621C]">
            {formatPKR(summary.totalExpenses)}
          </div>
        </div>
        <div className="bg-white p-4 sm:p-5">
          <div className="text-xs text-[#6B655B]">Net Profit (Month)</div>
          <div
            className={`font-mono text-lg sm:text-xl font-semibold tabular-nums mt-1 ${
              summary.netProfit >= 0 ? 'text-[#2E5A44]' : 'text-[#943232]'
            }`}
          >
            {formatPKR(summary.netProfit)}
          </div>
        </div>
        <div className="bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-[#6B655B]">
            <span>Monthly Budget</span>
            <span className="font-mono tabular-nums">{summary.budgetUsedPct}%</span>
          </div>
          <div className="w-full h-1.5 bg-[#F2EDE4] rounded-full overflow-hidden mt-3">
            <div
              className={`h-full transition-all ${
                summary.budgetUsedPct > 90 ? 'bg-[#943232]' : 'bg-[#9A7B3E]'
              }`}
              style={{ width: `${summary.budgetUsedPct}%` }}
            />
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#6B655B] mt-1.5">
            Cap: {formatPKR(summary.budgetCap)}
          </div>
        </div>
      </div>

      {/* Tab toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-md">
          <button
            onClick={() => setActiveTab('ledger')}
            className={`min-h-[40px] px-4 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'ledger'
                ? 'bg-white text-[#1C1B19] shadow-xs'
                : 'text-[#6B655B] hover:text-[#1C1B19]'
            }`}
          >
            Purse Ledger ({purseTransactions.length})
          </button>
          <button
            onClick={() => setActiveTab('expenses')}
            className={`min-h-[40px] px-4 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeTab === 'expenses'
                ? 'bg-white text-[#1C1B19] shadow-xs'
                : 'text-[#6B655B] hover:text-[#1C1B19]'
            }`}
          >
            Shop Expenses ({expenses.length})
          </button>
        </div>

        <button
          onClick={onOpenNewModal}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#2B2926] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5 text-[#C6A969]" />
          Log Expense
        </button>
      </div>

      {activeTab === 'ledger' ? (
        <section className="bg-white border border-[#E7E0D3] rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-[#E7E0D3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#948C7F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search order ref, reason, method, ID..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF8F4] border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[#FAF8F4] border border-[#E7E0D3] rounded-md self-start sm:self-auto">
              {(['all', 'in', 'out'] as const).map((dir) => (
                <button
                  key={dir}
                  onClick={() => setTxDirFilter(dir)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    txDirFilter === dir
                      ? 'bg-[#1C1B19] text-[#FAF8F4]'
                      : 'text-[#6B655B] hover:text-[#1C1B19]'
                  }`}
                >
                  {dir === 'all' ? 'All' : dir === 'in' ? 'Money In' : 'Money Out'}
                </button>
              ))}
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <div className="text-sm font-medium text-[#1C1B19]">No purse movements yet</div>
              <p className="text-xs text-[#6B655B] max-w-md mx-auto">
                New order advances, delivery payments, shop expenses, and owner deposits/withdrawals are logged here automatically with idempotent audit IDs.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F2EDE4]">
              {filteredTransactions.map((tx) => {
                const isIn = tx.direction === 'in';
                const label = TX_TYPE_LABELS[tx.type] || tx.type;
                return (
                  <div key={tx.id} className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                          isIn ? 'bg-[#ECF4EF] text-[#2E5A44]' : 'bg-[#FBF1EC] text-[#9E621C]'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#1C1B19] truncate">
                          {tx.reference || label}
                        </div>
                        <div className="text-xs text-[#6B655B] mt-0.5 font-mono tabular-nums">
                          {formatDateShort(tx.date)} · {label} · {tx.paymentMethod}
                        </div>
                        {tx.reason && (
                          <div className="text-xs text-[#6B655B] mt-0.5 break-words">
                            {tx.reason}
                          </div>
                        )}
                        <div className="text-[11px] font-mono text-[#948C7F] mt-0.5 truncate">
                          {tx.ledgerEntryId}{tx.createdByName ? ` · ${tx.createdByName}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isIn ? 'text-[#2E5A44]' : 'text-[#943232]'
                        }`}
                      >
                        {isIn ? '+' : '−'}
                        {formatPKR(safeNumber(tx.amount, 0))}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#6B655B] mt-0.5">
                        Bal: {formatPKR(safeNumber(tx.balanceAfter, 0))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 bg-white border border-[#E7E0D3] rounded-lg p-5 sm:p-6">
            <h2 className="font-display text-2xl font-semibold text-[#1C1B19] mb-1">
              Category Breakdown
            </h2>
            <p className="text-xs text-[#6B655B] mb-4">This month&apos;s operating spend in PKR</p>
            {summary.chartData.length === 0 ? (
              <div className="h-[210px] flex items-center justify-center text-xs text-[#948C7F] border border-dashed border-[#E7E0D3] rounded-md">
                Log expenses to view category breakdown.
              </div>
            ) : (
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.chartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" horizontal={false} />
                    <XAxis type="number" tickFormatter={formatPKRCompact} tick={{ fontSize: 11, fill: '#6B655B' }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="category" tick={{ fontSize: 11, fill: '#1C1B19' }} axisLine={false} tickLine={false} width={88} />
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
                    <Bar dataKey="amount" fill="#1C1B19" radius={[0, 4, 4, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="lg:col-span-7 bg-white border border-[#E7E0D3] rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-[#E7E0D3] flex flex-wrap items-center justify-between gap-3">
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as ExpenseCategory | 'All')}
                className="px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              >
                <option value="All">All Categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <span className="text-xs text-[#6B655B] font-mono tabular-nums">
                {filteredExpenses.length} entries
              </span>
            </div>

            {filteredExpenses.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#6B655B]">
                No expenses recorded for this selection.
              </div>
            ) : (
              <div className="divide-y divide-[#F2EDE4]">
                {filteredExpenses.map((exp) => (
                  <div key={exp.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#1C1B19] truncate">
                        {exp.category}
                      </div>
                      <div className="text-xs text-[#6B655B] mt-0.5 font-mono tabular-nums">
                        {formatDateShort(exp.date)} · Paid by {exp.paidBy || 'Shop'}
                      </div>
                      {exp.notes && (
                        <div className="text-xs text-[#6B655B] mt-0.5 truncate">{exp.notes}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      {exp.billPhotoUrl && (
                        <a
                          href={exp.billPhotoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[36px] inline-flex items-center gap-1 text-xs text-[#785D2A] hover:underline"
                        >
                          Bill <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <div className="font-mono text-sm font-semibold tabular-nums text-[#1C1B19]">
                        {formatPKR(safeNumber(exp.amount, 0))}
                      </div>
                      {isOwner && (
                        <button
                          onClick={() => setDeleting(exp)}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6B655B] hover:text-[#943232]"
                          aria-label="Delete expense"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {showNewModal && <ExpenseFormModal onClose={onCloseNewModal} />}

      {purseAction && (
        <PurseAdjustmentModal
          type={purseAction}
          purse={purse}
          onClose={() => setPurseAction(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Expense"
        description={
          deleting?.ledgerEntryId
            ? `Remove this ${deleting.category} expense of ${formatPKR(deleting.amount)}? Its purse deduction will be reversed cleanly in the cash box ledger.`
            : `Remove this historical ${deleting?.category} expense of ${formatPKR(deleting?.amount)}? Net profit calculations will update immediately.`
        }
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function ExpenseFormModal({ onClose }: { onClose: () => void }) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const idempotencyKeyRef = useRef(generateIdempotencyKey('exp'));
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<ExpenseCategory>('Master / Karigar Wages');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState('Shop Owner');
  const [notes, setNotes] = useState('');
  const [billPhotoUrl, setBillPhotoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingNegative, setPendingNegative] = useState<number | null>(null);

  const submitExpense = async (allowNegative: boolean) => {
    if (saving) return;
    const parsedAmt = parseStrictPositivePKR(amount, 10_000_000);
    if (parsedAmt === null) {
      showToast('Enter a valid positive PKR amount.', 'error');
      return;
    }
    const err = validateExpenseInput({ date, amount: parsedAmt, paidBy });
    if (err) {
      showToast(err, 'error');
      return;
    }
    setSaving(true);
    try {
      await createExpense(
        {
          date,
          category,
          amount: parsedAmt,
          paidBy,
          notes,
          billPhotoUrl,
        },
        idempotencyKeyRef.current,
        allowNegative,
      );
      showToast('Expense logged and deducted from shop purse.', 'success');
      onClose();
    } catch (error) {
      if (isNegativeBalanceWarning(error)) {
        setPendingNegative(error.projectedBalance);
      } else {
        showToast(formatReadableError(error), 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitExpense(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Log Shop Expense"
    >
      <div className="w-full max-w-lg bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        <div className="px-5 sm:px-6 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex items-center justify-between shrink-0">
          <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">Log Shop Expense</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="scroll-body p-5 sm:p-6 pb-keyboard-safe space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Amount (PKR)</label>
              <input
                type="number"
                inputMode="decimal"
                min={1}
                step="any"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setPendingNegative(null);
                }}
                placeholder="e.g., 12500"
                className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Paid By</label>
              <input
                type="text"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Karigar names, utility month, supplier bill number..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none resize-none"
            />
          </div>

          <ImageField
            label="Bill / Receipt Photo (optional)"
            folder="bills"
            value={billPhotoUrl}
            onChange={setBillPhotoUrl}
          />

          {pendingNegative !== null && (
            <div className="p-3.5 bg-[#FDF3F2] border border-[#E8C5C2] rounded-md space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-[#943232]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Logging this expense will bring the shop purse balance to {formatPKR(pendingNegative)}. Confirm to deduct anyway.
                </span>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingNegative(null)}
                  disabled={saving}
                  className="min-h-[38px] px-3 text-xs border border-[#E7E0D3] bg-white rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => submitExpense(true)}
                  disabled={saving}
                  className="min-h-[38px] px-3 text-xs font-medium bg-[#943232] text-white rounded-md hover:bg-[#7A2828] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Confirm & Deduct'}
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] px-4 py-2 text-sm border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 text-sm font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
