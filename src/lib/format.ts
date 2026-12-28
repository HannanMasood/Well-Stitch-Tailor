import { format, parseISO, differenceInCalendarDays } from 'date-fns';
import type { Order, MeasurementProfile, ShopSettings, PaymentStatus } from '../types';

export function formatPKR(amount: number | undefined | null): string {
  const safe = Number.isFinite(amount) ? Number(amount) : 0;
  return `PKR ${Math.round(safe).toLocaleString('en-PK')}`;
}

export function formatPKRCompact(amount: number): string {
  if (Math.abs(amount) >= 1_000_000) {
    return `Rs ${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `Rs ${(amount / 1_000).toFixed(amount % 1000 === 0 ? 0 : 1)}k`;
  }
  return `Rs ${Math.round(amount)}`;
}

export function formatDateShort(dateStr: string | undefined): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy');
  } catch {
    return dateStr;
  }
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return format(d, 'yyyy-MM-dd');
}

export function daysUntilDelivery(deliveryDate: string): number {
  try {
    return differenceInCalendarDays(parseISO(deliveryDate), new Date());
  } catch {
    return 999;
  }
}

export function computePaymentStatus(total: number, advance: number): PaymentStatus {
  if (total <= 0) return 'Paid';
  if (advance >= total) return 'Paid';
  if (advance > 0) return 'Partial';
  return 'Unpaid';
}

export function generateOrderNumber(existingCount: number): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const seq = String(existingCount + 1).padStart(3, '0');
  const rand = Math.floor(Math.random() * 90 + 10);
  return `WST-${yy}${mm}-${seq}${rand}`;
}

export function convertUnitValue(val: string, from: 'in' | 'cm', to: 'in' | 'cm'): string {
  if (from === to || !val.trim()) return val;
  const num = parseFloat(val);
  if (!Number.isFinite(num)) return val;
  const converted = from === 'in' ? num * 2.54 : num / 2.54;
  return converted.toFixed(1).replace(/\.0$/, '');
}

export function buildWhatsAppSummary(order: Order, shop: ShopSettings): string {
  const lines = [
    `*${shop.brandName}*`,
    `Order Slip: ${order.orderNumber}`,
    `Customer: ${order.customerName}`,
    `Category: ${order.category} (${order.suitCount} suit${order.suitCount > 1 ? 's' : ''})`,
    `Fabric: ${order.fabricType}${order.fabricColor ? ` — ${order.fabricColor}` : ''}`,
    `Status: ${order.status}`,
    `Delivery Date: ${formatDateShort(order.deliveryDate)}`,
    `Total: ${formatPKR(order.totalAmount)}`,
    `Advance Paid: ${formatPKR(order.advancePaid)}`,
    `Balance Due: ${formatPKR(order.remainingBalance)}`,
    '',
    shop.address ? `Location: ${shop.address}, ${shop.city}` : '',
    shop.phone ? `Contact: ${shop.phone}` : '',
    'Thank you for choosing Well Stitch Tailor.',
  ].filter(Boolean);
  return lines.join('\n');
}

export function measurementUnitLabel(profile?: MeasurementProfile | null): string {
  return profile?.unit === 'cm' ? 'cm' : 'in';
}

export function exportSalesCSV(orders: Order[]): void {
  const headers = [
    'Order Number',
    'Order Date',
    'Delivery Date',
    'Customer Name',
    'Phone',
    'Category',
    'Fabric',
    'Suits',
    'Order Status',
    'Payment Method',
    'Payment Status',
    'Stitching Charges (PKR)',
    'Extra Charges (PKR)',
    'Discount (PKR)',
    'Total Amount (PKR)',
    'Advance Paid (PKR)',
    'Remaining Balance (PKR)',
  ];

  const escape = (v: unknown) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = orders.map((o) =>
    [
      o.orderNumber,
      o.orderDate,
      o.deliveryDate,
      o.customerName,
      o.customerPhone,
      o.category,
      o.fabricType,
      o.suitCount,
      o.status,
      o.paymentMethod,
      o.paymentStatus,
      o.stitchingCharges,
      o.extraCharges,
      o.discount,
      o.totalAmount,
      o.advancePaid,
      o.remainingBalance,
    ]
      .map(escape)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `well-stitch-sales-${todayISO()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  brandName: 'Well Stitch Tailor',
  tagline: 'Bespoke Men’s Shalwar Kameez · Karachi',
  phone: '+92 300 2458910',
  whatsapp: '+92 300 2458910',
  address: 'Shop 14, Zamzama Commercial Lane 6, Phase 5 DHA',
  city: 'Karachi',
  currency: 'PKR',
  defaultStitchingRate: 2800,
  formalStitchingRate: 4200,
  weddingStitchingRate: 8500,
  extraWorkRate: 900,
  monthlyExpenseBudget: 185000,
  receiptFooter: 'Please bring this slip at the time of garment pickup. Minor alterations within 7 days are complimentary.',
};
