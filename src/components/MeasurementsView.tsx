import { useMemo, useState } from 'react';
import { Plus, Copy, Trash2, Edit3, X, Search } from 'lucide-react';
import { formatDateShort, todayISO, convertUnitValue } from '../lib/format';
import {
  createMeasurement,
  updateMeasurement,
  deleteMeasurement,
} from '../lib/store';
import { formatReadableError } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ConfirmDialog } from './ConfirmDialog';
import type {
  Customer,
  MeasurementProfile,
  KameezMeasurements,
  ShalwarMeasurements,
  StitchingNotes,
} from '../types';

interface MeasurementsViewProps {
  customers: Customer[];
  measurements: MeasurementProfile[];
  initialCustomerId?: string;
}

const EMPTY_KAMEEZ: KameezMeasurements = {
  length: '',
  chest: '',
  waist: '',
  hip: '',
  shoulder: '',
  sleeveLength: '',
  cuff: '',
  bicep: '',
  collarBan: '',
  neckDepth: '',
  frontPocket: 'Hidden (No Flap)',
  sidePocket: 'Both Sides',
  backPocket: 'None',
  damanStyle: 'Round',
};

const EMPTY_SHALWAR: ShalwarMeasurements = {
  length: '',
  waist: '',
  paincha: '',
  thigh: '',
  style: 'Shalwar',
};

const EMPTY_NOTES: StitchingNotes = {
  collarStyle: 'Round Ban (Half Collar)',
  placket: 'French Patti, 12"',
  buttons: 'Smoked Horn',
  embroidery: 'None',
  cuttingMasterNotes: '',
};

