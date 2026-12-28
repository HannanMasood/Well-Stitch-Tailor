import { useState } from 'react';
import { X, Printer, Copy, Check, Share2, MessageCircle } from 'lucide-react';
import { formatPKR, formatDateShort } from '../lib/format';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  shareOrderSummary,
  type WhatsAppTemplate,
} from '../lib/whatsapp';
import { useToast } from '../context/ToastContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { BrandLogo } from './BrandLogo';
import type { Order, MeasurementProfile, ShopSettings } from '../types';

interface PrintableSlipModalProps {
  order: Order;
  measurement?: MeasurementProfile | null;
  shop: ShopSettings;
  onClose: () => void;
}

export function PrintableSlipModal({
  order,
  measurement,
  shop,
  onClose,
}: PrintableSlipModalProps) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const [slipType, setSlipType] = useState<'receipt' | 'master'>('receipt');
  const [hidePricesOnMaster, setHidePricesOnMaster] = useState(true);
  const [waTemplate, setWaTemplate] = useState<WhatsAppTemplate>(
    order.status === 'Ready for Pickup'
      ? 'pickup'
      : order.remainingBalance > 0
      ? 'balance'
      : 'status',
  );
  const [copied, setCopied] = useState(false);

  const summaryMessage = buildWhatsAppOrderMessage(order, shop, waTemplate);
  const whatsappUrl = buildWhatsAppUrl(order.customerPhone, summaryMessage);

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(summaryMessage);
      setCopied(true);
      showToast('WhatsApp message copied.', 'success');
      setTimeout(() => setCopied(false), 2400);
    } catch {
      showToast('Could not copy automatically. Please copy manually.', 'error');
    }
  };

  const handleShare = async () => {
    const result = await shareOrderSummary(
      `${shop.brandName} — ${order.orderNumber}`,
      summaryMessage,
    );
    if (result === 'copied') {
      showToast('Summary copied for sharing.', 'success');
    } else if (result === 'failed') {
      showToast('Sharing unavailable on this device.', 'error');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/55 backdrop-blur-[2px] sm:p-6 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Receipt and cutting slip"
    >
      <div className="w-full max-w-2xl bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        {/* Controls header (hidden during print) */}
        <div className="no-print px-4 sm:px-5 py-3.5 bg-[#FAF8F4] border-b border-[#E7E0D3] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-md">
              <button
                onClick={() => setSlipType('receipt')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  slipType === 'receipt'
                    ? 'bg-white text-[#1C1B19] shadow-xs'
                    : 'text-[#6B655B] hover:text-[#1C1B19]'
                }`}
              >
                Customer Receipt
              </button>
              <button
                onClick={() => setSlipType('master')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  slipType === 'master'
                    ? 'bg-white text-[#1C1B19] shadow-xs'
                    : 'text-[#6B655B] hover:text-[#1C1B19]'
                }`}
              >
                Master Cutting Slip
              </button>
            </div>
            <button
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]"
              aria-label="Close slip"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {slipType === 'master' && (
            <label className="inline-flex items-center gap-2 text-xs text-[#6B655B] cursor-pointer min-h-[32px]">
              <input
                type="checkbox"
                checked={hidePricesOnMaster}
                onChange={(e) => setHidePricesOnMaster(e.target.checked)}
                className="accent-[#1C1B19] w-4 h-4"
              />
              Hide prices on Master / Karigar cutting slip
            </label>
          )}
        </div>

        {/* Printable Document Surface */}
        <div className="scroll-body">
          <div className="print-slip-surface p-5 sm:p-8 text-[#1C1B19]">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#1C1B19]">
              <div className="flex items-start gap-3.5 min-w-0">
                <BrandLogo
                  hd
                  className="w-16 h-16 sm:w-[72px] sm:h-[72px] shrink-0"
                  alt={`${shop.brandName} logo`}
                />
                <div className="min-w-0 pt-0.5">
                  <div className="font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-none truncate">
                    {shop.brandName}
                  </div>
                  <p className="text-xs text-[#6B655B] mt-1">{shop.tagline}</p>
                  <p className="text-xs text-[#6B655B] mt-0.5">
                    {shop.address}, {shop.city} · {shop.phone}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs text-[#6B655B] font-medium">
                  {slipType === 'receipt' ? 'Customer Receipt' : 'Cutting Master Slip'}
                </div>
                <div className="font-mono text-base sm:text-lg font-semibold mt-0.5">{order.orderNumber}</div>
                <div className="text-xs text-[#6B655B] mt-0.5">
                  Booked: {formatDateShort(order.orderDate)}
                </div>
              </div>
            </div>

            {/* Customer & Order Meta */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-[#E7E0D3] text-sm">
              <div>
                <div className="text-xs text-[#6B655B]">Customer</div>
                <div className="font-medium mt-0.5">{order.customerName}</div>
                <div className="font-mono text-xs text-[#6B655B]">{order.customerPhone}</div>
              </div>
              <div>
                <div className="text-xs text-[#6B655B]">Garment</div>
                <div className="font-medium mt-0.5">{order.category}</div>
                <div className="text-xs text-[#6B655B]">
                  {order.suitCount} suit{order.suitCount > 1 ? 's' : ''}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#6B655B]">Fabric</div>
                <div className="font-medium mt-0.5">{order.fabricType}</div>
                <div className="text-xs text-[#6B655B]">
                  {order.fabricColor || '—'}
                  {order.fabricMeters ? ` · ${order.fabricMeters}m` : ''}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#6B655B]">Delivery Date</div>
                <div className="font-semibold font-mono mt-0.5">
                  {formatDateShort(order.deliveryDate)}
                </div>
                <div className="text-xs text-[#785D2A]">{order.status}</div>
              </div>
            </div>

            {/* Measurements section (prominent on Master Cutting Slip) */}
            {slipType === 'master' && (
              <div className="py-5 border-b border-[#E7E0D3]">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <h3 className="font-display text-xl font-semibold">
                    Measurements — {measurement ? `${measurement.label} (v${measurement.version})` : 'Not Linked'}
                  </h3>
                  {measurement && (
                    <span className="text-xs font-mono text-[#6B655B]">
                      Unit: {measurement.unit} · {formatDateShort(measurement.measuredDate)}
                    </span>
                  )}
                </div>

                {measurement ? (
                  <div className="space-y-4 text-xs">
                    <div>
                      <div className="font-medium text-[#6B655B] mb-2">Kameez</div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {[
                          ['Length', measurement.kameez.length],
                          ['Chest', measurement.kameez.chest],
                          ['Waist', measurement.kameez.waist],
                          ['Hip / Daman', measurement.kameez.hip],
                          ['Shoulder', measurement.kameez.shoulder],
                          ['Sleeve', measurement.kameez.sleeveLength],
                          ['Cuff', measurement.kameez.cuff],
                          ['Bicep', measurement.kameez.bicep],
                          ['Collar / Ban', measurement.kameez.collarBan],
                          ['Neck Depth', measurement.kameez.neckDepth],
                        ].map(([k, v]) => (
                          <div key={k} className="border border-[#E7E0D3] rounded p-2">
                            <div className="text-[11px] text-[#6B655B]">{k}</div>
                            <div className="font-mono font-semibold text-sm mt-0.5">{v || '—'}</div>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 text-[#6B655B]">
                        Pockets: Front {measurement.kameez.frontPocket || '—'} · Side {measurement.kameez.sidePocket || '—'} · Back {measurement.kameez.backPocket || '—'} · Daman: {measurement.kameez.damanStyle}
                      </div>
                    </div>

                    <div>
                      <div className="font-medium text-[#6B655B] mb-2">{measurement.shalwar.style}</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          ['Length', measurement.shalwar.length],
                          ['Waist / Nara', measurement.shalwar.waist],
                          ['Paincha', measurement.shalwar.paincha],
                          ['Thigh / Asan', measurement.shalwar.thigh],
                        ].map(([k, v]) => (
                          <div key={k} className="border border-[#E7E0D3] rounded p-2">
                            <div className="text-[11px] text-[#6B655B]">{k}</div>
                            <div className="font-mono font-semibold text-sm mt-0.5">{v || '—'}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-[#FAF8F4] border border-[#E7E0D3] rounded p-3 space-y-1">
                      <div><strong>Collar / Ban:</strong> {measurement.stitchingNotes.collarStyle || '—'}</div>
                      <div><strong>Placket / Patti:</strong> {measurement.stitchingNotes.placket || '—'}</div>
                      <div><strong>Buttons:</strong> {measurement.stitchingNotes.buttons || '—'}</div>
                      <div><strong>Embroidery / Thread:</strong> {measurement.stitchingNotes.embroidery || '—'}</div>
                      <div><strong>Cutting Master Notes:</strong> {measurement.stitchingNotes.cuttingMasterNotes || '—'}</div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#6B655B]">
                    No measurement profile linked to this order. Check the customer record before cutting.
                  </p>
                )}

                {order.assignedMaster && (
                  <div className="mt-4 text-xs text-[#6B655B]">
                    <strong>Assigned Master:</strong> {order.assignedMaster}
                  </div>
                )}
              </div>
            )}

            {/* Pricing Breakdown */}
            {(slipType === 'receipt' || !hidePricesOnMaster) && (
              <div className="py-5 border-b border-[#E7E0D3]">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-[#F2EDE4]">
                    <tr>
                      <td className="py-2 text-[#6B655B]">
                        Stitching Charges ({order.suitCount} suit{order.suitCount > 1 ? 's' : ''})
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {formatPKR(order.stitchingCharges)}
                      </td>
                    </tr>
                    {order.extraCharges > 0 && (
                      <tr>
                        <td className="py-2 text-[#6B655B]">Extra Work / Design Fees</td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {formatPKR(order.extraCharges)}
                        </td>
                      </tr>
                    )}
                    {order.discount > 0 && (
                      <tr>
                        <td className="py-2 text-[#6B655B]">Discount</td>
                        <td className="py-2 text-right font-mono tabular-nums text-[#2E5A44]">
                          - {formatPKR(order.discount)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-2.5 font-semibold text-[#1C1B19]">Total Amount</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatPKR(order.totalAmount)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 text-[#6B655B]">Advance Paid ({order.paymentMethod})</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {formatPKR(order.advancePaid)}
                      </td>
                    </tr>
                    <tr>
                      <td className="pt-3 font-semibold text-[#1C1B19]">Remaining Balance Due</td>
                      <td className="pt-3 text-right font-mono text-lg font-semibold tabular-nums text-[#785D2A]">
                        {formatPKR(order.remainingBalance)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {order.notes && (
              <div className="pt-4 text-xs text-[#6B655B]">
                <strong className="text-[#1C1B19]">Order Notes:</strong> {order.notes}
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-[#E7E0D3] flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-[11px] text-[#6B655B]">
              <p className="max-w-sm leading-relaxed">{shop.receiptFooter}</p>
              <div className="text-right shrink-0">
                <div className="w-36 border-b border-[#1C1B19] mb-1 ml-auto" />
                <div>Authorized Signature</div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile-friendly sticky action sheet footer (hidden on print) */}
        <div className="no-print px-4 sm:px-5 pt-3 pb-safe bg-[#FAF8F4] border-t border-[#E7E0D3] space-y-2.5 shrink-0">
          <div className="flex items-center gap-1.5 scroll-x-strip no-scrollbar">
            <span className="text-[11px] text-[#6B655B] shrink-0 mr-1">WhatsApp:</span>
            {([
              ['status', 'Order Status'],
              ['pickup', 'Pickup Ready'],
              ['balance', 'Balance Due'],
            ] as [WhatsAppTemplate, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setWaTemplate(key)}
                className={`min-h-[34px] px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  waTemplate === key
                    ? 'bg-[#1C1B19] text-[#FAF8F4] border-[#1C1B19]'
                    : 'bg-white text-[#6B655B] border-[#E7E0D3]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pb-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FAF8F4] bg-[#2E5A44] rounded-md hover:bg-[#244836] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1B19] bg-white border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4] transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1B19] bg-white border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4] transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-[#2E5A44]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FAF8F4] bg-[#1C1B19] rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#C6A969]" />
              Print / PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
