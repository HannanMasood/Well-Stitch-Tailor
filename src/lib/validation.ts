// Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules

export const PHONE_PATTERN = /^[+0-9\s\-()]{7,24}$/;
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const ORDER_NUMBER_PATTERN = /^[A-Z0-9\-]+$/;

export function clampStr(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function clampNumber(value: number | string, min = 0, max = 10_000_000): number {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function validateCustomerInput(data: { name: string; phone: string }): string | null {
  if (data.name.trim().length < 2 || data.name.trim().length > 100) {
    return 'Customer name must be between 2 and 100 characters.';
  }
  if (!PHONE_PATTERN.test(data.phone.trim())) {
    return 'Enter a valid phone number (7–24 digits, spaces, +, or hyphens).';
  }
  return null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateStaffInviteInput(data: {
  email: string;
  displayName: string;
  role: string;
}): string | null {
  const email = normalizeEmail(data.email);
  if (email.length < 5 || email.length > 160 || !EMAIL_PATTERN.test(email)) {
    return 'Enter a valid staff email address.';
  }
  const name = data.displayName.trim();
  if (name.length < 2 || name.length > 80) {
    return 'Staff name must be between 2 and 80 characters.';
  }
  if (!['owner', 'admin', 'master', 'staff'].includes(data.role)) {
    return 'Select a valid role (Staff, Cutting Master, Admin, or Owner).';
  }
  return null;
}

export function validateExpenseInput(data: {
  date: string;
  amount: number;
  paidBy: string;
}): string | null {
  if (!DATE_PATTERN.test(data.date)) {
    return 'Date must be in YYYY-MM-DD format.';
  }
  if (!Number.isFinite(data.amount) || data.amount <= 0 || data.amount > 10_000_000) {
    return 'Amount must be a positive PKR figure.';
  }
  if (data.paidBy.trim().length < 2 || data.paidBy.trim().length > 80) {
    return 'Please specify who paid (2–80 characters).';
  }
  return null;
}

/**
 * Safely coerces potentially missing/null Firestore numeric fields to a finite number.
 */
export function safeNumber(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Strictly parses a PKR input string requiring a finite value > 0 and <= max.
 * Rejects NaN, Infinity, negative numbers, and non-numeric strings.
 */
export function parseStrictPositivePKR(raw: string | number, max = 10_000_000): number | null {
  const str = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!str) return null;
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0 || num > max) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Strictly parses a non-negative PKR input string (>= 0 and <= max).
 * Empty string returns 0; negative or NaN returns null.
 */
export function parseStrictNonNegativePKR(raw: string | number, max = 10_000_000): number | null {
  const str = typeof raw === 'number' ? String(raw) : raw.trim();
  if (str === '') return 0;
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0 || num > max) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Validates order pricing fields before submission.
 */
export function validateOrderPricing(input: {
  stitchingCharges: string | number;
  extraCharges: string | number;
  discount: string | number;
  advancePaid: string | number;
  fabricMeters: string | number;
  suitCount: string | number;
}): {
  error: string | null;
  stitchingCharges: number;
  extraCharges: number;
  discount: number;
  advancePaid: number;
  fabricMeters: number;
  suitCount: number;
  totalAmount: number;
} {
  const stitchingCharges = parseStrictNonNegativePKR(input.stitchingCharges, 5_000_000);
  const extraCharges = parseStrictNonNegativePKR(input.extraCharges, 5_000_000);
  const discount = parseStrictNonNegativePKR(input.discount, 5_000_000);
  const advancePaid = parseStrictNonNegativePKR(input.advancePaid, 10_000_000);
  const fabricMeters = parseStrictNonNegativePKR(input.fabricMeters, 200);
  const suitRaw = Number(typeof input.suitCount === 'number' ? input.suitCount : input.suitCount.trim());
  const suitCount = Number.isInteger(suitRaw) && suitRaw >= 1 && suitRaw <= 100 ? suitRaw : 0;

  if (stitchingCharges === null || extraCharges === null || discount === null || advancePaid === null) {
    return {
      error: 'Charges, discount, and advance must be valid non-negative PKR amounts.',
      stitchingCharges: 0,
      extraCharges: 0,
      discount: 0,
      advancePaid: 0,
      fabricMeters: 0,
      suitCount: 1,
      totalAmount: 0,
    };
  }
  if (fabricMeters === null) {
    return {
      error: 'Fabric meters must be between 0 and 200.',
      stitchingCharges,
      extraCharges,
      discount,
      advancePaid,
      fabricMeters: 0,
      suitCount: suitCount || 1,
      totalAmount: 0,
    };
  }
  if (suitCount < 1) {
    return {
      error: 'Suit count must be a whole number between 1 and 100.',
      stitchingCharges,
      extraCharges,
      discount,
      advancePaid,
      fabricMeters,
      suitCount: 1,
      totalAmount: 0,
    };
  }
  const gross = stitchingCharges + extraCharges;
  if (discount > gross) {
    return {
      error: 'Discount cannot exceed the subtotal (stitching + extra charges).',
      stitchingCharges,
      extraCharges,
      discount,
      advancePaid,
      fabricMeters,
      suitCount,
      totalAmount: 0,
    };
  }
  const totalAmount = Math.max(0, Math.round((gross - discount) * 100) / 100);
  if (advancePaid > totalAmount) {
    return {
      error: 'Advance paid cannot exceed the total order amount.',
      stitchingCharges,
      extraCharges,
      discount,
      advancePaid,
      fabricMeters,
      suitCount,
      totalAmount,
    };
  }
  return {
    error: null,
    stitchingCharges,
    extraCharges,
    discount,
    advancePaid,
    fabricMeters,
    suitCount,
    totalAmount,
  };
}

/**
 * Generates an alphanumeric Firestore-safe idempotency key (`^[a-zA-Z0-9_-]+$`).
 */
export function generateIdempotencyKey(prefix = 'id'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'id';
  const ts = Date.now().toString(36);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${safePrefix}_${ts}_${rand}`;
}
