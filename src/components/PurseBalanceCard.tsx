import { ArrowDownLeft, ArrowUpRight, Banknote, SlidersHorizontal, Plus, Minus, AlertTriangle } from 'lucide-react';
import { formatPKR } from '../lib/format';
import { safeNumber } from '../lib/validation';
import type { PurseState } from '../types';

export type PurseActionType = 'opening_balance' | 'deposit' | 'withdrawal' | 'reconciliation';

interface PurseBalanceCardProps {
  purse: PurseState | null;
  isOwner?: boolean;
  compact?: boolean;
  onOpenLedger?: () => void;
  onOpenAction?: (type: PurseActionType) => void;
  onCollectDelivery?: () => void;
}

export function PurseBalanceCard({
  purse,
  isOwner = false,
  compact = false,
  onOpenLedger,
  onOpenAction,
  onCollectDelivery,
}: PurseBalanceCardProps) {
  const balance = safeNumber(purse?.balance, 0);
  const totalIn = safeNumber(purse?.totalIn, 0);
  const totalOut = safeNumber(purse?.totalOut, 0);
  const openingBalanceSet = Boolean(purse?.openingBalanceSet);
  const isNegative = balance < 0;

  if (compact) {
    return (
      <div className="bg-[#1C1B19] text-[#FAF8F4] border border-[#2F2D29] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#C6A969]">
            <Banknote className="w-4 h-4 shrink-0" />
            <span>Shop Purse · Live Cash Box</span>
          </div>
          <div
            className={`font-mono text-3xl sm:text-[32px] font-semibold tabular-nums tracking-tight mt-1.5 ${
              isNegative ? 'text-[#E39A9A]' : 'text-[#FAF8F4]'
            }`}
          >
            {formatPKR(balance)}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#B5AEA2] font-mono tabular-nums mt-2">
            <span className="inline-flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5 text-[#7FC49E]" />
              In: {formatPKR(totalIn)}
            </span>
            <span className="inline-flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 text-[#D8A86E]" />
              Out: {formatPKR(totalOut)}
            </span>
            {!openingBalanceSet && (
              <span className="font-sans text-[#C6A969]">Opening balance not set</span>
            )}
          </div>
          {isNegative && (
            <div className="inline-flex items-center gap-1.5 text-xs text-[#E39A9A] mt-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Negative cash balance — reconcile or record a deposit.</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onCollectDelivery && (
            <button
              onClick={onCollectDelivery}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#C6A969] text-[#1C1B19] text-sm font-medium rounded-md hover:bg-[#D4B879] transition-colors whitespace-nowrap"
            >
              <ArrowDownLeft className="w-4 h-4" />
              Collect Delivery Payment
            </button>
          )}
          {onOpenLedger && (
            <button
              onClick={onOpenLedger}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#2B2926] border border-[#3E3A33] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#36332E] transition-colors whitespace-nowrap"
            >
              View Purse Ledger
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className="bg-[#1C1B19] text-[#FAF8F4] border border-[#2F2D29] rounded-lg p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#C6A969]">
            <Banknote className="w-4 h-4 shrink-0" />
            <span>Shop Purse · Automatic Cash Box Ledger</span>
          </div>
          <div
            className={`font-mono text-3xl sm:text-4xl font-semibold tabular-nums tracking-tight mt-2 ${
              isNegative ? 'text-[#E39A9A]' : 'text-[#FAF8F4]'
            }`}
          >
            {formatPKR(balance)}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#B5AEA2] font-mono tabular-nums mt-2.5">
            <span className="inline-flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5 text-[#7FC49E]" />
              Total In: {formatPKR(totalIn)}
            </span>
            <span className="inline-flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 text-[#D8A86E]" />
              Total Out: {formatPKR(totalOut)}
            </span>
          </div>
          {isNegative && (
            <div className="inline-flex items-center gap-1.5 text-xs text-[#E39A9A] mt-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Cash box is negative. Review entries or run an owner reconciliation.</span>
            </div>
          )}
          {!openingBalanceSet && isOwner && (
            <p className="text-xs text-[#C6A969] mt-2">
              Set the shop&apos;s starting cash box amount once before daily tracking to backfill existing balances cleanly.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onCollectDelivery && (
            <button
              onClick={onCollectDelivery}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#C6A969] text-[#1C1B19] text-xs font-semibold rounded-md hover:bg-[#D4B879] transition-colors whitespace-nowrap"
            >
              <ArrowDownLeft className="w-4 h-4" />
              Delivery Payment
            </button>
          )}

          {isOwner && onOpenAction && (
            <>
              {!openingBalanceSet && (
                <button
                  onClick={() => onOpenAction('opening_balance')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2B2926] border border-[#C6A969]/60 text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#36332E] transition-colors whitespace-nowrap"
                >
                  <Banknote className="w-3.5 h-3.5 text-[#C6A969]" />
                  Set Opening Balance
                </button>
              )}
              <button
                onClick={() => onOpenAction('deposit')}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2B2926] border border-[#3E3A33] text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#36332E] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#7FC49E]" />
                Deposit
              </button>
              <button
                onClick={() => onOpenAction('withdrawal')}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2B2926] border border-[#3E3A33] text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#36332E] transition-colors whitespace-nowrap"
              >
                <Minus className="w-3.5 h-3.5 text-[#D8A86E]" />
                Withdraw
              </button>
              <button
                onClick={() => onOpenAction('reconciliation')}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2B2926] border border-[#3E3A33] text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#36332E] transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#C6A969]" />
                Reconcile
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
