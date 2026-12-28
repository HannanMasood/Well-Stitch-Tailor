import { useState, useEffect, useMemo } from 'react';
import { Trash2, UserPlus, Sparkles, RefreshCw } from 'lucide-react';
import {
  saveShopSettings,
  inviteOrUpdateStaff,
  updateStaffRole,
  setStaffActiveState,
  removeStaffRecord,
  migrateLegacyStaffMember,
} from '../lib/store';
import {
  activeFirebaseProjectId,
  activeFirestoreDatabaseId,
  formatReadableError,
} from '../lib/firebase';
import { normalizeEmail, validateStaffInviteInput } from '../lib/validation';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PWAInstallButton } from './PWAInstallButton';
import {
  USER_ROLE_LABELS,
  type ShopSettings,
  type StaffMember,
  type StaffInvite,
  type StaffStatus,
  type UserRole,
} from '../types';

interface SettingsViewProps {
  shop: ShopSettings;
  staff: StaffMember[];
  staffInvites: StaffInvite[];
  onSeedSampleData: () => Promise<void>;
}

interface UnifiedStaffRow {
  key: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: StaffStatus;
  active: boolean;
  uid?: string;
  isLegacyOnly: boolean;
  legacyMember?: StaffMember;
}

export function SettingsView({ shop, staff, staffInvites, onSeedSampleData }: SettingsViewProps) {
  const { isOwner, user } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState<ShopSettings>(shop);
  const [savingShop, setSavingShop] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('staff');
  const [addingStaff, setAddingStaff] = useState(false);
  const [busyRowKey, setBusyRowKey] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setForm(shop);
  }, [shop]);

  // Merge email-keyed staff_invites with any legacy staff/{uid} docs not yet mirrored
  const unifiedRows = useMemo<UnifiedStaffRow[]>(() => {
    const map = new Map<string, UnifiedStaffRow>();
    const linkedUids = new Set<string>();

    for (const inv of staffInvites) {
      const email = normalizeEmail(inv.email || inv.id);
      if (inv.uid) linkedUids.add(inv.uid);
      const isDisabled = inv.status === 'disabled' || inv.active === false;
      const status: StaffStatus = isDisabled ? 'disabled' : inv.uid ? 'active' : 'invited';
      map.set(email, {
        key: email,
        email,
        displayName: inv.displayName || email.split('@')[0],
        role: inv.role || 'staff',
        status,
        active: !isDisabled,
        uid: inv.uid,
        isLegacyOnly: false,
      });
    }

    for (const m of staff) {
      const email = normalizeEmail(m.email || '');
      if (linkedUids.has(m.id)) continue;
      if (email && map.has(email)) {
        const existing = map.get(email)!;
        if (!existing.uid) existing.uid = m.id;
        continue;
      }
      const isDisabled = !m.active || m.status === 'disabled';
      map.set(email || `legacy-${m.id}`, {
        key: email || `legacy-${m.id}`,
        email: email || m.email,
        displayName: m.displayName || email.split('@')[0] || 'Staff Member',
        role: m.role || 'staff',
        status: isDisabled ? 'disabled' : 'active',
        active: !isDisabled,
        uid: m.id,
        isLegacyOnly: true,
        legacyMember: m,
      });
    }

    const order: Record<StaffStatus, number> = { active: 0, invited: 1, disabled: 2 };
    return Array.from(map.values()).sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return a.displayName.localeCompare(b.displayName);
    });
  }, [staff, staffInvites]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      showToast('Only the Shop Owner or Admin can modify shop settings.', 'error');
      return;
    }
    setSavingShop(true);
    try {
      await saveShopSettings(form);
      showToast('Shop settings saved to Firestore.', 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setSavingShop(false);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateStaffInviteInput({
      email: newEmail,
      displayName: newName,
      role: newRole,
    });
    if (validationError) {
      showToast(validationError, 'error');
      return;
    }
    setAddingStaff(true);
    try {
      const res = await inviteOrUpdateStaff({
        email: newEmail,
        displayName: newName,
        role: newRole,
      });
      setNewEmail('');
      setNewName('');
      setNewRole('staff');
      showToast(
        res.alreadyLinked
          ? `Updated ${res.inviteEmail} role and profile.`
          : `Invited ${res.inviteEmail}. Access will activate automatically on their first sign-in.`,
        'success',
      );
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setAddingStaff(false);
    }
  };

  const handleRoleChange = async (row: UnifiedStaffRow, nextRole: UserRole) => {
    setBusyRowKey(row.key);
    try {
      await updateStaffRole({
        email: row.isLegacyOnly ? undefined : row.email,
        uid: row.uid,
        role: nextRole,
      });
      showToast(`${row.displayName} updated to ${USER_ROLE_LABELS[nextRole]}.`, 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleToggleActive = async (row: UnifiedStaffRow) => {
    if (row.uid && row.uid === user?.uid && row.active) {
      showToast('You cannot disable your own active admin account.', 'error');
      return;
    }
    setBusyRowKey(row.key);
    try {
      await setStaffActiveState({
        email: row.isLegacyOnly ? undefined : row.email,
        uid: row.uid,
        active: !row.active,
      });
      showToast(`${row.displayName} ${row.active ? 'disabled' : 'enabled'}.`, 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleRemove = async (row: UnifiedStaffRow) => {
    if (row.uid && row.uid === user?.uid) {
      showToast('You cannot remove your own active admin account.', 'error');
      return;
    }
    setBusyRowKey(row.key);
    try {
      await removeStaffRecord({
        email: row.isLegacyOnly ? undefined : row.email,
        uid: row.uid,
      });
      showToast(`Removed ${row.displayName}.`, 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleMigrateLegacy = async (row: UnifiedStaffRow) => {
    if (!row.legacyMember) return;
    setBusyRowKey(row.key);
    try {
      await migrateLegacyStaffMember(row.legacyMember);
      showToast(`${row.displayName} synced to email-based invite list.`, 'success');
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setBusyRowKey(null);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSampleData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Shop Profile & Rates */}
      <section className="bg-white border border-[#E7E0D3] rounded-lg p-6">
        <div className="mb-5">
          <h2 className="font-display text-2xl font-semibold text-[#1C1B19]">
            Shop Profile &amp; Default Rates
          </h2>
          <p className="text-xs text-[#6B655B] mt-0.5">
            Printed on customer receipts, cutting slips, and WhatsApp order summaries
          </p>
        </div>
        <form onSubmit={handleSaveShop} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Brand Name</label>
              <input
                type="text"
                value={form.brandName}
                disabled={!isOwner}
                onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Tagline</label>
              <input
                type="text"
                value={form.tagline}
                disabled={!isOwner}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                disabled={!isOwner}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">WhatsApp</label>
              <input
                type="text"
                value={form.whatsapp}
                disabled={!isOwner}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">City</label>
              <input
                type="text"
                value={form.city}
                disabled={!isOwner}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Shop Address</label>
            <input
              type="text"
              value={form.address}
              disabled={!isOwner}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] focus:border-[#9A7B3E] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Daily Rate (PKR)</label>
              <input
                type="number"
                value={form.defaultStitchingRate}
                disabled={!isOwner}
                onChange={(e) =>
                  setForm({ ...form, defaultStitchingRate: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Formal Rate</label>
              <input
                type="number"
                value={form.formalStitchingRate}
                disabled={!isOwner}
                onChange={(e) =>
                  setForm({ ...form, formalStitchingRate: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Wedding Rate</label>
              <input
                type="number"
                value={form.weddingStitchingRate}
                disabled={!isOwner}
                onChange={(e) =>
                  setForm({ ...form, weddingStitchingRate: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6B655B] mb-1">Monthly Cap</label>
              <input
                type="number"
                value={form.monthlyExpenseBudget}
                disabled={!isOwner}
                onChange={(e) =>
                  setForm({ ...form, monthlyExpenseBudget: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6B655B] mb-1">Receipt Footer Note</label>
            <textarea
              rows={2}
              value={form.receiptFooter}
              disabled={!isOwner}
              onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md disabled:bg-[#F2EDE4] resize-none"
            />
          </div>

          {isOwner && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingShop}
                className="min-h-[44px] px-5 py-2 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] disabled:opacity-60"
              >
                {savingShop ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Email-Based Staff Allowlist & Invites (NO manual UID required) */}
      {isOwner && (
        <section className="bg-white border border-[#E7E0D3] rounded-lg p-6">
          <div className="mb-5">
            <h2 className="font-display text-2xl font-semibold text-[#1C1B19]">
              Staff Access &amp; Invites
            </h2>
            <p className="text-xs text-[#6B655B] mt-0.5">
              Invite Cutting Masters, Staff, or Admins using only their email address. Accounts link automatically when they sign in with a verified email.
            </p>
          </div>

          <form
            onSubmit={handleInviteStaff}
            className="grid sm:grid-cols-12 gap-3 pb-5 border-b border-[#E7E0D3]"
          >
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Staff email (e.g., master@wellstitch.pk)"
              className="sm:col-span-5 min-h-[42px] px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              required
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full name"
              className="sm:col-span-3 min-h-[42px] px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              required
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="sm:col-span-2 min-h-[42px] px-2.5 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md focus:border-[#9A7B3E] focus:outline-none"
              aria-label="Staff role"
            >
              <option value="staff">Staff</option>
              <option value="master">Cutting Master</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={addingStaff}
              className="sm:col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1C1B19] text-[#FAF8F4] text-xs font-medium rounded-md hover:bg-[#2B2926] disabled:opacity-60 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#C6A969]" />
              {addingStaff ? 'Saving...' : 'Invite'}
            </button>
          </form>

          {unifiedRows.length === 0 ? (
            <p className="text-xs text-[#6B655B] pt-4">
              No additional staff invited yet. Add an email above to grant access — no Firebase UID needed.
            </p>
          ) : (
            <div className="divide-y divide-[#F2EDE4] mt-2">
              {unifiedRows.map((row) => {
                const isBusy = busyRowKey === row.key;
                return (
                  <div
                    key={row.key}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm text-[#1C1B19] truncate">
                          {row.displayName}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            row.status === 'active'
                              ? 'text-[#2E5A44]'
                              : row.status === 'invited'
                              ? 'text-[#9E621C]'
                              : 'text-[#943232]'
                          }`}
                        >
                          {row.status === 'active'
                            ? 'Active'
                            : row.status === 'invited'
                            ? 'Invited — awaiting first sign-in'
                            : 'Disabled'}
                        </span>
                        {row.isLegacyOnly && (
                          <span className="text-[11px] text-[#785D2A]">· Legacy record</span>
                        )}
                      </div>
                      <div className="text-[#6B655B] mt-0.5 truncate">{row.email}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {row.isLegacyOnly && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMigrateLegacy(row)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#785D2A] bg-[#FAF8F4] border border-[#E7E0D3] rounded hover:bg-[#F2EDE4] disabled:opacity-50"
                          title="Sync this existing staff record to the email invite list"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Sync
                        </button>
                      )}

                      <select
                        value={row.role}
                        disabled={isBusy || row.role === 'owner'}
                        onChange={(e) => handleRoleChange(row, e.target.value as UserRole)}
                        className="min-h-[36px] px-2 py-1 text-xs bg-white border border-[#E7E0D3] rounded disabled:bg-[#F2EDE4]"
                        aria-label={`Role for ${row.displayName}`}
                      >
                        {row.role === 'owner' && <option value="owner">Owner</option>}
                        <option value="staff">Staff</option>
                        <option value="master">Cutting Master</option>
                        <option value="admin">Admin</option>
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleActive(row)}
                        className="min-h-[36px] px-2.5 py-1 border border-[#E7E0D3] rounded hover:bg-[#F2EDE4] disabled:opacity-50"
                      >
                        {row.active ? 'Disable' : 'Enable'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemove(row)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#6B655B] hover:text-[#943232] disabled:opacity-50"
                        aria-label={`Remove ${row.displayName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Backend reference, PWA install & sample seeding */}
      <section className="bg-white border border-[#E7E0D3] rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-xs text-[#6B655B] space-y-1">
          <div className="font-medium text-[#1C1B19] text-sm">Cloud Firestore &amp; Mobile App</div>
          <div className="font-mono">Project: {activeFirebaseProjectId}</div>
          <div className="font-mono">Database: {activeFirestoreDatabaseId}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton />
          {isOwner && (
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-[#F2EDE4] border border-[#E7E0D3] text-[#1C1B19] text-xs font-medium rounded-md hover:bg-[#E7E0D3] whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#785D2A]" />
              {seeding ? 'Loading...' : 'Load Sample Records'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
