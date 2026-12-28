import { useMemo, useState, useEffect, useRef } from 'react';
import { Search, X, MessageCircle, Printer } from 'lucide-react';
import { formatPKR, formatDateShort } from '../lib/format';
import { buildWhatsAppOrderMessage, buildWhatsAppUrl, buildCustomerWhatsAppUrl } from '../lib/whatsapp';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { Order, Customer, ShopSettings } from '../types';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  orders: Order[];
  customers: Customer[];
  shop: ShopSettings;
  onSelectOrder: (order: Order) => void;
  onSelectCustomer: (customerId: string) => void;
}

export function QuickSearchModal({
  open,
  onClose,
  orders,
  customers,
  shop,
  onSelectOrder,
  onSelectCustomer,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
    }
  }, [open]);

  const matchedOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders.slice(0, 6);
    const digits = q.replace(/\D/g, '');
    return orders
      .filter((o) => {
        if (o.orderNumber.toLowerCase().includes(q)) return true;
        if (o.customerName.toLowerCase().includes(q)) return true;
        if (o.customerPhone.toLowerCase().includes(q)) return true;
        if (digits && o.customerPhone.replace(/\D/g, '').includes(digits)) return true;
        return false;
      })
      .slice(0, 12);
  }, [orders, query]);

  const matchedCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/\D/g, '');
    return customers
      .filter((c) => {
        if (c.name.toLowerCase().includes(q)) return true;
        if (c.phone.toLowerCase().includes(q)) return true;
        if ((c.whatsapp || '').toLowerCase().includes(q)) return true;
        if (digits && (c.phone + (c.whatsapp || '')).replace(/\D/g, '').includes(digits)) return true;
        return false;
      })
      .slice(0, 8);
  }, [customers, query]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#1C1B19]/50 backdrop-blur-[2px] flex items-start justify-center sm:pt-16 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
    >
      <div className="w-full h-[calc(100dvh-var(--kb-inset,0px))] sm:h-auto sm:max-h-[calc(82dvh-var(--kb-inset,0px))] sm:max-w-xl bg-[#FAF8F4] sm:rounded-lg shadow-2xl flex flex-col overflow-hidden animate-sheet-up">
        {/* Search header */}
        <div className="pt-safe bg-white border-b border-[#E7E0D3] px-4 py-3 flex items-center gap-3 shrink-0">
          <Search className="w-5 h-5 text-[#785D2A] shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Slip ID, customer name, or WhatsApp..."
            className="flex-1 min-w-0 bg-transparent text-[#1C1B19] placeholder:text-[#948C7F] focus:outline-none text-base"
          />
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]"
            aria-label="Close search"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results */}
        <div className="scroll-body p-4 pb-keyboard-safe space-y-5">
          <div>
            <div className="text-xs font-medium text-[#6B655B] mb-2">
              {query.trim() ? `Matching Orders (${matchedOrders.length})` : 'Recent Orders'}
            </div>
            {matchedOrders.length === 0 ? (
              <div className="bg-white border border-[#E7E0D3] rounded-md p-4 text-xs text-[#6B655B]">
                No orders matched &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="bg-white border border-[#E7E0D3] rounded-md divide-y divide-[#F2EDE4]">
                {matchedOrders.map((o) => {
                  const waHref = buildWhatsAppUrl(
                    o.customerPhone,
                    buildWhatsAppOrderMessage(o, shop, o.remainingBalance > 0 ? 'balance' : 'status'),
                  );
                  return (
                    <div key={o.id} className="p-3.5 flex items-center justify-between gap-3">
                      <button
                        onClick={() => {
                          onSelectOrder(o);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-sm font-medium text-[#1C1B19] truncate">{o.customerName}</div>
                        <div className="text-xs font-mono text-[#6B655B] mt-0.5 truncate">
                          {o.orderNumber} · {o.status} · {formatDateShort(o.deliveryDate)}
                        </div>
                        <div className="text-xs font-mono text-[#785D2A] mt-0.5">
                          {o.remainingBalance > 0 ? `${formatPKR(o.remainingBalance)} due` : 'Paid'}
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#2E5A44] hover:bg-[#F2EDE4] rounded-md"
                          aria-label={`WhatsApp ${o.customerName}`}
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                        <button
                          onClick={() => {
                            onSelectOrder(o);
                            onClose();
                          }}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#1C1B19] hover:bg-[#F2EDE4] rounded-md"
                          aria-label={`Open slip ${o.orderNumber}`}
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {matchedCustomers.length > 0 && (
            <div>
              <div className="text-xs font-medium text-[#6B655B] mb-2">
                Customers ({matchedCustomers.length})
              </div>
              <div className="bg-white border border-[#E7E0D3] rounded-md divide-y divide-[#F2EDE4]">
                {matchedCustomers.map((c) => (
                  <div key={c.id} className="p-3.5 flex items-center justify-between gap-3">
                    <button
                      onClick={() => {
                        onSelectCustomer(c.id);
                        onClose();
                      }}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-sm font-medium text-[#1C1B19] truncate">{c.name}</div>
                      <div className="text-xs font-mono text-[#6B655B] mt-0.5">
                        {c.whatsapp || c.phone}
                      </div>
                    </button>
                    <a
                      href={buildCustomerWhatsAppUrl(c, shop)}
                      target="_blank"
                      rel="noreferrer"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#2E5A44] hover:bg-[#F2EDE4] rounded-md shrink-0"
                      aria-label={`WhatsApp ${c.name}`}
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
