import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { formatPKR, formatDateShort, exportSalesCSV } from '../lib/format';
import { useToast } from '../context/ToastContext';
import type { Order, PaymentStatus, PaymentMethod } from '../types';

interface SalesLedgerViewProps {
  orders: Order[];
  onPrintSlip: (order: Order) => void;
}

export function SalesLedgerView({ orders, onPrintSlip }: SalesLedgerViewProps) {
  const { showToast } = useToast();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [payStatus, setPayStatus] = useState<PaymentStatus | 'All'>('All');
  const [payMethod, setPayMethod] = useState<PaymentMethod | 'All'>('All');
  const [customerQuery, setCustomerQuery] = useState('');

  const filtered = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (dateFrom && o.orderDate < dateFrom) return false;
      if (dateTo && o.orderDate > dateTo) return false;
      if (payStatus !== 'All' && o.paymentStatus !== payStatus) return false;
      if (payMethod !== 'All' && o.paymentMethod !== payMethod) return false;
      if (
        q &&
        !o.customerName.toLowerCase().includes(q) &&
        !o.orderNumber.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, dateFrom, dateTo, payStatus, payMethod, customerQuery]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, o) => {
        acc.gross += o.totalAmount;
        acc.collected += o.advancePaid;
        acc.pending += o.remainingBalance;
        acc.suits += o.suitCount;
        return acc;
      },
      { gross: 0, collected: 0, pending: 0, suits: 0 },
    );
  }, [filtered]);

  const handleExport = () => {
    if (filtered.length === 0) {
      showToast('No records to export.', 'info');
      return;
    }
    exportSalesCSV(filtered);
    showToast(`Exported ${filtered.length} ledger rows to CSV.`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="bg-white border border-[#E7E0D3] rounded-lg p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Payment Status</label>
            <select
              value={payStatus}
              onChange={(e) => setPayStatus(e.target.value as PaymentStatus | 'All')}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Payment Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod | 'All')}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            >
              <option value="All">All Methods</option>
              <option value="Cash">Cash</option>
              <option value="JazzCash">JazzCash</option>
              <option value="Easypaisa">Easypaisa</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Customer / Slip</label>
            <input
              type="text"
              value={customerQuery}
              onChange={(e) => setCustomerQuery(e.target.value)}
              placeholder="Search..."
              className="w-full px-3 py-2 text-xs bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-4 border-t border-[#F2EDE4]">
          <button
            onClick={() => {
              setDateFrom('');
              setDateTo('');
              setPayStatus('All');
              setPayMethod('All');
              setCustomerQuery('');
            }}
            className="text-xs font-medium text-[#6B655B] hover:text-[#1C1B19]"
          >
            Reset Filters
          </button>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#C6A969]" />
            Export CSV Report
          </button>
        </div>
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E7E0D3] border border-[#E7E0D3] rounded-lg overflow-hidden">
        <div className="bg-white p-5">
          <div className="text-xs text-[#6B655B]">Filtered Gross Sales</div>
          <div className="font-mono text-xl font-semibold tabular-nums mt-1">{formatPKR(totals.gross)}</div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs text-[#6B655B]">Total Collected</div>
          <div className="font-mono text-xl font-semibold tabular-nums text-[#2E5A44] mt-1">
            {formatPKR(totals.collected)}
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs text-[#6B655B]">Remaining Receivables</div>
          <div className="font-mono text-xl font-semibold tabular-nums text-[#9E621C] mt-1">
            {formatPKR(totals.pending)}
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs text-[#6B655B]">Total Suits / Orders</div>
          <div className="font-mono text-xl font-semibold tabular-nums mt-1">
            {totals.suits} / {filtered.length}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E7E0D3] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#6B655B]">
            No ledger entries match the current filters.
          </div>
        ) : (
          <div className="scroll-x-strip">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E0D3] bg-[#FAF8F4] text-xs font-medium text-[#6B655B]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Slip ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Collected</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4 text-right">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EDE4] text-xs">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FAF8F4]/70">
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      {formatDateShort(o.orderDate)}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">
                      {o.orderNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#1C1B19] whitespace-nowrap">
                      {o.customerName}
                    </td>
                    <td className="py-3 px-4 text-[#6B655B] whitespace-nowrap">{o.paymentMethod}</td>
                    <td
                      className={`py-3 px-4 font-medium whitespace-nowrap ${
                        o.paymentStatus === 'Paid'
                          ? 'text-[#2E5A44]'
                          : o.paymentStatus === 'Partial'
                          ? 'text-[#9E621C]'
                          : 'text-[#943232]'
                      }`}
                    >
                      {o.paymentStatus}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatPKR(o.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#2E5A44] whitespace-nowrap">
                      {formatPKR(o.advancePaid)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9E621C] whitespace-nowrap">
                      {formatPKR(o.remainingBalance)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onPrintSlip(o)}
                        className="p-1.5 text-[#6B655B] hover:text-[#1C1B19] hover:bg-[#F2EDE4] rounded"
                        aria-label="Print slip"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
