import { formatDateShort, formatPKR } from './format';
import type { Order, ShopSettings, Customer, DeliveryReceiptSummary } from '../types';

export type WhatsAppTemplate = 'status' | 'pickup' | 'balance';

/**
 * Normalizes Pakistani & international phone numbers for https://wa.me/<digits>.
 * Converts local "0300-1234567" -> "923001234567".
 */
export function normalizeWhatsAppNumber(rawPhone: string | undefined | null): string {
  if (!rawPhone) return '';
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = `92${digits.slice(1)}`;
  } else if (digits.length === 10 && digits.startsWith('3')) {
    digits = `92${digits}`;
  }
  return digits;
}

export function buildWhatsAppOrderMessage(
  order: Order,
  shop: ShopSettings,
  template: WhatsAppTemplate = 'status',
): string {
  const header = `*${shop.brandName}*`;
  const footer = [
    shop.address ? `Location: ${shop.address}, ${shop.city}` : '',
    shop.phone ? `Contact: ${shop.phone}` : '',
    'Thank you for choosing Well Stitch Tailor.',
  ]
    .filter(Boolean)
    .join('\n');

  if (template === 'pickup') {
    return [
      header,
      `Assalam-o-Alaikum ${order.customerName},`,
      '',
      `Your bespoke order *${order.orderNumber}* (${order.suitCount} suit${order.suitCount > 1 ? 's' : ''} · ${order.category}) is *${order.status}* and ready for pickup.`,
      order.remainingBalance > 0
        ? `Remaining Balance: *${formatPKR(order.remainingBalance)}*`
        : 'Payment Status: *Fully Paid*',
      '',
      footer,
    ].join('\n');
  }

  if (template === 'balance') {
    return [
      header,
      `Assalam-o-Alaikum ${order.customerName},`,
      '',
      `Friendly payment reminder for order *${order.orderNumber}*:`,
      `Total: ${formatPKR(order.totalAmount)}`,
      `Paid: ${formatPKR(order.advancePaid)}`,
      `Remaining Balance Due: *${formatPKR(order.remainingBalance)}*`,
      `Delivery Date: ${formatDateShort(order.deliveryDate)}`,
      '',
      footer,
    ].join('\n');
  }

  return [
    header,
    `Order Slip: ${order.orderNumber}`,
    `Customer: ${order.customerName}`,
    `Category: ${order.category} (${order.suitCount} suit${order.suitCount > 1 ? 's' : ''})`,
    `Fabric: ${order.fabricType}${order.fabricColor ? ` — ${order.fabricColor}` : ''}`,
    `Current Stage: *${order.status}*`,
    `Delivery Date: ${formatDateShort(order.deliveryDate)}`,
    `Total: ${formatPKR(order.totalAmount)}`,
    `Advance Paid: ${formatPKR(order.advancePaid)}`,
    `Balance Due: *${formatPKR(order.remainingBalance)}*`,
    '',
    footer,
  ].join('\n');
}

export function buildWhatsAppUrl(rawPhone: string | undefined | null, message: string): string {
  const digits = normalizeWhatsAppNumber(rawPhone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildCustomerWhatsAppUrl(customer: Customer, shop: ShopSettings): string {
  const phone = customer.whatsapp || customer.phone;
  const msg = [
    `*${shop.brandName}*`,
    `Assalam-o-Alaikum ${customer.name},`,
    customer.pendingBalance > 0
      ? `Your current atelier balance is *${formatPKR(customer.pendingBalance)}*. Please let us know how we can assist you.`
      : `Thank you for being a valued client at ${shop.brandName}. How may we assist with your next suit?`,
  ].join('\n');
  return buildWhatsAppUrl(phone, msg);
}

/**
 * Triggers native mobile Share Sheet when available (Android/iOS WebView/PWA),
 * falling back cleanly to clipboard copy.
 */
export async function shareOrderSummary(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function buildDeliveryReceiptMessage(
  receipt: DeliveryReceiptSummary,
  shop: ShopSettings,
): string {
  const lineItems = receipt.lines.map((l) => {
    const statusNote = l.remainingBalance === 0 ? 'Fully Paid' : `Bal: ${formatPKR(l.remainingBalance)}`;
    return `• ${l.orderNumber}: Paid ${formatPKR(l.amountPaid)} (${statusNote}) — ${l.newStatus}`;
  });

  return [
    `*${shop.brandName}* — Payment Receipt`,
    `Date: ${formatDateShort(receipt.date)}`,
    `Customer: ${receipt.customerName}`,
    `Ref: ${receipt.ledgerEntryId}`,
    '',
    ...lineItems,
    '',
    `Total Received: *${formatPKR(receipt.totalPaid)}* (${receipt.paymentMethod})`,
    receipt.markedDelivered ? 'Garment Status: *Delivered*' : '',
    receipt.notes ? `Note: ${receipt.notes}` : '',
    '',
    shop.address ? `Location: ${shop.address}, ${shop.city}` : '',
    shop.phone ? `Contact: ${shop.phone}` : '',
    'Thank you for choosing Well Stitch Tailor.',
  ]
    .filter((l, i, arr) => l !== '' || (i > 0 && arr[i - 1] !== ''))
    .join('\n');
}
