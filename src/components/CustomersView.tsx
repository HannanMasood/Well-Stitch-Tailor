import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Edit3,
  Trash2,
  X,
  Star,
  Layers,
  Ruler,
  MessageCircle,
} from 'lucide-react';
import {
  FABRIC_TYPES,
  type Customer,
  type FabricIntake,
  type FabricType,
  type FabricIntakeStatus,
  type ShopSettings,
} from '../types';
import { formatPKR, formatDateShort, todayISO } from '../lib/format';
import { buildCustomerWhatsAppUrl } from '../lib/whatsapp';
import {
  createCustomer,
  updateCustomer,
  deleteCustomer,
  listFabricIntakes,
  createFabricIntake,
  updateFabricIntakeStatus,
  deleteFabricIntake,
} from '../lib/store';
import { validateCustomerInput } from '../lib/validation';
import { formatReadableError } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ConfirmDialog } from './ConfirmDialog';
import { ImageField } from './ImageField';

interface CustomersViewProps {
  customers: Customer[];
  shop: ShopSettings;
  onBookOrderForCustomer: (customerId: string) => void;
  onManageMeasurements: (customerId: string) => void;
}

const FABRIC_STATUSES: FabricIntakeStatus[] = [
  'In Storage',
  'Assigned to Order',
  'Returned to Customer',
  'Consumed',
];

