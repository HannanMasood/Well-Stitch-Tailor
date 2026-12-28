import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  CheckCircle2,
  Printer,
  Share2,
  MessageCircle,
  Ruler,
  Layers,
  Copy,
  Check,
  ArrowLeft,
} from 'lucide-react';
import { formatDateShort, formatPKR, todayISO } from '../lib/format';
import {
  collectDeliveryPayment,
  listFabricIntakes,
} from '../lib/store';
import {
  generateIdempotencyKey,
  parseStrictNonNegativePKR,
  safeNumber,
} from '../lib/validation';
import {
  buildDeliveryReceiptMessage,
  buildWhatsAppUrl,
  shareOrderSummary,
} from '../lib/whatsapp';
import { formatReadableError } from '../lib/firebase';
import { useToast } from '../context/ToastContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { BrandLogo } from './BrandLogo';
import type {
  Customer,
  DeliveryReceiptSummary,
  FabricIntake,
  MeasurementProfile,
  Order,
  PaymentMethod,
  ShopSettings,
} from '../types';

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'];

interface DeliveryPaymentModalProps {
  customers: Customer[];
  orders: Order[];
  measurements: MeasurementProfile[];
  shop: ShopSettings;
  initialCustomerId?: string;
  onClose: () => void;
}

export function DeliveryPaymentModal({
  customers,
  orders,
  measurements,
  shop,
  initialCustomerId,
  onClose,
}: DeliveryPaymentModalProps) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const idempotencyKeyRef = useRef(generateIdempotencyKey('del'));

  const [lookup, setLookup] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(initialCustomerId || '');
  const [selectedOrders, setSelectedOrders] = useState<Record<string, boolean>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [markDelivered, setMarkDelivered] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [fabricIntakes, setFabricIntakes] = useState<FabricIntake[]>([]);
  const [fabricLoading, setFabricLoading] = useState(false);
  const [fabricError, setFabricError] = useState('');

  const [receipt, setReceipt] = useState<DeliveryReceiptSummary | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId],
  );

  // Fast lookup across customers AND slip/order IDs
  const lookupResults = useMemo(() => {
    const q = lookup.trim().toLowerCase();
    const digits = lookup.replace(/\D/g, '');
    const orderByCustomer = new Map<string, string[]>();
    orders.forEach((o) => {
      const list = orderByCustomer.get(o.customerId) || [];
      if (o.orderNumber) list.push(o.orderNumber);
      orderByCustomer.set(o.customerId, list);
    });

    if (!q) {
      // Show customers with pending balances first
      return [...customers]
        .sort((a, b) => safeNumber(b.pendingBalance, 0) - safeNumber(a.pendingBalance, 0))
        .slice(0, 8)
        .map((c) => ({ customer: c, matchedSlip: '' }));
    }

    const results: { customer: Customer; matchedSlip: string }[] = [];
    for (const c of customers) {
      const nameMatch = String(c.name || '').toLowerCase().includes(q);
      const phoneMatch =
        digits.length >= 3 &&
        (String(c.phone || '').replace(/\D/g, '').includes(digits) ||
          String(c.whatsapp || '').replace(/\D/g, '').includes(digits));
      const slipMatch = (orderByCustomer.get(c.id) || []).find((num) =>
        num.toLowerCase().includes(q),
      );
      if (nameMatch || phoneMatch || slipMatch) {
        results.push({ customer: c, matchedSlip: slipMatch || '' });
      }
      if (results.length >= 10) break;
    }
    return results;
  }, [customers, orders, lookup]);

  // Customer's unpaid / partially paid / active orders
  const eligibleOrders = useMemo(() => {
    if (!selectedCustomerId) return [];
    return orders
      .filter(
        (o) =>
          o.customerId === selectedCustomerId &&
          (safeNumber(o.remainingBalance, 0) > 0 || o.status !== 'Delivered / Returned'),
      )
      .sort((a, b) => {
        const balDiff = safeNumber(b.remainingBalance, 0) - safeNumber(a.remainingBalance, 0);
        if (balDiff !== 0) return balDiff;
        return String(b.orderDate || '').localeCompare(String(a.orderDate || ''));
      });
  }, [orders, selectedCustomerId]);

  const latestMeasurement = useMemo(() => {
    if (!selectedCustomerId) return null;
    const list = measurements
      .filter((m) => m.customerId === selectedCustomerId)
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return safeNumber(b.version, 0) - safeNumber(a.version, 0);
      });
    return list[0] || null;
  }, [measurements, selectedCustomerId]);

  // Load fabric intakes safely when customer changes
  useEffect(() => {
    let active = true;
    if (!selectedCustomerId) {
      setFabricIntakes([]);
      setFabricError('');
      return;
    }
    setFabricLoading(true);
    setFabricError('');
    listFabricIntakes(selectedCustomerId)
      .then((rows) => {
        if (active) setFabricIntakes(rows);
      })
      .catch(() => {
        if (active) {
          setFabricIntakes([]);
          setFabricError('Fabric log unavailable right now.');
        }
      })
      .finally(() => {
        if (active) setFabricLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCustomerId]);

  // Pre-select unpaid orders with their remaining balances when selecting a customer
  const handleSelectCustomer = (customerId: string) => {
    setSelectedCustomerId(customerId);
    idempotencyKeyRef.current = generateIdempotencyKey('del');
    const dueOrders = orders.filter(
      (o) => o.customerId === customerId && safeNumber(o.remainingBalance, 0) > 0,
    );
    const nextSel: Record<string, boolean> = {};
    const nextAmts: Record<string, string> = {};
    dueOrders.forEach((o) => {
      nextSel[o.id] = true;
      nextAmts[o.id] = String(safeNumber(o.remainingBalance, 0));
    });
    setSelectedOrders(nextSel);
    setAmounts(nextAmts);
  };

  useEffect(() => {
    if (initialCustomerId) {
      handleSelectCustomer(initialCustomerId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCustomerId]);

  const toggleOrder = (order: Order) => {
    setSelectedOrders((prev) => {
      const checked = !prev[order.id];
      if (checked && (amounts[order.id] === undefined || amounts[order.id] === '')) {
        setAmounts((old) => ({
          ...old,
          [order.id]: String(Math.max(0, safeNumber(order.remainingBalance, 0))),
        }));
      }
      return { ...prev, [order.id]: checked };
    });
  };

  const totalSelectedPayment = useMemo(() => {
    let total = 0;
    for (const o of eligibleOrders) {
      if (!selectedOrders[o.id]) continue;
      const val = parseStrictNonNegativePKR(amounts[o.id] ?? '', 10_000_000);
      if (val !== null) total += val;
    }
    return Math.round(total * 100) / 100;
  }, [eligibleOrders, selectedOrders, amounts]);

  const selectedCount = useMemo(
    () => eligibleOrders.filter((o) => selectedOrders[o.id]).length,
    [eligibleOrders, selectedOrders],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !selectedCustomer) return;

    const chosen = eligibleOrders.filter((o) => selectedOrders[o.id]);
    if (chosen.length === 0) {
      showToast('Select at least one order first.', 'error');
      return;
    }

    const allocations = [];
    for (const o of chosen) {
      const raw = amounts[o.id] ?? '0';
      const parsed = parseStrictNonNegativePKR(raw, 10_000_000);
      const due = Math.max(0, safeNumber(o.remainingBalance, 0));
      if (parsed === null) {
        showToast(`Enter a valid non-negative PKR amount for ${o.orderNumber}.`, 'error');
        return;
      }
      if (parsed > due + 0.01) {
        showToast(`Amount for ${o.orderNumber} exceeds balance due (${formatPKR(due)}).`, 'error');
        return;
      }
      allocations.push({ orderId: o.id, amount: parsed });
    }

    const total = allocations.reduce((s, a) => s + a.amount, 0);
    if (total <= 0 && !markDelivered) {
      showToast('Enter a positive payment amount or enable "Mark Delivered".', 'error');
      return;
    }

    setSaving(true);
    try {
      const summary = await collectDeliveryPayment({
        customerId: selectedCustomer.id,
        allocations,
        paymentMethod,
        markDelivered,
        date: todayISO(),
        notes: notes.trim(),
        idempotencyKey: idempotencyKeyRef.current,
      });
      setReceipt(summary);
      showToast(
        summary.totalPaid > 0
          ? `Collected ${formatPKR(summary.totalPaid)} & updated purse balance.`
          : 'Selected orders marked as Delivered.',
        'success',
      );
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const receiptMessage = receipt ? buildDeliveryReceiptMessage(receipt, shop) : '';
  const waUrl = receipt ? buildWhatsAppUrl(receipt.customerPhone, receiptMessage) : '';

  const handleCopy = async () => {
    if (!receiptMessage) return;
    try {
      await navigator.clipboard.writeText(receiptMessage);
      setCopied(true);
      showToast('Receipt message copied.', 'success');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      showToast('Could not copy automatically.', 'error');
    }
  };

  const handleShare = async () => {
    if (!receipt) return;
    const res = await shareOrderSummary(
      `${shop.brandName} — Delivery Receipt`,
      receiptMessage,
    );
    if (res === 'copied') showToast('Receipt copied for sharing.', 'success');
    if (res === 'failed') showToast('Sharing unavailable on this device.', 'error');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/55 sm:p-5 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Delivery Payment & Handover"
    >
      <div className="w-full max-w-2xl bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        {/* Header */}
        <div className="no-print px-5 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {selectedCustomer && !receipt && (
              <button
                type="button"
                onClick={() => setSelectedCustomerId('')}
                className="min-w-[38px] min-h-[38px] -ml-1.5 flex items-center justify-center rounded-md hover:bg-[#EFEAE0] text-[#6B655B]"
                aria-label="Change customer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h3 className="font-display text-2xl font-semibold text-[#1C1B19] leading-none truncate">
                {receipt ? 'Payment Receipt' : 'Delivery Payment & Handover'}
              </h3>
              <p className="text-xs text-[#6B655B] mt-1 truncate">
                {receipt
                  ? `Ref: ${receipt.ledgerEntryId}`
                  : 'Atomic update for orders, customer balance, and shop purse'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt View */}
        {receipt ? (
          <div className="scroll-body p-5 sm:p-6 pb-keyboard-safe space-y-5">
            <div className="print-slip-surface space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E7E0D3]">
                <div className="flex items-start gap-3 min-w-0">
                  <BrandLogo
                    hd
                    className="w-14 h-14 sm:w-16 sm:h-16 shrink-0"
                    alt={`${shop.brandName} logo`}
                  />
                  <div className="min-w-0 pt-0.5">
                    <div className="font-display text-2xl font-semibold text-[#1C1B19] leading-none">
                      {shop.brandName}
                    </div>
                    <div className="text-xs text-[#6B655B] mt-1">
                      {shop.address}{shop.city ? `, ${shop.city}` : ''}
                    </div>
                    {shop.phone && (
                      <div className="text-xs font-mono text-[#6B655B] mt-0.5">{shop.phone}</div>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 text-xs font-medium text-[#2E5A44]">
                    <CheckCircle2 className="w-4 h-4" />
                    Recorded
                  </div>
                  <div className="text-xs font-mono text-[#6B655B] mt-1">
                    {formatDateShort(receipt.date)}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 bg-[#FAF8F4] border border-[#E7E0D3] rounded-md">
                  <div className="text-xs text-[#6B655B]">Customer</div>
                  <div className="font-medium text-[#1C1B19] mt-0.5">{receipt.customerName}</div>
                  <div className="text-xs font-mono text-[#6B655B] mt-0.5">{receipt.customerPhone}</div>
                </div>
                <div className="p-3.5 bg-[#1C1B19] text-[#FAF8F4] rounded-md">
                  <div className="text-xs text-[#C6A969]">Total Received ({receipt.paymentMethod})</div>
                  <div className="font-mono text-2xl font-semibold tabular-nums mt-0.5">
                    {formatPKR(receipt.totalPaid)}
                  </div>
                </div>
              </div>

              <div className="border border-[#E7E0D3] rounded-md divide-y divide-[#F2EDE4]">
                {receipt.lines.map((line) => (
                  <div key={line.orderId} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-mono font-medium text-[#1C1B19]">{line.orderNumber}</div>
                      <div className="text-xs text-[#6B655B]">
                        {line.newStatus} · {line.paymentStatus}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="font-semibold text-[#2E5A44]">
                        Paid {formatPKR(line.amountPaid)}
                      </div>
                      <div className="text-xs text-[#6B655B]">
                        Due: {formatPKR(line.remainingBalance)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-[#6B655B] font-mono">
                <span>Ledger Ref: {receipt.ledgerEntryId}</span>
                <span>Purse: {formatPKR(receipt.purseBalanceAfter)}</span>
              </div>
            </div>

            <div className="no-print grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E7E0D3]">
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-medium border border-[#E7E0D3] rounded-md hover:bg-[#FAF8F4]"
              >
                {copied ? <Check className="w-4 h-4 text-[#2E5A44]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-medium border border-[#E7E0D3] rounded-md hover:bg-[#FAF8F4]"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-medium border border-[#E7E0D3] rounded-md hover:bg-[#FAF8F4]"
              >
                <Printer className="w-4 h-4" />
                Print / PDF
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926]"
              >
                <MessageCircle className="w-4 h-4 text-[#C6A969]" />
                WhatsApp Receipt
              </a>
            </div>
          </div>
        ) : !selectedCustomer ? (
          /* Step 1: Fast Customer / Slip Lookup */
          <div className="scroll-body p-5 pb-keyboard-safe space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#948C7F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={lookup}
                onChange={(e) => setLookup(e.target.value)}
                placeholder="Search customer name, phone, or slip ID (e.g., WST-2612)..."
                className="w-full pl-10 pr-4 py-3 text-sm bg-[#FAF8F4] border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>

            {lookupResults.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6B655B]">
                No matching customers or order slips found.
              </div>
            ) : (
              <div className="divide-y divide-[#F2EDE4] border border-[#E7E0D3] rounded-lg overflow-hidden">
                {lookupResults.map(({ customer, matchedSlip }) => {
                  const due = safeNumber(customer.pendingBalance, 0);
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => handleSelectCustomer(customer.id)}
                      className="w-full min-h-[60px] px-4 py-3 text-left bg-white hover:bg-[#FAF8F4] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#1C1B19] truncate">
                          {customer.name}
                        </div>
                        <div className="text-xs font-mono text-[#6B655B] mt-0.5 truncate">
                          {customer.phone}
                          {matchedSlip ? ` · Slip: ${matchedSlip}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            due > 0 ? 'text-[#9E621C]' : 'text-[#2E5A44]'
                          }`}
                        >
                          {due > 0 ? `${formatPKR(due)} due` : 'Settled'}
                        </div>
                        <div className="text-[11px] text-[#6B655B] mt-0.5">Select</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Step 2: Profile + Fabric + Measurements + Multi-order Selection */
          <form onSubmit={handleSubmit} className="scroll-body p-5 pb-keyboard-safe space-y-5">
            {/* Customer snapshot */}
            <div className="p-4 bg-[#FAF8F4] border border-[#E7E0D3] rounded-lg flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-base font-semibold text-[#1C1B19]">
                  {selectedCustomer.name}
                  {selectedCustomer.isVip && (
                    <span className="ml-2 text-xs font-medium text-[#785D2A]">VIP</span>
                  )}
                </div>
                <div className="text-xs font-mono text-[#6B655B] mt-0.5">
                  {selectedCustomer.phone}
                  {selectedCustomer.address ? ` · ${selectedCustomer.address}` : ''}
                </div>
              </div>
              <div className="text-right shrink-0 font-mono tabular-nums">
                <div className="text-xs text-[#6B655B]">Account Balance Due</div>
                <div className={`text-base font-semibold ${safeNumber(selectedCustomer.pendingBalance, 0) > 0 ? 'text-[#9E621C]' : 'text-[#2E5A44]'}`}>
                  {formatPKR(safeNumber(selectedCustomer.pendingBalance, 0))}
                </div>
              </div>
            </div>

            {/* Fabric Summary & Latest Measurements */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3.5 bg-white border border-[#E7E0D3] rounded-lg">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#785D2A] mb-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  Fabric Intake Summary
                </div>
                {fabricLoading ? (
                  <div className="text-xs text-[#948C7F]">Loading fabric logs...</div>
                ) : fabricError ? (
                  <div className="text-xs text-[#943232]">{fabricError}</div>
                ) : fabricIntakes.length === 0 ? (
                  <div className="text-xs text-[#6B655B]">No fabric intake logs recorded.</div>
                ) : (
                  <div className="space-y-1">
                    {fabricIntakes.slice(0, 2).map((fi) => (
                      <div key={fi.id} className="text-xs text-[#1C1B19]">
                        <span className="font-medium">{fi.fabricType}</span> · {fi.metersReceived} {fi.unit} ({fi.color}) — <span className="text-[#6B655B]">{fi.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-white border border-[#E7E0D3] rounded-lg">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#785D2A] mb-1.5">
                  <Ruler className="w-3.5 h-3.5" />
                  Latest Shalwar Kameez Fit
                </div>
                {!latestMeasurement ? (
                  <div className="text-xs text-[#6B655B]">No measurement profile saved yet.</div>
                ) : (
                  <div className="space-y-1 text-xs text-[#1C1B19]">
                    <div className="font-medium">
                      {latestMeasurement.label} v{latestMeasurement.version} ({latestMeasurement.unit})
                    </div>
                    <div className="font-mono text-[#6B655B] tabular-nums">
                      K: {latestMeasurement.kameez?.length || '—'} · Ch: {latestMeasurement.kameez?.chest || '—'} · Ban: {latestMeasurement.kameez?.collarBan || '—'} · Sh: {latestMeasurement.shalwar?.length || '—'} · P: {latestMeasurement.shalwar?.paincha || '—'}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Selectable Orders */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[#6B655B]">
                <span className="font-medium text-[#1C1B19]">
                  Unpaid / Active Orders ({eligibleOrders.length})
                </span>
                {selectedCount > 0 && (
                  <span className="font-mono tabular-nums">
                    {selectedCount} selected · {formatPKR(totalSelectedPayment)}
                  </span>
                )}
              </div>

              {eligibleOrders.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#6B655B] border border-dashed border-[#E7E0D3] rounded-lg">
                  This customer has no unpaid or active orders to deliver.
                </div>
              ) : (
                <div className="space-y-2">
                  {eligibleOrders.map((order) => {
                    const checked = Boolean(selectedOrders[order.id]);
                    const due = Math.max(0, safeNumber(order.remainingBalance, 0));
                    return (
                      <div
                        key={order.id}
                        className={`p-3.5 border rounded-lg transition-colors ${
                          checked
                            ? 'bg-[#FAF8F4] border-[#9A7B3E]'
                            : 'bg-white border-[#E7E0D3]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOrder(order)}
                            className="mt-1 w-5 h-5 accent-[#1C1B19] shrink-0"
                            aria-label={`Select order ${order.orderNumber}`}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-sm font-semibold text-[#1C1B19]">
                                {order.orderNumber}
                              </span>
                              <span className="font-mono text-xs tabular-nums text-[#9E621C]">
                                Due: {formatPKR(due)}
                              </span>
                            </div>
                            <div className="text-xs text-[#6B655B] mt-0.5">
                              {order.category} · {order.fabricType} · {order.status} · Total {formatPKR(safeNumber(order.totalAmount, 0))}
                            </div>

                            {checked && (
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <label className="text-xs text-[#6B655B]">Collect (PKR):</label>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  max={due}
                                  step="any"
                                  value={amounts[order.id] ?? ''}
                                  onChange={(e) =>
                                    setAmounts((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  className="w-36 px-3 py-1.5 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                                />
                                {due > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAmounts((prev) => ({
                                        ...prev,
                                        [order.id]: String(due),
                                      }))
                                    }
                                    className="min-h-[34px] px-2.5 text-xs text-[#785D2A] border border-[#E7E0D3] bg-white rounded-md hover:bg-[#F2EDE4]"
                                  >
                                    Full Due
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Payment Method, Deliver Toggle & Notes */}
            {eligibleOrders.length > 0 && (
              <div className="space-y-3.5 pt-2 border-t border-[#E7E0D3]">
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#6B655B] mb-1">
                      Payment Method
                    </label>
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

                  <div className="flex items-end">
                    <label className="w-full min-h-[44px] px-3 py-2 bg-[#FAF8F4] border border-[#E7E0D3] rounded-md flex items-center gap-2.5 text-xs font-medium text-[#1C1B19] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={markDelivered}
                        onChange={(e) => setMarkDelivered(e.target.checked)}
                        className="w-4 h-4 accent-[#1C1B19]"
                      />
                      Mark selected orders Delivered
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6B655B] mb-1">
                    Receipt Note (optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g., Handed over to brother, garaged in cotton bag"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E7E0D3]">
                  <div>
                    <div className="text-[11px] text-[#6B655B]">Credit to Shop Purse</div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-[#2E5A44]">
                      {formatPKR(totalSelectedPayment)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={saving}
                      className="min-h-[44px] px-4 text-sm border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving || selectedCount === 0}
                      className="min-h-[44px] px-5 text-sm font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926] disabled:opacity-50"
                    >
                      {saving
                        ? 'Processing...'
                        : markDelivered
                        ? 'Collect & Deliver'
                        : 'Save Payment'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