export function MeasurementsView({
  customers,
  measurements,
  initialCustomerId,
}: MeasurementsViewProps) {
  const { isOwner } = useAuth();
  const { showToast } = useToast();

  const [customerFilter, setCustomerFilter] = useState<string>(initialCustomerId || 'All');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<MeasurementProfile | null>(null);
  const [duplicatingFrom, setDuplicatingFrom] = useState<MeasurementProfile | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [deleting, setDeleting] = useState<MeasurementProfile | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return measurements.filter((m) => {
      if (customerFilter !== 'All' && m.customerId !== customerFilter) return false;
      if (!q) return true;
      return (
        m.customerName.toLowerCase().includes(q) ||
        m.label.toLowerCase().includes(q)
      );
    });
  }, [measurements, customerFilter, search]);

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteMeasurement(deleting.id);
      showToast('Measurement profile deleted.', 'success');
      setDeleting(null);
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-[#948C7F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or profile..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] placeholder:text-[#948C7F] focus:border-[#9A7B3E] focus:outline-none"
            />
          </div>
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
          >
            <option value="All">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <button
          onClick={() => {
            setEditing(null);
            setDuplicatingFrom(null);
            setShowNew(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 text-[#C6A969]" />
          New Measurement
        </button>
      </div>

      {/* Cards grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E7E0D3] rounded-lg p-12 text-center">
          <p className="font-display text-2xl text-[#1C1B19] mb-1">No measurement profiles</p>
          <p className="text-sm text-[#6B655B] mb-5">
            Save versioned Shalwar Kameez dimensions (Regular Daily, Eid / Formal, Wedding) for quick repeat orders.
          </p>
          <button
            onClick={() => setShowNew(true)}
            className="px-4 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926]"
          >
            Add First Profile
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((m) => (
            <article key={m.id} className="bg-white border border-[#E7E0D3] rounded-lg p-5 flex flex-col">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#F2EDE4]">
                <div className="min-w-0">
                  <div className="font-display text-2xl font-semibold text-[#1C1B19] truncate">
                    {m.customerName}
                  </div>
                  <div className="text-xs text-[#6B655B] mt-0.5 font-mono">
                    {m.label} · v{m.version} · {formatDateShort(m.measuredDate)} · {m.unit}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => {
                      setEditing(null);
                      setDuplicatingFrom(m);
                      setShowNew(true);
                    }}
                    className="p-1.5 text-[#6B655B] hover:text-[#785D2A] hover:bg-[#F2EDE4] rounded"
                    title="Create new version from this profile"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      setDuplicatingFrom(null);
                      setEditing(m);
                      setShowNew(true);
                    }}
                    className="p-1.5 text-[#6B655B] hover:text-[#1C1B19] hover:bg-[#F2EDE4] rounded"
                    title="Edit profile"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {isOwner && (
                    <button
                      onClick={() => setDeleting(m)}
                      className="p-1.5 text-[#6B655B] hover:text-[#943232] hover:bg-[#F2EDE4] rounded"
                      title="Delete profile"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2 py-4 border-b border-[#F2EDE4] text-xs">
                {[
                  ['Len', m.kameez.length],
                  ['Chest', m.kameez.chest],
                  ['Waist', m.kameez.waist],
                  ['Shldr', m.kameez.shoulder],
                  ['Sleeve', m.kameez.sleeveLength],
                  ['Cuff', m.kameez.cuff],
                  ['Bicep', m.kameez.bicep],
                  ['Ban', m.kameez.collarBan],
                  ['Shlw', m.shalwar.length],
                  ['Pnch', m.shalwar.paincha],
                ].map(([label, val]) => (
                  <div key={label} className="bg-[#FAF8F4] rounded px-2 py-1.5">
                    <div className="text-[10px] text-[#6B655B]">{label}</div>
                    <div className="font-mono font-semibold text-[#1C1B19] tabular-nums">
                      {val || '—'}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 text-xs text-[#6B655B] space-y-1 flex-1">
                <div>
                  <span className="text-[#1C1B19] font-medium">Collar:</span>{' '}
                  {m.stitchingNotes.collarStyle || '—'} · {m.kameez.damanStyle} Daman
                </div>
                <div>
                  <span className="text-[#1C1B19] font-medium">Bottom:</span>{' '}
                  {m.shalwar.style} · Waist {m.shalwar.waist || '—'} · Thigh {m.shalwar.thigh || '—'}
                </div>
                {m.stitchingNotes.cuttingMasterNotes && (
                  <div className="text-[#785D2A] pt-1">{m.stitchingNotes.cuttingMasterNotes}</div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {showNew && (
        <MeasurementFormModal
          customers={customers}
          measurements={measurements}
          editing={editing}
          duplicatingFrom={duplicatingFrom}
          defaultCustomerId={customerFilter !== 'All' ? customerFilter : customers[0]?.id || ''}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
            setDuplicatingFrom(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Measurement Profile"
        description={`Remove "${deleting?.label} v${deleting?.version}" for ${deleting?.customerName}?`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function MeasurementFormModal({
  customers,
  measurements,
  editing,
  duplicatingFrom,
  defaultCustomerId,
  onClose,
}: {
  customers: Customer[];
  measurements: MeasurementProfile[];
  editing: MeasurementProfile | null;
  duplicatingFrom: MeasurementProfile | null;
  defaultCustomerId: string;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  useBodyScrollLock(true);
  const base = editing || duplicatingFrom;

  const [customerId, setCustomerId] = useState(base?.customerId || defaultCustomerId);
  const [label, setLabel] = useState(base?.label || 'Regular Daily');
  const [measuredDate, setMeasuredDate] = useState(editing?.measuredDate || todayISO());
  const [unit, setUnit] = useState<'in' | 'cm'>(base?.unit || 'in');
  const [kameez, setKameez] = useState<KameezMeasurements>(base?.kameez || EMPTY_KAMEEZ);
  const [shalwar, setShalwar] = useState<ShalwarMeasurements>(base?.shalwar || EMPTY_SHALWAR);
  const [stitchingNotes, setStitchingNotes] = useState<StitchingNotes>(
    base?.stitchingNotes || EMPTY_NOTES,
  );
  const [saving, setSaving] = useState(false);

  const handleToggleUnit = (nextUnit: 'in' | 'cm') => {
    if (nextUnit === unit) return;
    setKameez({
      ...kameez,
      length: convertUnitValue(kameez.length, unit, nextUnit),
      chest: convertUnitValue(kameez.chest, unit, nextUnit),
      waist: convertUnitValue(kameez.waist, unit, nextUnit),
      hip: convertUnitValue(kameez.hip, unit, nextUnit),
      shoulder: convertUnitValue(kameez.shoulder, unit, nextUnit),
      sleeveLength: convertUnitValue(kameez.sleeveLength, unit, nextUnit),
      cuff: convertUnitValue(kameez.cuff, unit, nextUnit),
      bicep: convertUnitValue(kameez.bicep, unit, nextUnit),
      collarBan: convertUnitValue(kameez.collarBan, unit, nextUnit),
      neckDepth: convertUnitValue(kameez.neckDepth, unit, nextUnit),
    });
    setShalwar({
      ...shalwar,
      length: convertUnitValue(shalwar.length, unit, nextUnit),
      waist: convertUnitValue(shalwar.waist, unit, nextUnit),
      paincha: convertUnitValue(shalwar.paincha, unit, nextUnit),
      thigh: convertUnitValue(shalwar.thigh, unit, nextUnit),
    });
    setUnit(nextUnit);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) {
      showToast('Select a customer first.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateMeasurement(editing.id, {
          customerName: customer.name,
          label,
          measuredDate,
          unit,
          kameez,
          shalwar,
          stitchingNotes,
        });
        showToast('Measurement profile updated.', 'success');
      } else {
        const prevMax = measurements
          .filter((m) => m.customerId === customerId && m.label.toLowerCase() === label.trim().toLowerCase())
          .reduce((mx, m) => Math.max(mx, m.version), 0);
        await createMeasurement({
          customerId,
          customerName: customer.name,
          label: label.trim() || 'Regular Daily',
          version: prevMax + 1,
          measuredDate,
          unit,
          isActive: true,
          kameez,
          shalwar,
          stitchingNotes,
        });
        showToast(`Saved ${label} v${prevMax + 1} for ${customer.name}.`, 'success');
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 sm:p-6 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Measurement profile form"
    >
      <div className="w-full max-w-3xl bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg shadow-2xl overflow-hidden max-h-sheet flex flex-col animate-sheet-up">
        <div className="px-5 sm:px-6 py-4 bg-[#FAF8F4] border-b border-[#E7E0D3] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-2xl font-semibold text-[#1C1B19] leading-tight">
              {editing
                ? `Edit ${editing.label} v${editing.version}`
                : duplicatingFrom
                ? `New Version from ${duplicatingFrom.label} v${duplicatingFrom.version}`
                : 'New Measurement Profile'}
            </h3>
            <p className="text-xs text-[#6B655B]">
              Shalwar Kameez bespoke specs · toggle inches/cm to convert automatically
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-[#F2EDE4] rounded-md">
              <button
                type="button"
                onClick={() => handleToggleUnit('in')}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded ${
                  unit === 'in' ? 'bg-white text-[#1C1B19] shadow-xs' : 'text-[#6B655B]'
                }`}
              >
                Inches
              </button>
              <button
                type="button"
                onClick={() => handleToggleUnit('cm')}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded ${
                  unit === 'cm' ? 'bg-white text-[#1C1B19] shadow-xs' : 'text-[#6B655B]'
                }`}
              >
                cm
              </button>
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
        </div>

        <form onSubmit={handleSubmit} className="scroll-body p-5 sm:p-6 pb-keyboard-safe space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Customer</label>
              <select
                value={customerId}
                disabled={Boolean(editing)}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
                required
              >
                {customers.length === 0 && <option value="">No customers</option>}
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Profile Label</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Regular Daily, Eid / Formal..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Measured Date</label>
              <input
                type="date"
                value={measuredDate}
                onChange={(e) => setMeasuredDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
          </div>

          {/* Kameez Fields */}
          <div>
            <h4 className="font-display text-lg font-semibold text-[#1C1B19] mb-3 pb-1 border-b border-[#E7E0D3]">
              Kameez ({unit})
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {([
                ['length', 'Length'],
                ['chest', 'Chest'],
                ['waist', 'Waist'],
                ['hip', 'Hip / Daman'],
                ['shoulder', 'Shoulder'],
                ['sleeveLength', 'Sleeve Len'],
                ['cuff', 'Cuff'],
                ['bicep', 'Bicep'],
                ['collarBan', 'Collar / Ban'],
                ['neckDepth', 'Neck Depth'],
              ] as [keyof KameezMeasurements, string][]).map(([key, lbl]) => (
                <div key={key}>
                  <label className="block text-[11px] font-medium text-[#6B655B] mb-1">{lbl}</label>
                  <input
                    type="text"
                    value={kameez[key]}
                    onChange={(e) => setKameez({ ...kameez, [key]: e.target.value })}
                    className="w-full px-2.5 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <div className="grid sm:grid-cols-4 gap-3 mt-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Front Pocket</label>
                <input
                  type="text"
                  value={kameez.frontPocket}
                  onChange={(e) => setKameez({ ...kameez, frontPocket: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Side Pocket</label>
                <input
                  type="text"
                  value={kameez.sidePocket}
                  onChange={(e) => setKameez({ ...kameez, sidePocket: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Back Pocket</label>
                <input
                  type="text"
                  value={kameez.backPocket}
                  onChange={(e) => setKameez({ ...kameez, backPocket: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Daman Style</label>
                <select
                  value={kameez.damanStyle}
                  onChange={(e) =>
                    setKameez({
                      ...kameez,
                      damanStyle: e.target.value as KameezMeasurements['damanStyle'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                >
                  <option value="Round">Round</option>
                  <option value="Straight">Straight</option>
                  <option value="Chauk">Chauk</option>
                </select>
              </div>
            </div>
          </div>

          {/* Shalwar Fields */}
          <div>
            <h4 className="font-display text-lg font-semibold text-[#1C1B19] mb-3 pb-1 border-b border-[#E7E0D3]">
              Bottom / Shalwar ({unit})
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Style</label>
                <select
                  value={shalwar.style}
                  onChange={(e) =>
                    setShalwar({
                      ...shalwar,
                      style: e.target.value as ShalwarMeasurements['style'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                >
                  <option value="Shalwar">Shalwar</option>
                  <option value="Trouser">Trouser</option>
                  <option value="Pajama">Pajama</option>
                </select>
              </div>
              {([
                ['length', 'Length'],
                ['waist', 'Waist / Nara'],
                ['paincha', 'Paincha'],
                ['thigh', 'Thigh / Asan'],
              ] as [keyof ShalwarMeasurements, string][]).map(([key, lbl]) => (
                <div key={key}>
                  <label className="block text-[11px] font-medium text-[#6B655B] mb-1">{lbl}</label>
                  <input
                    type="text"
                    value={shalwar[key]}
                    onChange={(e) => setShalwar({ ...shalwar, [key]: e.target.value })}
                    className="w-full px-2.5 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Stitching Notes */}
          <div>
            <h4 className="font-display text-lg font-semibold text-[#1C1B19] mb-3 pb-1 border-b border-[#E7E0D3]">
              Stitching &amp; Cutting Notes
            </h4>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Collar / Ban Style</label>
                <input
                  type="text"
                  value={stitchingNotes.collarStyle}
                  onChange={(e) => setStitchingNotes({ ...stitchingNotes, collarStyle: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Placket / Patti</label>
                <input
                  type="text"
                  value={stitchingNotes.placket}
                  onChange={(e) => setStitchingNotes({ ...stitchingNotes, placket: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Buttons</label>
                <input
                  type="text"
                  value={stitchingNotes.buttons}
                  onChange={(e) => setStitchingNotes({ ...stitchingNotes, buttons: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Embroidery / Thread</label>
                <input
                  type="text"
                  value={stitchingNotes.embroidery}
                  onChange={(e) => setStitchingNotes({ ...stitchingNotes, embroidery: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="block text-[11px] font-medium text-[#6B655B] mb-1">Cutting Master Notes</label>
              <textarea
                rows={2}
                value={stitchingNotes.cuttingMasterNotes}
                onChange={(e) =>
                  setStitchingNotes({ ...stitchingNotes, cuttingMasterNotes: e.target.value })
                }
                placeholder="Ease allowances, fusing stiffness, shoulder slope notes..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E7E0D3]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm border border-[#E7E0D3] rounded-md hover:bg-[#F2EDE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || customers.length === 0}
              className="min-h-[44px] px-5 py-2 text-sm font-medium bg-[#1C1B19] text-[#FAF8F4] rounded-md hover:bg-[#2B2926] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Profile' : 'Save New Version'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