export function CustomersView({
  customers,
  shop,
  onBookOrderForCustomer,
  onManageMeasurements,
}: CustomersViewProps) {
  const { isOwner } = useAuth();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [vipOnly, setVipOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(customers[0]?.id || null);
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);

  const [intakes, setIntakes] = useState<FabricIntake[]>([]);
  const [loadingIntakes, setLoadingIntakes] = useState(false);
  const [showIntakeModal, setShowIntakeModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (vipOnly && !c.isVip) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.cnic || '').toLowerCase().includes(q)
      );
    });
  }, [customers, search, vipOnly]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) || filtered[0] || null,
    [customers, selectedId, filtered],
  );

  useEffect(() => {
    if (!selectedCustomer) {
      setIntakes([]);
      return;
    }
    let active = true;
    setLoadingIntakes(true);
    listFabricIntakes(selectedCustomer.id)
      .then((rows) => {
        if (active) setIntakes(rows);
      })
      .catch((error) => {
        if (active) showToast(formatReadableError(error), 'error');
      })
      .finally(() => {
        if (active) setLoadingIntakes(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCustomer?.id, showToast]);

  const handleDeleteCustomer = async () => {
    if (!deletingCustomer) return;
    setBusy(true);
    try {
      await deleteCustomer(deletingCustomer.id);
      showToast(`${deletingCustomer.name} removed.`, 'success');
      if (selectedId === deletingCustomer.id) setSelectedId(null);
      setDeletingCustomer(null);
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleIntakeStatus = async (intake: FabricIntake, status: FabricIntakeStatus) => {
    if (!selectedCustomer) return;
    try {
      await updateFabricIntakeStatus(selectedCustomer.id, intake.id, status);
      setIntakes((prev) => prev.map((i) => (i.id === intake.id ? { ...i, status } : i)));
      showToast(`Fabric marked ${status}.`, 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    }
  };

  const handleDeleteIntake = async (intakeId: string) => {
    if (!selectedCustomer) return;
    try {
      await deleteFabricIntake(selectedCustomer.id, intakeId);
      setIntakes((prev) => prev.filter((i) => i.id !== intakeId));
      showToast('Fabric intake entry removed.', 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#948C7F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, CNIC..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] placeholder:text-[#948C7F] focus:border-[#9A7B3E] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-md">
            <button
              onClick={() => setVipOnly(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                !vipOnly ? 'bg-white text-[#1C1B19] shadow-xs' : 'text-[#6B655B]'
              }`}
            >
              All ({customers.length})
            </button>
            <button
              onClick={() => setVipOnly(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                vipOnly ? 'bg-white text-[#1C1B19] shadow-xs' : 'text-[#6B655B]'
              }`}
            >
              VIP Clients
            </button>
          </div>
        </div>

        <button
          onClick={() => {
            setEditingCustomer(null);
            setShowModal(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 text-[#C6A969]" />
          Add Customer
        </button>
      </div>

      {/* Split Master-Detail layout */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Directory list */}
        <div className="lg:col-span-5 bg-white border border-[#E7E0D3] rounded-lg overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-display text-2xl text-[#1C1B19] mb-1">No customers yet</p>
              <p className="text-sm text-[#6B655B] mb-4">
                Add your first client to track orders, measurements, and fabric intake.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F2EDE4] lg:max-h-[calc(100dvh-220px)] lg:overflow-y-auto lg:overscroll-contain">
              {filtered.map((c) => {
                const active = selectedCustomer?.id === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${
                      active ? 'bg-[#F2EDE4]/80' : 'hover:bg-[#FAF8F4]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium text-[#1C1B19] truncate">
                            {c.name}
                          </span>
                          {c.isVip && (
                            <Star className="w-3.5 h-3.5 text-[#9A7B3E] fill-[#9A7B3E] shrink-0" />
                          )}
                        </div>
                        <div className="font-mono text-xs text-[#6B655B] mt-0.5">{c.phone}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-medium tabular-nums text-[#1C1B19]">
                          {c.totalOrders} order{c.totalOrders === 1 ? '' : 's'}
                        </div>
                        {c.pendingBalance > 0 && (
                          <div className="font-mono text-[11px] tabular-nums text-[#9E621C]">
                            {formatPKR(c.pendingBalance)} due
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Customer Detail & Fabric Intake */}
        <div className="lg:col-span-7 space-y-5">
          {!selectedCustomer ? (
            <div className="bg-white border border-[#E7E0D3] rounded-lg p-12 text-center text-sm text-[#6B655B]">
              Select a customer from the directory to view details and log customer-supplied fabric.
            </div>
          ) : (
            <>
              <section className="bg-white border border-[#E7E0D3] rounded-lg p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E7E0D3]">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-3xl font-semibold text-[#1C1B19]">
                        {selectedCustomer.name}
                      </h2>
                      {selectedCustomer.isVip && (
                        <span className="text-xs font-medium text-[#785D2A]">· VIP Client</span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[#6B655B] mt-1">
                      {selectedCustomer.phone}
                      {selectedCustomer.cnic ? ` · CNIC ${selectedCustomer.cnic}` : ''}
                    </div>
                    {selectedCustomer.address && (
                      <div className="text-xs text-[#6B655B] mt-1">{selectedCustomer.address}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={buildCustomerWhatsAppUrl(selectedCustomer, shop)}
                      target="_blank"
                      rel="noreferrer"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#2E5A44] border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
                      title="Message on WhatsApp"
                      aria-label="Message customer on WhatsApp"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                    <button
                      onClick={() => {
                        setEditingCustomer(selectedCustomer);
                        setShowModal(true);
                      }}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19] border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
                      title="Edit customer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {isOwner && (
                      <button
                        onClick={() => setDeletingCustomer(selectedCustomer)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B655B] hover:text-[#943232] border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
                        title="Delete customer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 py-4 border-b border-[#E7E0D3]">
                  <div>
                    <div className="text-xs text-[#6B655B]">Total Orders</div>
                    <div className="font-mono text-xl font-semibold tabular-nums text-[#1C1B19] mt-0.5">
                      {selectedCustomer.totalOrders}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#6B655B]">Lifetime Spend</div>
                    <div className="font-mono text-xl font-semibold tabular-nums text-[#1C1B19] mt-0.5">
                      {formatPKR(selectedCustomer.lifetimeSpend)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#6B655B]">Pending Balance</div>
                    <div
                      className={`font-mono text-xl font-semibold tabular-nums mt-0.5 ${
                        selectedCustomer.pendingBalance > 0 ? 'text-[#9E621C]' : 'text-[#2E5A44]'
                      }`}
                    >
                      {formatPKR(selectedCustomer.pendingBalance)}
                    </div>
                  </div>
                </div>

                {selectedCustomer.notes && (
                  <p className="text-sm text-[#6B655B] mt-4 leading-relaxed">
                    {selectedCustomer.notes}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 mt-5">
                  <button
                    onClick={() => onBookOrderForCustomer(selectedCustomer.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C6A969]" />
                    New Order
                  </button>
                  <button
                    onClick={() => onManageMeasurements(selectedCustomer.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#E7E0D3] text-[#1C1B19] text-xs font-medium rounded-md hover:bg-[#F2EDE4] transition-colors whitespace-nowrap"
                  >
                    <Ruler className="w-3.5 h-3.5 text-[#785D2A]" />
                    Measurements
                  </button>
                  <button
                    onClick={() => setShowIntakeModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F2EDE4] text-[#1C1B19] text-xs font-medium rounded-md hover:bg-[#E7E0D3] transition-colors whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#785D2A]" />
                    Log Fabric Intake
                  </button>
                </div>
              </section>

              {/* Fabric Intake Log */}
              <section className="bg-white border border-[#E7E0D3] rounded-lg p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
                      Fabric Intake Log
                    </h3>
                    <p className="text-xs text-[#6B655B]">
                      Customer-supplied cloth meterage, defects, photos &amp; return status
                    </p>
                  </div>
                  <button
                    onClick={() => setShowIntakeModal(true)}
                    className="text-xs font-medium text-[#785D2A] hover:text-[#1C1B19] whitespace-nowrap"
                  >
                    + Log Cloth
                  </button>
                </div>

                {loadingIntakes ? (
                  <div className="py-6 text-xs text-[#6B655B]">Loading fabric logs...</div>
                ) : intakes.length === 0 ? (
                  <div className="py-8 text-center border border-dashed border-[#E7E0D3] rounded-md text-xs text-[#6B655B]">
                    No customer-supplied fabric logged yet for {selectedCustomer.name}.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F2EDE4]">
                    {intakes.map((fi) => (
                      <div key={fi.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
                        {fi.photoUrl && (
                          <div className="w-16 h-12 rounded overflow-hidden bg-[#F2EDE4] shrink-0">
                            <img
                              src={fi.photoUrl}
                              alt={`${fi.fabricType} fabric`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-[#1C1B19]">
                            {fi.fabricType} · {fi.color}
                          </div>
                          <div className="text-xs text-[#6B655B] font-mono mt-0.5">
                            {fi.metersReceived} {fi.unit} · Received {formatDateShort(fi.receivedDate)}
                          </div>
                          {fi.defectNotes && (
                            <div className="text-xs text-[#6B655B] mt-1">{fi.defectNotes}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={fi.status}
                            onChange={(e) =>
                              handleIntakeStatus(fi, e.target.value as FabricIntakeStatus)
                            }
                            className="px-2.5 py-1.5 text-xs bg-[#FAF8F4] border border-[#E7E0D3] rounded focus:border-[#9A7B3E] focus:outline-none"
                          >
                            {FABRIC_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                          {isOwner && (
                            <button
                              onClick={() => handleDeleteIntake(fi.id)}
                              className="p-1.5 text-[#6B655B] hover:text-[#943232]"
                              aria-label="Delete fabric intake"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      {/* Add/Edit Customer Modal */}
      {showModal && (
        <CustomerFormModal
          customer={editingCustomer}
          onClose={() => {
            setShowModal(false);
            setEditingCustomer(null);
          }}
          onCreated={(id) => setSelectedId(id)}
        />
      )}

      {/* Fabric Intake Modal */}
      {showIntakeModal && selectedCustomer && (
        <FabricIntakeModal
          customer={selectedCustomer}
          onClose={() => setShowIntakeModal(false)}
          onSaved={async () => {
            const rows = await listFabricIntakes(selectedCustomer.id);
            setIntakes(rows);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingCustomer)}
        title="Delete Customer"
        description={`Delete ${deletingCustomer?.name}? Existing orders will remain in the ledger, but the directory profile will be removed.`}
        confirmLabel="Delete Customer"
        destructive
        loading={busy}
        onConfirm={handleDeleteCustomer}
        onCancel={() => setDeletingCustomer(null)}
      />
    </div>
  );
}

function CustomerFormModal({
  customer,
  onClose,
  onCreated,
}: {
  customer: Customer | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const [name, setName] = useState(customer?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '+92 ');
  const [whatsapp, setWhatsapp] = useState(customer?.whatsapp || '');
  const [cnic, setCnic] = useState(customer?.cnic || '');
  const [address, setAddress] = useState(customer?.address || '');
  const [notes, setNotes] = useState(customer?.notes || '');
  const [isVip, setIsVip] = useState(customer?.isVip || false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateCustomerInput({ name, phone });
    if (err) {
      showToast(err, 'error');
      return;
    }
    setSaving(true);
    try {
      if (customer) {
        await updateCustomer(customer.id, { name, phone, whatsapp, cnic, address, notes, isVip });
        showToast('Customer profile updated.', 'success');
      } else {
        const id = await createCustomer({ name, phone, whatsapp, cnic, address, notes, isVip });
        showToast('Customer added to directory.', 'success');
        onCreated(id);
      }
      onClose();
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={customer ? 'Edit Customer' : 'Add New Customer'}
    >
      <div className="w-full max-w-lg bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        <div className="px-5 sm:px-6 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex items-center justify-between shrink-0">
          <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
            {customer ? 'Edit Customer' : 'Add New Customer'}
          </h3>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="scroll-body p-5 sm:p-6 pb-keyboard-safe space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Fahad Siddiqui"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">WhatsApp (optional)</label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Defaults to phone"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">CNIC (optional)</label>
              <input
                type="text"
                value={cnic}
                onChange={(e) => setCnic(e.target.value)}
                placeholder="42301-XXXXXXX-X"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Address / Area</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="DHA, Clifton, PECHS, Gulshan..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Fit preferences, collar requests, delivery instructions..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none resize-none"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-[#1C1B19] cursor-pointer">
            <input
              type="checkbox"
              checked={isVip}
              onChange={(e) => setIsVip(e.target.checked)}
              className="accent-[#9A7B3E]"
            />
            Tag as VIP Client
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926] disabled:opacity-60"
            >
              {saving ? 'Saving...' : customer ? 'Save Changes' : 'Add Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function FabricIntakeModal({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const [fabricType, setFabricType] = useState<FabricType>('Boski');
  const [metersReceived, setMetersReceived] = useState('4.5');
  const [unit, setUnit] = useState<'meters' | 'yards'>('meters');
  const [color, setColor] = useState('');
  const [defectNotes, setDefectNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [status, setStatus] = useState<FabricIntakeStatus>('In Storage');
  const [receivedDate, setReceivedDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!color.trim()) {
      showToast('Enter the fabric color or shade.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createFabricIntake(customer.id, {
        fabricType,
        metersReceived: parseFloat(metersReceived) || 4.5,
        unit,
        color,
        defectNotes,
        photoUrl,
        status,
        receivedDate,
      });
      await onSaved();
      showToast('Fabric intake logged.', 'success');
      onClose();
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Log Fabric Intake"
    >
      <div className="w-full max-w-lg bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        <div className="px-5 sm:px-6 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">Log Fabric Intake</h3>
            <p className="text-xs text-[#6B655B]">{customer.name}</p>
          </div>
          <button onClick={onClose} className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#6B655B] hover:text-[#1C1B19]" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="scroll-body p-5 sm:p-6 pb-keyboard-safe space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Fabric Type</label>
              <select
                value={fabricType}
                onChange={(e) => setFabricType(e.target.value as FabricType)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              >
                {FABRIC_TYPES.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Color / Shade</label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g., Warm Ivory"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Length</label>
              <input
                type="number"
                step="0.25"
                min="0.25"
                value={metersReceived}
                onChange={(e) => setMetersReceived(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'meters' | 'yards')}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              >
                <option value="meters">Meters</option>
                <option value="yards">Yards</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Date</label>
              <input
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Storage / Return Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as FabricIntakeStatus)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
            >
              {FABRIC_STATUSES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Defect / Stain Notes</label>
            <textarea
              rows={2}
              value={defectNotes}
              onChange={(e) => setDefectNotes(e.target.value)}
              placeholder="Note weave pulls, stains, shrinkage status, or selvedge marks..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none resize-none"
            />
          </div>

          <ImageField
            label="Fabric Photo (optional)"
            folder="fabrics"
            value={photoUrl}
            onChange={setPhotoUrl}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Fabric Log'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
