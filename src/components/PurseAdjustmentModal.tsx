import { useMemo, useRef, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { formatPKR, todayISO } from '../lib/format';
import {
  recordPurseAdjustment,
  isNegativeBalanceWarning,
} from '../lib/store';
import {
  parseStrictNonNegativePKR,
  parseStrictPositivePKR,
  generateIdempotencyKey,
  safeNumber,
} from '../lib/validation';
import { formatReadableError } from '../lib/firebase';
import { useToast } from '../context/ToastContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { PaymentMethod, PurseState } from '../types';
import type { PurseActionType } from './PurseBalanceCard';

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'];

const ACTION_META: Record<
  PurseActionType,
  { title: string; subtitle: string; amountLabel: string; submitLabel: string; placeholder: string }
> = {
  opening_balance: {
    title: 'Set Opening Cash Balance',
    subtitle: 'One-time starting PKR amount in the shop cash box (for fresh start or historical backfill).',
    amountLabel: 'Opening Balance (PKR)',
    submitLabel: 'Save Opening Balance',
    placeholder: 'e.g., 50000',
  },
  deposit: {
    title: 'Owner Cash Deposit',
    subtitle: 'Add capital or float cash into the shop purse.',
    amountLabel: 'Deposit Amount (PKR)',
    submitLabel: 'Record Deposit',
    placeholder: 'e.g., 25000',
  },
  withdrawal: {
    title: 'Owner Cash Withdrawal',
    subtitle: 'Withdraw cash from the shop purse with an audit reason.',
    amountLabel: 'Withdrawal Amount (PKR)',
    submitLabel: 'Record Withdrawal',
    placeholder: 'e.g., 15000',
  },
  reconciliation: {
    title: 'Reconcile Cash Box',
    subtitle: 'Enter the actual counted cash in hand. The ledger records the exact difference automatically.',
    amountLabel: 'Actual Counted Balance (PKR)',
    submitLabel: 'Apply Reconciliation',
    placeholder: 'e.g., 42300',
  },
};

interface PurseAdjustmentModalProps {
  type: PurseActionType;
  purse: PurseState | null;
  onClose: () => void;
}

export function PurseAdjustmentModal({ type, purse, onClose }: PurseAdjustmentModalProps) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const meta = ACTION_META[type];
  const currentBalance = safeNumber(purse?.balance, 0);

  // Persistent idempotency key per modal session so retries never double-credit/double-debit
  const idempotencyKeyRef = useRef(generateIdempotencyKey('purse'));

  const [amountRaw, setAmountRaw] = useState(
    type === 'reconciliation' ? String(Math.round(currentBalance)) : '',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [date, setDate] = useState(todayISO());
  const [reason, setReason] = useState(
    type === 'opening_balance' ? 'Opening cash box balance' : '',
  );
  const [saving, setSaving] = useState(false);
  const [pendingNegative, setPendingNegative] = useState<number | null>(null);

  const preview = useMemo(() => {
    const parsed =
      type === 'opening_balance' || type === 'reconciliation'
        ? parseStrictNonNegativePKR(amountRaw, 50_000_000)
        : parseStrictPositivePKR(amountRaw, 50_000_000);
    if (parsed === null) return null;
    if (type === 'deposit') return currentBalance + parsed;
    if (type === 'withdrawal') return currentBalance - parsed;
    return parsed;
  }, [type, amountRaw, currentBalance]);

  const execute = async (allowNegative: boolean) => {
    if (saving) return;
    const parsed =
      type === 'opening_balance' || type === 'reconciliation'
        ? parseStrictNonNegativePKR(amountRaw, 50_000_000)
        : parseStrictPositivePKR(amountRaw, 50_000_000);

    if (parsed === null) {
      showToast(
        type === 'opening_balance' || type === 'reconciliation'
          ? 'Enter a valid non-negative PKR amount.'
          : 'Enter a valid positive PKR amount.',
        'error',
      );
      return;
    }
    if (reason.trim().length < 3) {
      showToast('Enter a short reason (at least 3 characters) for audit history.', 'error');
      return;
    }

    setSaving(true);
    try {
      await recordPurseAdjustment({
        type,
        amount: parsed,
        paymentMethod,
        date,
        reason: reason.trim(),
        idempotencyKey: idempotencyKeyRef.current,
        allowNegative,
      });
      showToast(`${meta.title} saved to purse ledger.`, 'success');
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
    await execute(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
    >
      <div className="w-full max-w-md bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        <div className="px-5 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex items-start justify-between gap-3 shrink-0">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#1C1B19] leading-tight">
              {meta.title}
            </h3>
            <p className="text-xs text-[#6B655B] mt-1">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="scroll-body p-5 pb-keyboard-safe space-y-4">
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#FAF8F4] border border-[#E7E0D3] rounded-md text-xs">
            <span className="text-[#6B655B]">Current Purse Balance</span>
            <span className={`font-mono font-semibold tabular-nums ${currentBalance < 0 ? 'text-[#943232]' : 'text-[#1C1B19]'}`}>
              {formatPKR(currentBalance)}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">
                {meta.amountLabel}
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={type === 'opening_balance' || type === 'reconciliation' ? 0 : 1}
                step="any"
                value={amountRaw}
                onChange={(e) => {
                  setAmountRaw(e.target.value);
                  setPendingNegative(null);
                }}
                placeholder={meta.placeholder}
                className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>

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
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Reason (Required)</label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Morning float, owner draw, evening cash count adjustment"
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none resize-none"
              required
            />
          </div>

          {preview !== null && (
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#F2EDE4] rounded-md text-xs">
              <span className="text-[#6B655B]">Projected Balance After Save</span>
              <span className={`font-mono font-semibold tabular-nums ${preview < 0 ? 'text-[#943232]' : 'text-[#2E5A44]'}`}>
                {formatPKR(preview)}
              </span>
            </div>
          )}

          {pendingNegative !== null && (
            <div className="p-3.5 bg-[#FDF3F2] border border-[#E8C5C2] rounded-md space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-[#943232]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  This entry will take the shop purse negative ({formatPKR(pendingNegative)}). Confirm only if the cash box genuinely owes this amount.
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
                  onClick={() => execute(true)}
                  disabled={saving}
                  className="min-h-[38px] px-3 text-xs font-medium bg-[#943232] text-white rounded-md hover:bg-[#7A2828] disabled:opacity-60"
                >
                  {saving ? 'Confirming...' : 'Confirm Negative Balance'}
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
              {saving ? 'Saving...' : meta.submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
