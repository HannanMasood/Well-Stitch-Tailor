import { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Printer,
  ChevronRight,
  CreditCard,
  Trash2,
  X,
  Edit3,
  MessageCircle,
  Banknote,
  AlertTriangle,
} from 'lucide-react';
import {
  ORDER_STATUS_SEQUENCE,
  ORDER_CATEGORIES,
  FABRIC_TYPES,
  type Order,
  type OrderStatus,
  type OrderCategory,
  type FabricType,
  type PaymentMethod,
  type Customer,
  type MeasurementProfile,
  type ShopSettings,
} from '../types';
import { buildWhatsAppOrderMessage, buildWhatsAppUrl } from '../lib/whatsapp';
import {
  formatPKR,
  formatDateShort,
  todayISO,
  addDaysISO,
  generateOrderNumber,
} from '../lib/format';
import {
  createOrder,
  updateOrderStatus,
  recordOrderPayment,
  updateOrderDetails,
  deleteOrder,
  isNegativeBalanceWarning,
} from '../lib/store';
import {
  generateIdempotencyKey,
  parseStrictPositivePKR,
  validateOrderPricing,
} from '../lib/validation';
import { formatReadableError } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ConfirmDialog } from './ConfirmDialog';
import { ImageField } from './ImageField';

interface OrdersViewProps {
  orders: Order[];
  customers: Customer[];
  measurements: MeasurementProfile[];
  shop: ShopSettings;
  showNewModal: boolean;
  onCloseNewModal: () => void;
  onOpenNewModal: () => void;
  onPrintSlip: (order: Order) => void;
  onOpenDeliveryPayment?: (customerId?: string) => void;
  initialCustomerId?: string;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'];
const PAGE_SIZE = 12;

export function OrdersView({
  orders,
  customers,
  measurements,
  shop,
  showNewModal,
  onCloseNewModal,
  onOpenNewModal,
  onPrintSlip,
  onOpenDeliveryPayment,
  initialCustomerId,
}: OrdersViewProps) {
  const { isOwner } = useAuth();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'All'>('All');
  const [page, setPage] = useState(1);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [deletingOrder, setDeletingOrder] = useState<Order | null>(null);
  const [pendingDeleteNegative, setPendingDeleteNegative] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const paymentKeyRef = useRef(generateIdempotencyKey('pay'));
  useBodyScrollLock(Boolean(paymentOrder));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.fabricType.toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleAdvanceStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatus(order.id, nextStatus);
      showToast(`${order.orderNumber} moved to ${nextStatus}.`, 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentOrder || busy) return;
    const amt = parseStrictPositivePKR(paymentAmount, 10_000_000);
    if (amt === null) {
      showToast('Enter a valid positive payment amount in PKR.', 'error');
      return;
    }
    if (amt > paymentOrder.remainingBalance + 0.01) {
      showToast(`Payment exceeds remaining balance (${formatPKR(paymentOrder.remainingBalance)}).`, 'error');
      return;
    }
    setBusy(true);
    try {
      await recordOrderPayment(paymentOrder, amt, paymentMethod, paymentKeyRef.current);
      paymentKeyRef.current = generateIdempotencyKey('pay');
      showToast('Payment recorded and credited to shop purse.', 'success');
      setPaymentOrder(null);
      setPaymentAmount('');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (allowNegative = false) => {
    if (!deletingOrder || busy) return;
    setBusy(true);
    try {
      await deleteOrder(deletingOrder, allowNegative);
      showToast('Order removed and purse/customer totals reversed.', 'success');
      setDeletingOrder(null);
      setPendingDeleteNegative(null);
    } catch (error) {
      if (isNegativeBalanceWarning(error)) {
        setPendingDeleteNegative(error.projectedBalance);
      } else {
        showToast(formatReadableError(error), 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Status filter tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-md scroll-x-strip no-scrollbar max-w-full">
          {(['All', ...ORDER_STATUS_SEQUENCE] as const).map((st) => (
            <button
              key={st}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white text-[#1C1B19] shadow-xs'
                  : 'text-[#6B655B] hover:text-[#1C1B19]'
              }`}
            >
              {st === 'Finishing / Ironing'
                ? 'Finishing'
                : st === 'Ready for Pickup'
                ? 'Ready'
                : st === 'Delivered / Returned'
                ? 'Delivered'
                : st}
            </button>
          ))}
        </div>
        {onOpenDeliveryPayment && (
          <button
            type="button"
            onClick={() => onOpenDeliveryPayment(undefined)}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#C6A969]/70 text-[#1C1B19] text-xs font-medium rounded-md hover:bg-[#FAF8F4] whitespace-nowrap shrink-0"
          >
            <Banknote className="w-4 h-4 text-[#785D2A]" />
            Delivery Payment
          </button>
        )}
      </div>

      {/* Search & action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#948C7F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by slip, customer, phone, fabric..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] placeholder:text-[#948C7F] focus:border-[#9A7B3E] focus:outline-none"
          />
        </div>
        <button
          onClick={onOpenNewModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 text-[#C6A969]" />
          New Order
        </button>
      </div>

      {/* Orders table */}
      <div className="bg-white border border-[#E7E0D3] rounded-lg overflow-hidden">
        {paginated.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-display text-2xl text-[#1C1B19] mb-1">No orders found</p>
            <p className="text-sm text-[#6B655B] mb-5">
              {search || statusFilter !== 'All'
                ? 'Adjust your filters or create a new tailoring order.'
                : 'Book your first Shalwar Kameez order to start tracking stitching stages.'}
            </p>
            <button
              onClick={onOpenNewModal}
              className="px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors"
            >
              Book Order
            </button>
          </div>
        ) : (
          <>
            {/* Mobile thumb-friendly card list (< md) */}
            <div className="md:hidden divide-y divide-[#F2EDE4]">
              {paginated.map((o) => {
                const idx = ORDER_STATUS_SEQUENCE.indexOf(o.status);
                const nextStatus =
                  idx >= 0 && idx < ORDER_STATUS_SEQUENCE.length - 1
                    ? ORDER_STATUS_SEQUENCE[idx + 1]
                    : null;
                const isTerminal = o.status === 'Delivered / Returned';
                const waUrl = buildWhatsAppUrl(
                  o.customerPhone,
                  buildWhatsAppOrderMessage(
                    o,
                    shop,
                    o.status === 'Ready for Pickup'
                      ? 'pickup'
                      : o.remainingBalance > 0
                      ? 'balance'
                      : 'status',
                  ),
                );

                return (
                  <article key={o.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-base font-medium text-[#1C1B19] truncate">
                          {o.customerName}
                        </div>
                        <div className="font-mono text-xs text-[#6B655B] mt-0.5">
                          {o.orderNumber} · Due {formatDateShort(o.deliveryDate)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-semibold tabular-nums text-[#1C1B19]">
                          {formatPKR(o.totalAmount)}
                        </div>
                        <div
                          className={`font-mono text-xs tabular-nums ${
                            o.remainingBalance > 0 ? 'text-[#9E621C]' : 'text-[#2E5A44]'
                          }`}
                        >
                          {o.remainingBalance > 0 ? `${formatPKR(o.remainingBalance)} due` : 'Paid'}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-[#6B655B]">
                      {o.category} · {o.suitCount} suit{o.suitCount > 1 ? 's' : ''} · {o.fabricType}
                      {o.fabricColor ? ` / ${o.fabricColor}` : ''}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        className={`text-xs font-semibold ${
                          o.status === 'Delivered / Returned'
                            ? 'text-[#2E5A44]'
                            : o.status === 'Ready for Pickup'
                            ? 'text-[#785D2A]'
                            : 'text-[#1C1B19]'
                        }`}
                      >
                        {o.status}
                      </span>
                      {nextStatus && (
                        <button
                          onClick={() => handleAdvanceStatus(o, nextStatus)}
                          className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#F2EDE4] text-[#1C1B19] rounded-md active:scale-[0.98] transition-transform whitespace-nowrap"
                        >
                          <span>Next: {nextStatus.split(' ')[0]}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#785D2A]" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-2 pt-1 border-t border-[#F2EDE4]">
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[44px] flex items-center justify-center gap-1 text-xs font-medium text-[#2E5A44] rounded-md hover:bg-[#FAF8F4]"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WA</span>
                      </a>
                      <button
                        onClick={() => onPrintSlip(o)}
                        className="min-h-[44px] flex items-center justify-center gap-1 text-xs font-medium text-[#1C1B19] rounded-md hover:bg-[#FAF8F4]"
                      >
                        <Printer className="w-4 h-4 text-[#785D2A]" />
                        <span>Slip</span>
                      </button>
                      {o.remainingBalance > 0 ? (
                        <button
                          onClick={() => {
                            setPaymentOrder(o);
                            setPaymentAmount(String(o.remainingBalance));
                            setPaymentMethod(o.paymentMethod);
                          }}
                          className="min-h-[44px] flex items-center justify-center gap-1 text-xs font-medium text-[#1C1B19] rounded-md hover:bg-[#FAF8F4]"
                        >
                          <CreditCard className="w-4 h-4 text-[#2E5A44]" />
                          <span>Pay</span>
                        </button>
                      ) : (
                        <span className="min-h-[44px] flex items-center justify-center text-xs text-[#948C7F]">
                          Settled
                        </span>
                      )}
                      {(!isTerminal || isOwner) ? (
                        <button
                          onClick={() => setEditingOrder(o)}
                          className="min-h-[44px] flex items-center justify-center gap-1 text-xs font-medium text-[#6B655B] rounded-md hover:bg-[#FAF8F4]"
                        >
                          <Edit3 className="w-4 h-4" />
                          <span>Edit</span>
                        </button>
                      ) : (
                        <span className="min-h-[44px] flex items-center justify-center text-xs text-[#948C7F]">
                          Locked
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop table (md+) */}
            <div className="hidden md:block scroll-x-strip">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E0D3] bg-[#FAF8F4] text-xs font-medium text-[#6B655B]">
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Garment &amp; Fabric</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4">Delivery</th>
                    <th className="py-3 px-4 text-right">Total / Balance</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EDE4] text-sm">
                  {paginated.map((o) => {
                    const idx = ORDER_STATUS_SEQUENCE.indexOf(o.status);
                    const nextStatus =
                      idx >= 0 && idx < ORDER_STATUS_SEQUENCE.length - 1
                        ? ORDER_STATUS_SEQUENCE[idx + 1]
                        : null;
                    const isTerminal = o.status === 'Delivered / Returned';
                    const waUrl = buildWhatsAppUrl(
                      o.customerPhone,
                      buildWhatsAppOrderMessage(
                        o,
                        shop,
                        o.status === 'Ready for Pickup'
                          ? 'pickup'
                          : o.remainingBalance > 0
                          ? 'balance'
                          : 'status',
                      ),
                    );

                    return (
                      <tr key={o.id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono text-xs font-semibold text-[#1C1B19] whitespace-nowrap">
                            {o.orderNumber}
                          </div>
                          <div className="text-xs text-[#6B655B] mt-0.5 whitespace-nowrap">
                            {formatDateShort(o.orderDate)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-medium text-[#1C1B19] whitespace-nowrap">
                            {o.customerName}
                          </div>
                          <div className="font-mono text-xs text-[#6B655B] mt-0.5 whitespace-nowrap">
                            {o.customerPhone}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="text-[#1C1B19] whitespace-nowrap">
                            {o.category} · {o.suitCount} suit{o.suitCount > 1 ? 's' : ''}
                          </div>
                          <div className="text-xs text-[#6B655B] mt-0.5 whitespace-nowrap">
                            {o.fabricType}
                            {o.fabricColor ? ` / ${o.fabricColor}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`text-xs font-medium whitespace-nowrap ${
                                o.status === 'Delivered / Returned'
                                  ? 'text-[#2E5A44]'
                                  : o.status === 'Ready for Pickup'
                                  ? 'text-[#785D2A]'
                                  : 'text-[#1C1B19]'
                              }`}
                            >
                              {o.status}
                            </span>
                            {nextStatus && (
                              <button
                                onClick={() => handleAdvanceStatus(o, nextStatus)}
                                className="inline-flex items-center gap-0.5 text-[11px] text-[#785D2A] hover:text-[#1C1B19] transition-colors whitespace-nowrap"
                                title={`Move to ${nextStatus}`}
                              >
                                Move to {nextStatus.split(' ')[0]}
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top font-mono text-xs text-[#1C1B19] whitespace-nowrap">
                          {formatDateShort(o.deliveryDate)}
                          {o.assignedMaster && (
                            <div className="font-sans text-[#6B655B] mt-0.5">{o.assignedMaster}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold tabular-nums text-[#1C1B19]">
                            {formatPKR(o.totalAmount)}
                          </div>
                          <div
                            className={`font-mono text-xs tabular-nums mt-0.5 ${
                              o.remainingBalance > 0 ? 'text-[#9E621C]' : 'text-[#2E5A44]'
                            }`}
                          >
                            {o.remainingBalance > 0
                              ? `${formatPKR(o.remainingBalance)} due`
                              : 'Paid'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 text-[#2E5A44] hover:bg-[#F2EDE4] rounded transition-colors"
                              title="Send WhatsApp update"
                              aria-label="Send WhatsApp update"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                            <button
                              onClick={() => onPrintSlip(o)}
                              className="p-2 text-[#6B655B] hover:text-[#1C1B19] hover:bg-[#F2EDE4] rounded transition-colors"
                              title="Print receipt or cutting slip"
                              aria-label="Print slip"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {o.remainingBalance > 0 && (
                              <button
                                onClick={() => {
                                  setPaymentOrder(o);
                                  setPaymentAmount(String(o.remainingBalance));
                                  setPaymentMethod(o.paymentMethod);
                                }}
                                className="p-2 text-[#6B655B] hover:text-[#2E5A44] hover:bg-[#F2EDE4] rounded transition-colors"
                                title="Record payment"
                                aria-label="Record payment"
                              >
                                <CreditCard className="w-4 h-4" />
                              </button>
                            )}
                            {(!isTerminal || isOwner) && (
                              <button
                                onClick={() => setEditingOrder(o)}
                                className="p-2 text-[#6B655B] hover:text-[#1C1B19] hover:bg-[#F2EDE4] rounded transition-colors"
                                title="Edit order"
                                aria-label="Edit order"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                            {isOwner && (
                              <button
                                onClick={() => setDeletingOrder(o)}
                                className="p-2 text-[#6B655B] hover:text-[#943232] hover:bg-[#F2EDE4] rounded transition-colors"
                                title="Delete order"
                                aria-label="Delete order"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[#E7E0D3] flex items-center justify-between text-xs text-[#6B655B]">
            <span>
              Page {page} of {totalPages} · {filtered.length} order{filtered.length === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1 border border-[#E7E0D3] rounded hover:bg-[#F2EDE4] disabled:opacity-40"
              >
                Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-3 py-1 border border-[#E7E0D3] rounded hover:bg-[#F2EDE4] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Order Modal */}
      {(showNewModal || editingOrder) && (
        <OrderFormModal
          order={editingOrder}
          customers={customers}
          measurements={measurements}
          ordersCount={orders.length}
          shop={shop}
          defaultCustomerId={initialCustomerId}
          onClose={() => {
            onCloseNewModal();
            setEditingOrder(null);
          }}
        />
      )}

      {/* Record Payment Modal */}
      {paymentOrder && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 sm:p-4 overscroll-none"
          role="dialog"
          aria-modal="true"
          aria-label="Record Payment"
        >
          <div className="w-full max-w-sm bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
            <div className="px-5 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex items-start justify-between shrink-0">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
                  Record Payment
                </h3>
                <p className="text-xs text-[#6B655B] font-mono mt-0.5 tabular-nums">
                  {paymentOrder.orderNumber} · {formatPKR(paymentOrder.remainingBalance)} due
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOrder(null)}
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="scroll-body p-5 pb-keyboard-safe space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6B655B] mb-1">Amount (PKR)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={1}
                  step="any"
                  max={paymentOrder.remainingBalance}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B655B] mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPaymentOrder(null)}
                  className="min-h-[44px] px-4 py-2 text-sm border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926] disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingOrder)}
        title={pendingDeleteNegative !== null ? 'Purse Will Go Negative' : 'Delete Order'}
        description={
          pendingDeleteNegative !== null
            ? `Deleting ${deletingOrder?.orderNumber} reverses its collected payment and will take the shop purse to ${formatPKR(pendingDeleteNegative)}. Confirm to delete anyway?`
            : `Remove order ${deletingOrder?.orderNumber} for ${deletingOrder?.customerName}? The customer's balance and shop purse ledger will be adjusted automatically.`
        }
        confirmLabel={pendingDeleteNegative !== null ? 'Confirm & Delete' : 'Delete Order'}
        destructive
        loading={busy}
        onConfirm={() => handleDelete(pendingDeleteNegative !== null)}
        onCancel={() => {
          setDeletingOrder(null);
          setPendingDeleteNegative(null);
        }}
      />
    </div>
  );
}

function OrderFormModal({
  order,
  customers,
  measurements,
  ordersCount,
  shop,
  defaultCustomerId,
  onClose,
}: {
  order: Order | null;
  customers: Customer[];
  measurements: MeasurementProfile[];
  ordersCount: number;
  shop: ShopSettings;
  defaultCustomerId?: string;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const isEdit = Boolean(order);
  const idempotencyKeyRef = useRef(generateIdempotencyKey(isEdit ? 'adj' : 'ord'));
  const [pendingNegative, setPendingNegative] = useState<number | null>(null);

  const [customerId, setCustomerId] = useState(
    order?.customerId || defaultCustomerId || customers[0]?.id || '',
  );
  const [measurementId, setMeasurementId] = useState(order?.measurementId || '');
  const [category, setCategory] = useState<OrderCategory>(order?.category || 'Daily Wear');
  const [fabricType, setFabricType] = useState<FabricType | 'Customer Own'>(
    order?.fabricType || 'Boski',
  );
  const [fabricColor, setFabricColor] = useState(order?.fabricColor || '');
  const [fabricMeters, setFabricMeters] = useState(String(order?.fabricMeters || 4.5));
  const [suitCount, setSuitCount] = useState(String(order?.suitCount || 1));
  const [status, setStatus] = useState<OrderStatus>(order?.status || 'Fabric Received');
  const [stitchingCharges, setStitchingCharges] = useState(
    String(order?.stitchingCharges ?? shop.defaultStitchingRate),
  );
  const [extraCharges, setExtraCharges] = useState(String(order?.extraCharges ?? 0));
  const [discount, setDiscount] = useState(String(order?.discount ?? 0));
  const [advancePaid, setAdvancePaid] = useState(String(order?.advancePaid ?? 0));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(order?.paymentMethod || 'Cash');
  const [deliveryDate, setDeliveryDate] = useState(order?.deliveryDate || addDaysISO(7));
  const [assignedMaster, setAssignedMaster] = useState(order?.assignedMaster || '');
  const [notes, setNotes] = useState(order?.notes || '');
  const [fabricPhotoUrl, setFabricPhotoUrl] = useState(order?.fabricPhotoUrl || '');
  const [referencePhotoUrl, setReferencePhotoUrl] = useState(order?.referencePhotoUrl || '');
  const [saving, setSaving] = useState(false);

  const customerMeasurements = useMemo(
    () => measurements.filter((m) => m.customerId === customerId),
    [measurements, customerId],
  );

  const handleCategoryChange = (nextCat: OrderCategory) => {
    setCategory(nextCat);
    if (!isEdit) {
      const count = Math.max(1, parseInt(suitCount, 10) || 1);
      const base =
        nextCat === 'Wedding'
          ? shop.weddingStitchingRate
          : nextCat === 'Eid / Formal'
          ? shop.formalStitchingRate
          : shop.defaultStitchingRate;
      setStitchingCharges(String(base * count));
    }
  };

  const totalPreview = Math.max(
    0,
    (parseFloat(stitchingCharges) || 0) +
      (parseFloat(extraCharges) || 0) -
      (parseFloat(discount) || 0),
  );
  const balancePreview = Math.max(0, totalPreview - (parseFloat(advancePaid) || 0));

  const submitOrder = async (allowNegative: boolean) => {
    if (saving) return;
    const customer = customers.find((c) => c.id === customerId);
    if (!customer && !isEdit) {
      showToast('Create a customer first before booking an order.', 'error');
      return;
    }

    const pricing = validateOrderPricing({
      stitchingCharges,
      extraCharges,
      discount,
      advancePaid,
      fabricMeters,
      suitCount,
    });
    if (pricing.error) {
      showToast(pricing.error, 'error');
      return;
    }

    setSaving(true);
    try {
      const linkedMeas = measurements.find((m) => m.id === measurementId);
      if (isEdit && order) {
        await updateOrderDetails(
          order.id,
          order,
          {
            category,
            fabricType,
            fabricColor,
            fabricMeters: pricing.fabricMeters,
            suitCount: pricing.suitCount,
            status,
            stitchingCharges: pricing.stitchingCharges,
            extraCharges: pricing.extraCharges,
            discount: pricing.discount,
            advancePaid: pricing.advancePaid,
            paymentMethod,
            deliveryDate,
            assignedMaster,
            notes,
            fabricPhotoUrl,
            referencePhotoUrl,
          },
          idempotencyKeyRef.current,
          allowNegative,
        );
        showToast(`Order ${order.orderNumber} updated.`, 'success');
      } else if (customer) {
        const orderNumber = generateOrderNumber(ordersCount);
        await createOrder(
          {
            orderNumber,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
            measurementId: linkedMeas?.id || '',
            measurementLabel: linkedMeas ? `${linkedMeas.label} v${linkedMeas.version}` : '',
            category,
            fabricType,
            fabricColor,
            fabricMeters: pricing.fabricMeters,
            suitCount: pricing.suitCount,
            status,
            stitchingCharges: pricing.stitchingCharges,
            extraCharges: pricing.extraCharges,
            discount: pricing.discount,
            advancePaid: pricing.advancePaid,
            paymentMethod,
            orderDate: todayISO(),
            deliveryDate,
            assignedMaster,
            notes,
            fabricPhotoUrl,
            referencePhotoUrl,
          },
          idempotencyKeyRef.current,
        );
        showToast(
          pricing.advancePaid > 0
            ? `Order ${orderNumber} created & advance added to purse.`
            : `Order ${orderNumber} created.`,
          'success',
        );
      }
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
    await submitOrder(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 sm:p-6 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? `Edit ${order?.orderNumber}` : 'New Tailoring Order'}
    >
      <div className="w-full max-w-2xl bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        <div className="px-5 sm:px-6 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
              {isEdit ? `Edit ${order?.orderNumber}` : 'New Tailoring Order'}
            </h3>
            <p className="text-xs text-[#6B655B]">Pricing in PKR · linked customer ledger</p>
          </div>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="scroll-body p-5 sm:p-6 pb-keyboard-safe space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Customer</label>
              <select
                value={customerId}
                disabled={isEdit}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  setMeasurementId('');
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
                required
              >
                {customers.length === 0 && <option value="">No customers yet</option>}
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">
                Measurement Profile
              </label>
              <select
                value={measurementId}
                onChange={(e) => setMeasurementId(e.target.value)}
                disabled={isEdit}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
              >
                <option value="">Link later / unlinked</option>
                {customerMeasurements.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} (v{m.version} · {m.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as OrderCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              >
                {ORDER_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Fabric Type</label>
              <select
                value={fabricType}
                onChange={(e) => setFabricType(e.target.value as FabricType | 'Customer Own')}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              >
                {FABRIC_TYPES.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
                <option value="Customer Own">Customer Own</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Suits</label>
              <input
                type="number"
                min={1}
                max={50}
                value={suitCount}
                onChange={(e) => setSuitCount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Fabric Color</label>
              <input
                type="text"
                value={fabricColor}
                onChange={(e) => setFabricColor(e.target.value)}
                placeholder="e.g., Warm Ivory"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Meters Received</label>
              <input
                type="number"
                step="0.25"
                min={0}
                value={fabricMeters}
                onChange={(e) => setFabricMeters(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Delivery Date</label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Workflow Stage</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              >
                {ORDER_STATUS_SEQUENCE.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Assigned Master</label>
              <input
                type="text"
                value={assignedMaster}
                onChange={(e) => setAssignedMaster(e.target.value)}
                placeholder="e.g., Ustad Rasheed"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
          </div>

          {/* Pricing Section */}
          <div className="pt-4 border-t border-[#E7E0D3] space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#6B655B] mb-1">Stitching (PKR)</label>
                <input
                  type="number"
                  min={0}
                  value={stitchingCharges}
                  onChange={(e) => setStitchingCharges(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B655B] mb-1">Extra / Design</label>
                <input
                  type="number"
                  min={0}
                  value={extraCharges}
                  onChange={(e) => setExtraCharges(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B655B] mb-1">Discount</label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6B655B] mb-1">Advance Paid</label>
                <input
                  type="number"
                  min={0}
                  max={totalPreview}
                  value={advancePaid}
                  onChange={(e) => {
                    setAdvancePaid(e.target.value);
                    setPendingNegative(null);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FAF8F4] border border-[#E7E0D3] rounded-md px-4 py-3">
              <div className="flex items-center gap-3">
                <label className="text-xs font-medium text-[#6B655B]">Method:</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="px-2.5 py-1 text-xs bg-white border border-[#E7E0D3] rounded focus:border-[#9A7B3E] focus:outline-none"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-5 text-xs font-mono tabular-nums">
                <span className="text-[#6B655B]">
                  Total: <strong className="text-[#1C1B19]">{formatPKR(totalPreview)}</strong>
                </span>
                <span className="text-[#785D2A]">
                  Balance: <strong>{formatPKR(balancePreview)}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <ImageField
              label="Fabric Intake Photo (optional)"
              folder="fabrics"
              value={fabricPhotoUrl}
              onChange={setFabricPhotoUrl}
            />
            <ImageField
              label="Collar / Cuff Reference Shot (optional)"
              folder="references"
              value={referencePhotoUrl}
              onChange={setReferencePhotoUrl}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Fitting instructions, thread preferences, urgency notes..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none resize-none"
            />
          </div>

          {pendingNegative !== null && (
            <div className="p-3.5 bg-[#FDF3F2] border border-[#E8C5C2] rounded-md space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-[#943232]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Lowering the paid amount reverses the prior purse credit and will bring the shop purse to {formatPKR(pendingNegative)}. Confirm to save anyway.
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
                  onClick={() => submitOrder(true)}
                  disabled={saving}
                  className="min-h-[38px] px-3 text-xs font-medium bg-[#943232] text-white rounded-md hover:bg-[#7A2828] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Confirm & Update'}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-sm border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || (!isEdit && customers.length === 0)}
              className="px-5 py-2 text-sm font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926] disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
