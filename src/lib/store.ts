import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp,
  runTransaction,
  writeBatch,
  type Transaction,
} from 'firebase/firestore';
import {
  db,
  auth,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  clampNumber,
  clampStr,
  normalizeEmail,
  safeNumber,
  generateIdempotencyKey,
  validateStaffInviteInput,
} from './validation';
import { computePaymentStatus, todayISO } from './format';
import type {
  Customer,
  FabricIntake,
  MeasurementProfile,
  Order,
  Expense,
  ShopSettings,
  StaffMember,
  StaffInvite,
  OrderStatus,
  PaymentMethod,
  UserRole,
  PurseState,
  PurseSourceType,
  PurseTransactionType,
  DeliveryAllocation,
  DeliveryReceiptOrderLine,
  DeliveryReceiptSummary,
} from '../types';

export const PURSE_DOC_PATH = 'purse/main';

export class NegativeBalanceWarningError extends Error {
  public readonly projectedBalance: number;
  constructor(projectedBalance: number) {
    super(`This entry will take the shop purse negative (${projectedBalance.toFixed(0)} PKR). Confirm to continue.`);
    this.name = 'NegativeBalanceWarningError';
    this.projectedBalance = projectedBalance;
  }
}

export function isNegativeBalanceWarning(err: unknown): err is NegativeBalanceWarningError {
  return err instanceof NegativeBalanceWarningError;
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in to perform this action.');
  return uid;
}

function requireDisplayName(): string {
  return clampStr(
    auth.currentUser?.displayName || auth.currentUser?.email?.split('@')[0] || 'Atelier User',
    80,
  );
}

function roundPKR(val: number): number {
  return Math.round(val * 100) / 100;
}

function readPurseSnapshot(snapExists: boolean, data: Record<string, unknown> | undefined): {
  balance: number;
  totalIn: number;
  totalOut: number;
  openingBalanceSet: boolean;
} {
  if (!snapExists || !data) {
    return { balance: 0, totalIn: 0, totalOut: 0, openingBalanceSet: false };
  }
  return {
    balance: roundPKR(safeNumber(data.balance, 0)),
    totalIn: Math.max(0, roundPKR(safeNumber(data.totalIn, 0))),
    totalOut: Math.max(0, roundPKR(safeNumber(data.totalOut, 0))),
    openingBalanceSet: Boolean(data.openingBalanceSet),
  };
}

function writePurseMovement(
  tx: Transaction,
  params: {
    purseRef: ReturnType<typeof doc>;
    purseSnapExists: boolean;
    purseData: Record<string, unknown> | undefined;
    ledgerEntryId: string;
    sourceId: string;
    sourceType: PurseSourceType;
    type: PurseTransactionType;
    direction: 'in' | 'out';
    amount: number;
    paymentMethod: PaymentMethod;
    date: string;
    reference: string;
    reason?: string;
    uid: string;
    displayName: string;
    markOpeningBalanceSet?: boolean;
  },
): { balanceBefore: number; balanceAfter: number } {
  const amount = roundPKR(Math.abs(params.amount));
  const current = readPurseSnapshot(params.purseSnapExists, params.purseData);
  const signedDelta = params.direction === 'in' ? amount : -amount;
  const balanceBefore = current.balance;
  const balanceAfter = roundPKR(balanceBefore + signedDelta);
  const totalIn = params.direction === 'in' ? roundPKR(current.totalIn + amount) : current.totalIn;
  const totalOut = params.direction === 'out' ? roundPKR(current.totalOut + amount) : current.totalOut;

  const txDocRef = doc(db, 'purse_transactions', params.ledgerEntryId);
  tx.set(txDocRef, {
    ledgerEntryId: clampStr(params.ledgerEntryId, 128),
    sourceId: clampStr(params.sourceId, 128),
    sourceType: params.sourceType,
    type: params.type,
    direction: params.direction,
    amount,
    signedDelta,
    balanceBefore,
    balanceAfter,
    paymentMethod: params.paymentMethod,
    date: params.date,
    reference: clampStr(params.reference, 140),
    reason: clampStr(params.reason || '', 400),
    createdBy: params.uid,
    createdByName: clampStr(params.displayName, 80),
    createdAt: serverTimestamp(),
  });

  const pursePayload: Record<string, unknown> = {
    balance: balanceAfter,
    totalIn,
    totalOut,
    currency: 'PKR',
    openingBalanceSet: params.markOpeningBalanceSet ? true : current.openingBalanceSet,
    lastTransactionId: clampStr(params.ledgerEntryId, 128),
    updatedBy: params.uid,
    updatedAt: serverTimestamp(),
  };

  if (params.purseSnapExists) {
    tx.update(params.purseRef, pursePayload);
  } else {
    tx.set(params.purseRef, pursePayload);
  }

  return { balanceBefore, balanceAfter };
}

// ---------- CUSTOMERS ----------
export async function createCustomer(
  data: Omit<Customer, 'id' | 'totalOrders' | 'lifetimeSpend' | 'pendingBalance' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const uid = requireUid();
  const path = 'customers';
  try {
    const docRef = await addDoc(collection(db, path), {
      name: clampStr(data.name, 100),
      phone: clampStr(data.phone, 24),
      whatsapp: clampStr(data.whatsapp || data.phone, 24),
      cnic: clampStr(data.cnic || '', 20),
      address: clampStr(data.address || '', 200),
      notes: clampStr(data.notes || '', 500),
      isVip: Boolean(data.isVip),
      totalOrders: 0,
      lifetimeSpend: 0,
      pendingBalance: 0,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomer(
  id: string,
  data: Partial<Pick<Customer, 'name' | 'phone' | 'whatsapp' | 'cnic' | 'address' | 'notes' | 'isVip'>>,
): Promise<void> {
  const path = `customers/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (data.name !== undefined) payload.name = clampStr(data.name, 100);
    if (data.phone !== undefined) payload.phone = clampStr(data.phone, 24);
    if (data.whatsapp !== undefined) payload.whatsapp = clampStr(data.whatsapp, 24);
    if (data.cnic !== undefined) payload.cnic = clampStr(data.cnic, 20);
    if (data.address !== undefined) payload.address = clampStr(data.address, 200);
    if (data.notes !== undefined) payload.notes = clampStr(data.notes, 500);
    if (data.isVip !== undefined) payload.isVip = Boolean(data.isVip);
    await updateDoc(doc(db, 'customers', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCustomer(id: string): Promise<void> {
  const path = `customers/${id}`;
  try {
    await deleteDoc(doc(db, 'customers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- FABRIC INTAKES (subcollection under customers) ----------
export async function listFabricIntakes(customerId: string): Promise<FabricIntake[]> {
  const path = `customers/${customerId}/fabricIntakes`;
  try {
    const q = query(
      collection(db, 'customers', customerId, 'fabricIntakes'),
      orderBy('receivedDate', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FabricIntake);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFabricIntake(
  customerId: string,
  data: Omit<FabricIntake, 'id' | 'customerId' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const uid = requireUid();
  const path = `customers/${customerId}/fabricIntakes`;
  try {
    const docRef = await addDoc(collection(db, 'customers', customerId, 'fabricIntakes'), {
      customerId,
      fabricType: data.fabricType,
      metersReceived: clampNumber(data.metersReceived, 0.25, 200),
      unit: data.unit,
      color: clampStr(data.color, 60),
      defectNotes: clampStr(data.defectNotes || '', 400),
      photoUrl: clampStr(data.photoUrl || '', 1000),
      status: data.status,
      receivedDate: data.receivedDate,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFabricIntakeStatus(
  customerId: string,
  intakeId: string,
  status: FabricIntake['status'],
): Promise<void> {
  const path = `customers/${customerId}/fabricIntakes/${intakeId}`;
  try {
    await updateDoc(doc(db, 'customers', customerId, 'fabricIntakes', intakeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFabricIntake(customerId: string, intakeId: string): Promise<void> {
  const path = `customers/${customerId}/fabricIntakes/${intakeId}`;
  try {
    await deleteDoc(doc(db, 'customers', customerId, 'fabricIntakes', intakeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- MEASUREMENTS ----------
export async function createMeasurement(
  data: Omit<MeasurementProfile, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const uid = requireUid();
  const path = 'measurements';
  try {
    const docRef = await addDoc(collection(db, path), {
      customerId: clampStr(data.customerId, 128),
      customerName: clampStr(data.customerName, 100),
      label: clampStr(data.label, 60),
      version: Math.max(1, Math.round(data.version || 1)),
      measuredDate: data.measuredDate,
      unit: data.unit,
      isActive: Boolean(data.isActive),
      kameez: data.kameez,
      shalwar: data.shalwar,
      stitchingNotes: data.stitchingNotes,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMeasurement(
  id: string,
  data: Partial<Omit<MeasurementProfile, 'id' | 'customerId' | 'createdBy' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `measurements/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (data.customerName !== undefined) payload.customerName = clampStr(data.customerName, 100);
    if (data.label !== undefined) payload.label = clampStr(data.label, 60);
    if (data.version !== undefined) payload.version = Math.max(1, Math.round(data.version));
    if (data.measuredDate !== undefined) payload.measuredDate = data.measuredDate;
    if (data.unit !== undefined) payload.unit = data.unit;
    if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);
    if (data.kameez !== undefined) payload.kameez = data.kameez;
    if (data.shalwar !== undefined) payload.shalwar = data.shalwar;
    if (data.stitchingNotes !== undefined) payload.stitchingNotes = data.stitchingNotes;
    await updateDoc(doc(db, 'measurements', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMeasurement(id: string): Promise<void> {
  const path = `measurements/${id}`;
  try {
    await deleteDoc(doc(db, 'measurements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- ORDERS (with atomic customer stats + idempotent purse ledger) ----------
export async function createOrder(
  data: Omit<Order, 'id' | 'totalAmount' | 'remainingBalance' | 'paymentStatus' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  idempotencyKey?: string,
): Promise<string> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const orderId = (idempotencyKey || generateIdempotencyKey('ord')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const path = `orders/${orderId}`;

  const suitCount = Math.max(1, Math.round(clampNumber(data.suitCount, 1, 100)));
  const stitchingCharges = roundPKR(clampNumber(data.stitchingCharges, 0, 5_000_000));
  const extraCharges = roundPKR(clampNumber(data.extraCharges, 0, 5_000_000));
  const discount = roundPKR(clampNumber(data.discount, 0, stitchingCharges + extraCharges));
  const totalAmount = Math.max(0, roundPKR(stitchingCharges + extraCharges - discount));
  const advancePaid = roundPKR(clampNumber(data.advancePaid, 0, totalAmount));
  const remainingBalance = Math.max(0, roundPKR(totalAmount - advancePaid));
  const paymentStatus = computePaymentStatus(totalAmount, advancePaid);
  const ledgerEntryId = advancePaid > 0 ? `ord_adv_${orderId}` : '';

  try {
    const newOrderRef = doc(db, 'orders', orderId);
    const customerRef = doc(db, 'customers', data.customerId);
    const purseRef = doc(db, 'purse', 'main');
    const txRef = ledgerEntryId ? doc(db, 'purse_transactions', ledgerEntryId) : null;

    await runTransaction(db, async (tx) => {
      // ALL reads first
      const existingOrderSnap = await tx.get(newOrderRef);
      if (existingOrderSnap.exists()) {
        // Idempotent retry: order already created
        return;
      }
      const custSnap = await tx.get(customerRef);
      const purseSnap = advancePaid > 0 ? await tx.get(purseRef) : null;
      const existingTxSnap = txRef ? await tx.get(txRef) : null;

      const currOrders = custSnap.exists() ? safeNumber(custSnap.data().totalOrders, 0) : 0;
      const currSpend = custSnap.exists() ? safeNumber(custSnap.data().lifetimeSpend, 0) : 0;
      const currBalance = custSnap.exists() ? safeNumber(custSnap.data().pendingBalance, 0) : 0;

      // Writes
      tx.set(newOrderRef, {
        orderNumber: clampStr(data.orderNumber.toUpperCase(), 32),
        customerId: clampStr(data.customerId, 128),
        customerName: clampStr(data.customerName, 100),
        customerPhone: clampStr(data.customerPhone, 24),
        measurementId: clampStr(data.measurementId || '', 128),
        measurementLabel: clampStr(data.measurementLabel || '', 60),
        category: data.category,
        fabricType: data.fabricType,
        fabricColor: clampStr(data.fabricColor || '', 60),
        fabricMeters: clampNumber(data.fabricMeters || 0, 0, 200),
        suitCount,
        status: data.status,
        stitchingCharges,
        extraCharges,
        discount,
        totalAmount,
        advancePaid,
        remainingBalance,
        paymentStatus,
        paymentMethod: data.paymentMethod,
        orderDate: data.orderDate,
        deliveryDate: data.deliveryDate,
        assignedMaster: clampStr(data.assignedMaster || '', 80),
        notes: clampStr(data.notes || '', 800),
        fabricPhotoUrl: clampStr(data.fabricPhotoUrl || '', 1000),
        referencePhotoUrl: clampStr(data.referencePhotoUrl || '', 1000),
        lastLedgerEntryId: ledgerEntryId,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (custSnap.exists()) {
        tx.update(customerRef, {
          totalOrders: Math.max(0, Math.round(currOrders) + 1),
          lifetimeSpend: Math.max(0, roundPKR(currSpend + totalAmount)),
          pendingBalance: Math.max(0, roundPKR(currBalance + remainingBalance)),
          updatedAt: serverTimestamp(),
        });
      }

      if (advancePaid > 0 && purseSnap && (!existingTxSnap || !existingTxSnap.exists())) {
        writePurseMovement(tx, {
          purseRef,
          purseSnapExists: purseSnap.exists(),
          purseData: purseSnap.data(),
          ledgerEntryId,
          sourceId: orderId,
          sourceType: 'order',
          type: 'sale_in',
          direction: 'in',
          amount: advancePaid,
          paymentMethod: data.paymentMethod,
          date: data.orderDate || todayISO(),
          reference: `${data.orderNumber.toUpperCase()} · ${data.customerName}`,
          reason: `Advance received on new ${data.category} order`,
          uid,
          displayName,
        });
      }
    });

    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<void> {
  const path = `orders/${id}`;
  try {
    await updateDoc(doc(db, 'orders', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordOrderPayment(
  order: Order,
  additionalPayment: number,
  paymentMethod: PaymentMethod,
  idempotencyKey?: string,
): Promise<void> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const path = `orders/${order.id}`;
  const rawAmt = roundPKR(additionalPayment);
  if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
    throw new Error('Payment amount must be a positive PKR figure.');
  }

  const key = (idempotencyKey || generateIdempotencyKey('pay')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const ledgerEntryId = `pay_${order.id}_${key}`.slice(0, 128);

  try {
    const orderRef = doc(db, 'orders', order.id);
    const customerRef = doc(db, 'customers', order.customerId);
    const purseRef = doc(db, 'purse', 'main');
    const txRef = doc(db, 'purse_transactions', ledgerEntryId);

    await runTransaction(db, async (tx) => {
      // ALL reads first
      const existingTxSnap = await tx.get(txRef);
      if (existingTxSnap.exists()) {
        // Idempotent retry: already applied
        return;
      }
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('This order no longer exists.');
      }
      const custSnap = await tx.get(customerRef);
      const purseSnap = await tx.get(purseRef);

      const liveOrder = orderSnap.data();
      const liveTotal = Math.max(0, roundPKR(safeNumber(liveOrder.totalAmount, 0)));
      const liveAdvance = Math.max(0, roundPKR(safeNumber(liveOrder.advancePaid, 0)));
      const liveRemaining = Math.max(0, roundPKR(liveTotal - liveAdvance));
      if (liveRemaining <= 0) {
        throw new Error('This order is already fully paid.');
      }
      const appliedAmt = roundPKR(Math.min(rawAmt, liveRemaining));
      const newAdvance = roundPKR(Math.min(liveTotal, liveAdvance + appliedAmt));
      const newRemaining = Math.max(0, roundPKR(liveTotal - newAdvance));
      const newPaymentStatus = computePaymentStatus(liveTotal, newAdvance);

      tx.update(orderRef, {
        advancePaid: newAdvance,
        remainingBalance: newRemaining,
        paymentStatus: newPaymentStatus,
        paymentMethod,
        lastLedgerEntryId: ledgerEntryId,
        updatedAt: serverTimestamp(),
      });

      if (custSnap.exists()) {
        const currBalance = safeNumber(custSnap.data().pendingBalance, 0);
        tx.update(customerRef, {
          pendingBalance: Math.max(0, roundPKR(currBalance - appliedAmt)),
          updatedAt: serverTimestamp(),
        });
      }

      writePurseMovement(tx, {
        purseRef,
        purseSnapExists: purseSnap.exists(),
        purseData: purseSnap.data(),
        ledgerEntryId,
        sourceId: order.id,
        sourceType: 'order',
        type: 'delivery_in',
        direction: 'in',
        amount: appliedAmt,
        paymentMethod,
        date: todayISO(),
        reference: `${String(liveOrder.orderNumber || order.orderNumber)} · ${String(liveOrder.customerName || order.customerName)}`,
        reason: newRemaining === 0 ? 'Final balance payment received' : 'Partial order payment received',
        uid,
        displayName,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderDetails(
  id: string,
  prevOrder: Order,
  updates: {
    deliveryDate?: string;
    assignedMaster?: string;
    notes?: string;
    category?: Order['category'];
    fabricType?: Order['fabricType'];
    fabricColor?: string;
    fabricMeters?: number;
    suitCount?: number;
    stitchingCharges?: number;
    extraCharges?: number;
    discount?: number;
    advancePaid?: number;
    paymentMethod?: Order['paymentMethod'];
    status?: OrderStatus;
    fabricPhotoUrl?: string;
    referencePhotoUrl?: string;
  },
  idempotencyKey?: string,
  allowNegative = false,
): Promise<void> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const path = `orders/${id}`;
  const key = (idempotencyKey || generateIdempotencyKey('adj')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  try {
    const orderRef = doc(db, 'orders', id);
    const customerRef = doc(db, 'customers', prevOrder.customerId);
    const purseRef = doc(db, 'purse', 'main');
    const adjLedgerId = `ord_adj_${id}_${key}`.slice(0, 128);
    const adjTxRef = doc(db, 'purse_transactions', adjLedgerId);

    await runTransaction(db, async (tx) => {
      // ALL reads first
      const existingAdjTx = await tx.get(adjTxRef);
      if (existingAdjTx.exists()) return;

      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('This order was removed by another device.');
      }
      const custSnap = await tx.get(customerRef);
      const purseSnap = await tx.get(purseRef);

      const live = orderSnap.data();
      const liveTotal = roundPKR(safeNumber(live.totalAmount, 0));
      const liveAdvance = roundPKR(safeNumber(live.advancePaid, 0));
      const liveRemaining = roundPKR(safeNumber(live.remainingBalance, 0));

      const stitchingCharges = roundPKR(
        clampNumber(updates.stitchingCharges ?? safeNumber(live.stitchingCharges, 0), 0, 5_000_000),
      );
      const extraCharges = roundPKR(
        clampNumber(updates.extraCharges ?? safeNumber(live.extraCharges, 0), 0, 5_000_000),
      );
      const discount = roundPKR(
        clampNumber(updates.discount ?? safeNumber(live.discount, 0), 0, stitchingCharges + extraCharges),
      );
      const totalAmount = Math.max(0, roundPKR(stitchingCharges + extraCharges - discount));
      const advancePaid = roundPKR(
        clampNumber(updates.advancePaid ?? liveAdvance, 0, totalAmount),
      );
      const remainingBalance = Math.max(0, roundPKR(totalAmount - advancePaid));
      const paymentStatus = computePaymentStatus(totalAmount, advancePaid);
      const paymentMethod = (updates.paymentMethod ?? live.paymentMethod ?? 'Cash') as PaymentMethod;

      const deltaTotal = roundPKR(totalAmount - liveTotal);
      const deltaBalance = roundPKR(remainingBalance - liveRemaining);
      const deltaAdvance = roundPKR(advancePaid - liveAdvance);

      if (deltaAdvance < 0) {
        const purseState = readPurseSnapshot(purseSnap.exists(), purseSnap.data());
        const projected = roundPKR(purseState.balance + deltaAdvance);
        if (projected < 0 && !allowNegative) {
          throw new NegativeBalanceWarningError(projected);
        }
      }

      const orderUpdatePayload: Record<string, unknown> = {
        deliveryDate: updates.deliveryDate ?? live.deliveryDate,
        assignedMaster: clampStr(updates.assignedMaster ?? String(live.assignedMaster || ''), 80),
        notes: clampStr(updates.notes ?? String(live.notes || ''), 800),
        category: updates.category ?? live.category,
        fabricType: updates.fabricType ?? live.fabricType,
        fabricColor: clampStr(updates.fabricColor ?? String(live.fabricColor || ''), 60),
        fabricMeters: clampNumber(updates.fabricMeters ?? safeNumber(live.fabricMeters, 0), 0, 200),
        suitCount: Math.max(1, Math.round(updates.suitCount ?? safeNumber(live.suitCount, 1))),
        stitchingCharges,
        extraCharges,
        discount,
        totalAmount,
        advancePaid,
        remainingBalance,
        paymentStatus,
        paymentMethod,
        status: updates.status ?? live.status,
        fabricPhotoUrl: clampStr(updates.fabricPhotoUrl ?? String(live.fabricPhotoUrl || ''), 1000),
        referencePhotoUrl: clampStr(updates.referencePhotoUrl ?? String(live.referencePhotoUrl || ''), 1000),
        updatedAt: serverTimestamp(),
      };

      if (deltaAdvance !== 0) {
        orderUpdatePayload.lastLedgerEntryId = adjLedgerId;
      }

      tx.update(orderRef, orderUpdatePayload);

      if (custSnap.exists() && (deltaTotal !== 0 || deltaBalance !== 0)) {
        tx.update(customerRef, {
          lifetimeSpend: Math.max(0, roundPKR(safeNumber(custSnap.data().lifetimeSpend, 0) + deltaTotal)),
          pendingBalance: Math.max(0, roundPKR(safeNumber(custSnap.data().pendingBalance, 0) + deltaBalance)),
          updatedAt: serverTimestamp(),
        });
      }

      if (deltaAdvance !== 0) {
        writePurseMovement(tx, {
          purseRef,
          purseSnapExists: purseSnap.exists(),
          purseData: purseSnap.data(),
          ledgerEntryId: adjLedgerId,
          sourceId: id,
          sourceType: 'order',
          type: deltaAdvance > 0 ? 'delivery_in' : 'reversal_out',
          direction: deltaAdvance > 0 ? 'in' : 'out',
          amount: Math.abs(deltaAdvance),
          paymentMethod,
          date: todayISO(),
          reference: `${String(live.orderNumber || prevOrder.orderNumber)} · ${String(live.customerName || prevOrder.customerName)}`,
          reason:
            deltaAdvance > 0
              ? 'Order edit: increased paid amount'
              : 'Order edit: reversed prior paid amount delta',
          uid,
          displayName,
        });
      }
    });
  } catch (error) {
    if (isNegativeBalanceWarning(error)) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrder(order: Order, allowNegative = false): Promise<void> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const path = `orders/${order.id}`;
  const reversalLedgerId = `ord_del_${order.id}`.slice(0, 128);

  try {
    const orderRef = doc(db, 'orders', order.id);
    const customerRef = doc(db, 'customers', order.customerId);
    const purseRef = doc(db, 'purse', 'main');
    const reversalTxRef = doc(db, 'purse_transactions', reversalLedgerId);

    await runTransaction(db, async (tx) => {
      // ALL reads first
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) return; // already deleted
      const custSnap = await tx.get(customerRef);
      const purseSnap = await tx.get(purseRef);
      const existingRevSnap = await tx.get(reversalTxRef);

      const live = orderSnap.data();
      const liveTotal = Math.max(0, roundPKR(safeNumber(live.totalAmount, 0)));
      const liveRemaining = Math.max(0, roundPKR(safeNumber(live.remainingBalance, 0)));
      const liveAdvance = Math.max(0, roundPKR(safeNumber(live.advancePaid, 0)));
      const shouldReversePurse = liveAdvance > 0 && !existingRevSnap.exists();

      if (shouldReversePurse) {
        const purseState = readPurseSnapshot(purseSnap.exists(), purseSnap.data());
        const projected = roundPKR(purseState.balance - liveAdvance);
        if (projected < 0 && !allowNegative) {
          throw new NegativeBalanceWarningError(projected);
        }
      }

      tx.delete(orderRef);

      if (custSnap.exists()) {
        tx.update(customerRef, {
          totalOrders: Math.max(0, Math.round(safeNumber(custSnap.data().totalOrders, 0)) - 1),
          lifetimeSpend: Math.max(0, roundPKR(safeNumber(custSnap.data().lifetimeSpend, 0) - liveTotal)),
          pendingBalance: Math.max(0, roundPKR(safeNumber(custSnap.data().pendingBalance, 0) - liveRemaining)),
          updatedAt: serverTimestamp(),
        });
      }

      if (shouldReversePurse) {
        writePurseMovement(tx, {
          purseRef,
          purseSnapExists: purseSnap.exists(),
          purseData: purseSnap.data(),
          ledgerEntryId: reversalLedgerId,
          sourceId: order.id,
          sourceType: 'order',
          type: 'reversal_out',
          direction: 'out',
          amount: liveAdvance,
          paymentMethod: (live.paymentMethod || order.paymentMethod || 'Cash') as PaymentMethod,
          date: todayISO(),
          reference: `${String(live.orderNumber || order.orderNumber)} · ${String(live.customerName || order.customerName)}`,
          reason: 'Order deleted: reversed collected payment',
          uid,
          displayName,
        });
      }
    });
  } catch (error) {
    if (isNegativeBalanceWarning(error)) throw error;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- MULTI-ORDER CUSTOMER DELIVERY PAYMENT ----------
export async function collectDeliveryPayment(input: {
  customerId: string;
  allocations: DeliveryAllocation[];
  paymentMethod: PaymentMethod;
  markDelivered: boolean;
  date?: string;
  notes?: string;
  idempotencyKey: string;
}): Promise<DeliveryReceiptSummary> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const date = input.date || todayISO();
  const cleanKey = input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const ledgerEntryId = `del_${cleanKey}`.slice(0, 128);
  const path = `purse_transactions/${ledgerEntryId}`;

  const cleanAllocations = input.allocations
    .map((a) => ({ orderId: a.orderId.trim(), amount: roundPKR(a.amount) }))
    .filter((a) => a.orderId && Number.isFinite(a.amount) && a.amount >= 0);

  if (cleanAllocations.length === 0) {
    throw new Error('Select at least one order to process delivery payment.');
  }
  const totalRequested = roundPKR(cleanAllocations.reduce((s, a) => s + a.amount, 0));
  if (totalRequested <= 0 && !input.markDelivered) {
    throw new Error('Enter a positive PKR payment amount or mark selected orders Delivered.');
  }

  try {
    const customerRef = doc(db, 'customers', input.customerId);
    const purseRef = doc(db, 'purse', 'main');
    const txRef = doc(db, 'purse_transactions', ledgerEntryId);

    return await runTransaction(db, async (tx) => {
      // ALL reads first
      const existingTxSnap = await tx.get(txRef);
      const custSnap = await tx.get(customerRef);
      const purseSnap = await tx.get(purseRef);
      const orderRefs = cleanAllocations.map((a) => doc(db, 'orders', a.orderId));
      const orderSnaps = await Promise.all(orderRefs.map((ref) => tx.get(ref)));

      if (!custSnap.exists()) {
        throw new Error('Customer record was not found.');
      }
      const custData = custSnap.data();
      const customerName = String(custData.name || 'Customer');
      const customerPhone = String(custData.whatsapp || custData.phone || '');

      if (existingTxSnap.exists()) {
        const purseState = readPurseSnapshot(purseSnap.exists(), purseSnap.data());
        return {
          ledgerEntryId,
          customerId: input.customerId,
          customerName,
          customerPhone,
          totalPaid: safeNumber(existingTxSnap.data().amount, totalRequested),
          paymentMethod: input.paymentMethod,
          date,
          markedDelivered: input.markDelivered,
          notes: input.notes,
          lines: orderSnaps.map((snap, idx) => {
            const d = snap.data() || {};
            return {
              orderId: cleanAllocations[idx].orderId,
              orderNumber: String(d.orderNumber || ''),
              amountPaid: cleanAllocations[idx].amount,
              previousBalance: roundPKR(safeNumber(d.remainingBalance, 0) + cleanAllocations[idx].amount),
              remainingBalance: roundPKR(safeNumber(d.remainingBalance, 0)),
              newStatus: (d.status || 'Ready for Pickup') as OrderStatus,
              paymentStatus: (d.paymentStatus || 'Paid') as DeliveryReceiptOrderLine['paymentStatus'],
            };
          }),
          purseBalanceAfter: purseState.balance,
          wasDuplicateRetry: true,
        };
      }

      const lines: DeliveryReceiptOrderLine[] = [];
      let totalApplied = 0;

      for (let i = 0; i < cleanAllocations.length; i++) {
        const alloc = cleanAllocations[i];
        const snap = orderSnaps[i];
        if (!snap.exists()) {
          throw new Error('One of the selected orders was deleted. Refresh and retry.');
        }
        const live = snap.data();
        if (String(live.customerId || '') !== input.customerId) {
          throw new Error('Order does not belong to the selected customer.');
        }
        const liveTotal = Math.max(0, roundPKR(safeNumber(live.totalAmount, 0)));
        const liveAdvance = Math.max(0, roundPKR(safeNumber(live.advancePaid, 0)));
        const liveRemaining = Math.max(0, roundPKR(liveTotal - liveAdvance));
        if (alloc.amount > liveRemaining + 0.01) {
          throw new Error(`Payment for ${String(live.orderNumber || 'order')} exceeds its remaining PKR balance.`);
        }
        const applied = roundPKR(Math.min(alloc.amount, liveRemaining));
        const newAdvance = roundPKR(Math.min(liveTotal, liveAdvance + applied));
        const newRemaining = Math.max(0, roundPKR(liveTotal - newAdvance));
        const newPaymentStatus = computePaymentStatus(liveTotal, newAdvance);
        const newStatus: OrderStatus = input.markDelivered
          ? 'Delivered / Returned'
          : (live.status as OrderStatus);

        const updatePayload: Record<string, unknown> = {
          advancePaid: newAdvance,
          remainingBalance: newRemaining,
          paymentStatus: newPaymentStatus,
          paymentMethod: input.paymentMethod,
          status: newStatus,
          updatedAt: serverTimestamp(),
        };
        if (applied > 0) {
          updatePayload.lastLedgerEntryId = ledgerEntryId;
        }
        tx.update(orderRefs[i], updatePayload);

        totalApplied = roundPKR(totalApplied + applied);
        lines.push({
          orderId: alloc.orderId,
          orderNumber: String(live.orderNumber || alloc.orderId),
          amountPaid: applied,
          previousBalance: liveRemaining,
          remainingBalance: newRemaining,
          newStatus,
          paymentStatus: newPaymentStatus,
        });
      }

      if (totalApplied > 0) {
        tx.update(customerRef, {
          pendingBalance: Math.max(0, roundPKR(safeNumber(custData.pendingBalance, 0) - totalApplied)),
          updatedAt: serverTimestamp(),
        });
      }

      let purseBalanceAfter = readPurseSnapshot(purseSnap.exists(), purseSnap.data()).balance;
      if (totalApplied > 0) {
        const refSummary = lines
          .filter((l) => l.amountPaid > 0)
          .map((l) => l.orderNumber)
          .join(', ');
        const move = writePurseMovement(tx, {
          purseRef,
          purseSnapExists: purseSnap.exists(),
          purseData: purseSnap.data(),
          ledgerEntryId,
          sourceId: input.customerId,
          sourceType: 'delivery',
          type: 'delivery_in',
          direction: 'in',
          amount: totalApplied,
          paymentMethod: input.paymentMethod,
          date,
          reference: `${customerName} · ${refSummary}`.slice(0, 140),
          reason:
            clampStr(input.notes || '', 300) ||
            (input.markDelivered
              ? 'Delivery payment & garment handover'
              : 'Customer balance payment received'),
          uid,
          displayName,
        });
        purseBalanceAfter = move.balanceAfter;
      }

      return {
        ledgerEntryId,
        customerId: input.customerId,
        customerName,
        customerPhone,
        totalPaid: totalApplied,
        paymentMethod: input.paymentMethod,
        date,
        markedDelivered: input.markDelivered,
        notes: input.notes,
        lines,
        purseBalanceAfter,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- EXPENSES (with atomic purse debit + reversal on delete) ----------
export async function createExpense(
  data: Omit<Expense, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  idempotencyKey?: string,
  allowNegative = false,
): Promise<string> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const expenseId = (idempotencyKey || generateIdempotencyKey('exp')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 110);
  const ledgerEntryId = `exp_out_${expenseId}`.slice(0, 128);
  const path = `expenses/${expenseId}`;
  const amount = roundPKR(clampNumber(data.amount, 1, 10_000_000));

  try {
    const expRef = doc(db, 'expenses', expenseId);
    const purseRef = doc(db, 'purse', 'main');
    const txRef = doc(db, 'purse_transactions', ledgerEntryId);

    await runTransaction(db, async (tx) => {
      // ALL reads first
      const existingExpSnap = await tx.get(expRef);
      const existingTxSnap = await tx.get(txRef);
      if (existingExpSnap.exists() || existingTxSnap.exists()) {
        return; // idempotent retry
      }
      const purseSnap = await tx.get(purseRef);
      const purseState = readPurseSnapshot(purseSnap.exists(), purseSnap.data());
      const projected = roundPKR(purseState.balance - amount);
      if (projected < 0 && !allowNegative) {
        throw new NegativeBalanceWarningError(projected);
      }

      tx.set(expRef, {
        date: data.date,
        category: data.category,
        amount,
        paidBy: clampStr(data.paidBy, 80),
        notes: clampStr(data.notes || '', 500),
        billPhotoUrl: clampStr(data.billPhotoUrl || '', 1000),
        ledgerEntryId,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      writePurseMovement(tx, {
        purseRef,
        purseSnapExists: purseSnap.exists(),
        purseData: purseSnap.data(),
        ledgerEntryId,
        sourceId: expenseId,
        sourceType: 'expense',
        type: 'expense_out',
        direction: 'out',
        amount,
        paymentMethod: 'Cash',
        date: data.date,
        reference: `${data.category} · ${clampStr(data.paidBy, 40)}`,
        reason: clampStr(data.notes || `Shop expense: ${data.category}`, 400),
        uid,
        displayName,
      });
    });

    return expenseId;
  } catch (error) {
    if (isNegativeBalanceWarning(error)) throw error;
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExpense(id: string): Promise<void> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const path = `expenses/${id}`;
  const reversalLedgerId = `exp_rev_${id}`.slice(0, 128);

  try {
    const expRef = doc(db, 'expenses', id);
    const purseRef = doc(db, 'purse', 'main');
    const reversalTxRef = doc(db, 'purse_transactions', reversalLedgerId);

    await runTransaction(db, async (tx) => {
      // ALL reads first
      const expSnap = await tx.get(expRef);
      if (!expSnap.exists()) return;
      const purseSnap = await tx.get(purseRef);
      const existingRevSnap = await tx.get(reversalTxRef);

      const live = expSnap.data();
      const liveAmount = roundPKR(safeNumber(live.amount, 0));
      const hadPurseEntry = Boolean(live.ledgerEntryId);

      tx.delete(expRef);

      // Only credit back if the expense actually deducted from the purse (protects pre-purse historical records)
      if (hadPurseEntry && liveAmount > 0 && !existingRevSnap.exists()) {
        writePurseMovement(tx, {
          purseRef,
          purseSnapExists: purseSnap.exists(),
          purseData: purseSnap.data(),
          ledgerEntryId: reversalLedgerId,
          sourceId: id,
          sourceType: 'expense',
          type: 'reversal_in',
          direction: 'in',
          amount: liveAmount,
          paymentMethod: 'Cash',
          date: todayISO(),
          reference: `Reversal · ${String(live.category || 'Expense')}`,
          reason: 'Expense deleted: refunded to shop purse',
          uid,
          displayName,
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- OWNER-ONLY MANUAL PURSE ADJUSTMENTS ----------
export async function recordPurseAdjustment(input: {
  type: 'opening_balance' | 'deposit' | 'withdrawal' | 'reconciliation';
  amount: number; // For reconciliation: actual counted cash box balance (PKR)
  paymentMethod: PaymentMethod;
  date: string;
  reason: string;
  idempotencyKey?: string;
  allowNegative?: boolean;
}): Promise<PurseState> {
  const uid = requireUid();
  const displayName = requireDisplayName();
  const cleanReason = clampStr(input.reason, 400);
  if (cleanReason.length < 3) {
    throw new Error('Please enter a short reason (at least 3 characters) for audit records.');
  }

  const key = (input.idempotencyKey || generateIdempotencyKey('man')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const ledgerEntryId = `man_${input.type}_${key}`.slice(0, 128);
  const path = `purse_transactions/${ledgerEntryId}`;

  try {
    const purseRef = doc(db, 'purse', 'main');
    const txRef = doc(db, 'purse_transactions', ledgerEntryId);

    return await runTransaction(db, async (tx) => {
      const existingTxSnap = await tx.get(txRef);
      const purseSnap = await tx.get(purseRef);
      const current = readPurseSnapshot(purseSnap.exists(), purseSnap.data());

      if (existingTxSnap.exists()) {
        return {
          balance: current.balance,
          totalIn: current.totalIn,
          totalOut: current.totalOut,
          currency: 'PKR',
          openingBalanceSet: current.openingBalanceSet,
          lastTransactionId: ledgerEntryId,
          updatedBy: uid,
        };
      }

      if (input.type === 'opening_balance' && current.openingBalanceSet) {
        throw new Error('Opening balance is already set. Use Deposit, Withdrawal, or Reconciliation instead.');
      }

      let direction: 'in' | 'out' = 'in';
      let deltaAmount = 0;

      if (input.type === 'opening_balance') {
        const target = roundPKR(input.amount);
        if (!Number.isFinite(target) || target < 0) {
          throw new Error('Opening balance must be 0 or a positive PKR figure.');
        }
        const diff = roundPKR(target - current.balance);
        if (diff === 0) {
          // Initialize singleton doc cleanly without a 0-amount tx row
          if (purseSnap.exists()) {
            tx.update(purseRef, {
              openingBalanceSet: true,
              updatedBy: uid,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(purseRef, {
              balance: 0,
              totalIn: 0,
              totalOut: 0,
              currency: 'PKR',
              openingBalanceSet: true,
              updatedBy: uid,
              updatedAt: serverTimestamp(),
            });
          }
          return {
            balance: current.balance,
            totalIn: current.totalIn,
            totalOut: current.totalOut,
            currency: 'PKR',
            openingBalanceSet: true,
            updatedBy: uid,
          };
        }
        direction = diff >= 0 ? 'in' : 'out';
        deltaAmount = Math.abs(diff);
      } else if (input.type === 'deposit') {
        if (!Number.isFinite(input.amount) || input.amount <= 0) {
          throw new Error('Deposit amount must be a positive PKR figure.');
        }
        direction = 'in';
        deltaAmount = roundPKR(input.amount);
      } else if (input.type === 'withdrawal') {
        if (!Number.isFinite(input.amount) || input.amount <= 0) {
          throw new Error('Withdrawal amount must be a positive PKR figure.');
        }
        direction = 'out';
        deltaAmount = roundPKR(input.amount);
      } else {
        // Reconciliation: user enters actual counted cash box balance
        const counted = roundPKR(input.amount);
        if (!Number.isFinite(counted)) {
          throw new Error('Enter a valid counted cash box balance in PKR.');
        }
        const diff = roundPKR(counted - current.balance);
        if (diff === 0) {
          throw new Error('Counted balance already matches the live purse balance.');
        }
        direction = diff >= 0 ? 'in' : 'out';
        deltaAmount = Math.abs(diff);
      }

      const projected = roundPKR(current.balance + (direction === 'in' ? deltaAmount : -deltaAmount));
      if (projected < 0 && !input.allowNegative) {
        throw new NegativeBalanceWarningError(projected);
      }

      const labelMap = {
        opening_balance: 'Opening Balance',
        deposit: 'Cash Box Deposit',
        withdrawal: 'Cash Box Withdrawal',
        reconciliation: 'Cash Reconciliation',
      };

      const move = writePurseMovement(tx, {
        purseRef,
        purseSnapExists: purseSnap.exists(),
        purseData: purseSnap.data(),
        ledgerEntryId,
        sourceId: key,
        sourceType: 'manual',
        type: input.type,
        direction,
        amount: deltaAmount,
        paymentMethod: input.paymentMethod,
        date: input.date,
        reference: labelMap[input.type],
        reason: cleanReason,
        uid,
        displayName,
        markOpeningBalanceSet: input.type === 'opening_balance',
      });

      return {
        balance: move.balanceAfter,
        totalIn: direction === 'in' ? roundPKR(current.totalIn + deltaAmount) : current.totalIn,
        totalOut: direction === 'out' ? roundPKR(current.totalOut + deltaAmount) : current.totalOut,
        currency: 'PKR',
        openingBalanceSet: input.type === 'opening_balance' ? true : current.openingBalanceSet,
        lastTransactionId: ledgerEntryId,
        updatedBy: uid,
      };
    });
  } catch (error) {
    if (isNegativeBalanceWarning(error)) throw error;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- SETTINGS ----------
export async function saveShopSettings(settings: ShopSettings): Promise<void> {
  const uid = requireUid();
  const path = 'settings/shop';
  try {
    await setDoc(doc(db, 'settings', 'shop'), {
      brandName: clampStr(settings.brandName, 80),
      tagline: clampStr(settings.tagline || '', 140),
      phone: clampStr(settings.phone || '', 24),
      whatsapp: clampStr(settings.whatsapp || '', 24),
      address: clampStr(settings.address || '', 220),
      city: clampStr(settings.city || 'Karachi', 60),
      currency: 'PKR',
      defaultStitchingRate: clampNumber(settings.defaultStitchingRate, 0, 500_000),
      formalStitchingRate: clampNumber(settings.formalStitchingRate, 0, 500_000),
      weddingStitchingRate: clampNumber(settings.weddingStitchingRate, 0, 500_000),
      extraWorkRate: clampNumber(settings.extraWorkRate, 0, 500_000),
      monthlyExpenseBudget: clampNumber(settings.monthlyExpenseBudget, 0, 50_000_000),
      receiptFooter: clampStr(settings.receiptFooter || '', 240),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- STAFF INVITES & EMAIL-BASED AUTO-LINKING ----------
export interface StaffResolutionResult {
  status: 'authorized' | 'unauthorized' | 'disabled';
  role: UserRole | null;
  displayName?: string;
  justLinked?: boolean;
}

/**
 * Owner/Admin creates or updates a staff invite keyed by normalized email.
 * Never requires manually entering a Firebase UID.
 * If the invite is already linked to a Firebase UID, keeps staff/{uid} in sync atomically.
 */
export async function inviteOrUpdateStaff(input: {
  email: string;
  displayName: string;
  role: UserRole;
}): Promise<{ inviteEmail: string; alreadyLinked: boolean }> {
  const actorUid = requireUid();
  const validationError = validateStaffInviteInput(input);
  if (validationError) {
    throw new Error(validationError);
  }
  const emailKey = normalizeEmail(input.email);
  const safeName = clampStr(input.displayName, 80);
  const inviteRef = doc(db, 'staff_invites', emailKey);

  try {
    const snap = await getDoc(inviteRef);
    if (snap.exists()) {
      const existing = snap.data() as Partial<StaffInvite>;
      const batch = writeBatch(db);
      const linkedUid = typeof existing.uid === 'string' && existing.uid.trim() ? existing.uid.trim() : '';

      batch.update(inviteRef, {
        displayName: safeName,
        role: input.role,
        active: existing.status === 'disabled' ? false : true,
        status: existing.status === 'disabled' ? 'disabled' : linkedUid ? 'active' : 'invited',
        updatedAt: serverTimestamp(),
      });

      if (linkedUid) {
        const staffRef = doc(db, 'staff', linkedUid);
        const staffSnap = await getDoc(staffRef);
        if (staffSnap.exists()) {
          batch.update(staffRef, {
            displayName: safeName,
            role: input.role,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      return { inviteEmail: emailKey, alreadyLinked: Boolean(linkedUid) };
    }

    await setDoc(inviteRef, {
      email: emailKey,
      displayName: safeName,
      role: input.role,
      status: 'invited',
      active: true,
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { inviteEmail: emailKey, alreadyLinked: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_invites/${emailKey}`);
  }
}

/**
 * Atomically resolves a signed-in user's role by checking their existing staff/{uid} record
 * and, on first verified sign-in, auto-linking their pending staff_invites/{email} entry.
 */
export async function linkInvitedStaffOnSignIn(params: {
  uid: string;
  email: string;
  fallbackName?: string;
}): Promise<StaffResolutionResult> {
  const uid = params.uid.trim();
  const emailKey = normalizeEmail(params.email);
  if (!uid || !emailKey) {
    return { status: 'unauthorized', role: null };
  }

  const staffRef = doc(db, 'staff', uid);
  const inviteRef = doc(db, 'staff_invites', emailKey);

  try {
    return await runTransaction(db, async (tx) => {
      const staffSnap = await tx.get(staffRef);
      if (staffSnap.exists()) {
        const data = staffSnap.data() as Partial<StaffMember>;
        const isDisabled = data.active !== true || data.status === 'disabled';
        if (isDisabled) {
          return { status: 'disabled', role: null };
        }
        const validRole: UserRole =
          data.role && ['owner', 'admin', 'master', 'staff'].includes(data.role)
            ? data.role
            : 'staff';
        return {
          status: 'authorized',
          role: validRole,
          displayName: data.displayName || params.fallbackName,
          justLinked: false,
        };
      }

      const inviteSnap = await tx.get(inviteRef);
      if (!inviteSnap.exists()) {
        return { status: 'unauthorized', role: null };
      }

      const invite = inviteSnap.data() as Partial<StaffInvite>;
      if (invite.status === 'disabled' || invite.active !== true) {
        return { status: 'disabled', role: null };
      }

      if (invite.uid && invite.uid !== uid) {
        // Invite is already linked to a different Firebase account
        return { status: 'unauthorized', role: null };
      }

      const assignedRole: UserRole =
        invite.role && ['owner', 'admin', 'master', 'staff'].includes(invite.role)
          ? invite.role
          : 'staff';
      const displayName = clampStr(invite.displayName || params.fallbackName || emailKey.split('@')[0], 80);

      // Atomically create staff/{uid} and mark invite active + linked
      tx.set(staffRef, {
        email: emailKey,
        displayName,
        role: assignedRole,
        active: true,
        status: 'active',
        inviteEmail: emailKey,
        createdBy: invite.createdBy || uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(inviteRef, {
        uid,
        status: 'active',
        linkedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        status: 'authorized',
        role: assignedRole,
        displayName,
        justLinked: true,
      };
    });
  } catch (error) {
    console.warn('Staff invite auto-link failed:', error);
    // Fallback read in case staff/{uid} exists and invite lookup was denied
    try {
      const existingStaff = await getDoc(staffRef);
      if (existingStaff.exists()) {
        const data = existingStaff.data() as Partial<StaffMember>;
        if (data.active !== true || data.status === 'disabled') {
          return { status: 'disabled', role: null };
        }
        const validRole: UserRole =
          data.role && ['owner', 'admin', 'master', 'staff'].includes(data.role)
            ? data.role
            : 'staff';
        return {
          status: 'authorized',
          role: validRole,
          displayName: data.displayName || params.fallbackName,
          justLinked: false,
        };
      }
    } catch {
      // ignore fallback failure and fail closed
    }
    return { status: 'unauthorized', role: null };
  }
}

export async function updateStaffRole(params: {
  email?: string;
  uid?: string;
  role: UserRole;
}): Promise<void> {
  const emailKey = params.email ? normalizeEmail(params.email) : '';
  const targetUid = params.uid?.trim() || '';
  if (!emailKey && !targetUid) throw new Error('Staff record identifier missing.');

  const batch = writeBatch(db);
  try {
    if (emailKey) {
      const invRef = doc(db, 'staff_invites', emailKey);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        batch.update(invRef, {
          role: params.role,
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (targetUid) {
      const staffRef = doc(db, 'staff', targetUid);
      const staffSnap = await getDoc(staffRef);
      if (staffSnap.exists()) {
        batch.update(staffRef, {
          role: params.role,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, emailKey ? `staff_invites/${emailKey}` : `staff/${targetUid}`);
  }
}

export async function setStaffActiveState(params: {
  email?: string;
  uid?: string;
  active: boolean;
}): Promise<void> {
  const emailKey = params.email ? normalizeEmail(params.email) : '';
  const targetUid = params.uid?.trim() || '';
  if (!emailKey && !targetUid) throw new Error('Staff record identifier missing.');

  const batch = writeBatch(db);
  try {
    if (emailKey) {
      const invRef = doc(db, 'staff_invites', emailKey);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        const invData = invSnap.data() as Partial<StaffInvite>;
        const linked = Boolean(targetUid || invData.uid);
        batch.update(invRef, {
          active: params.active,
          status: params.active ? (linked ? 'active' : 'invited') : 'disabled',
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (targetUid) {
      const staffRef = doc(db, 'staff', targetUid);
      const staffSnap = await getDoc(staffRef);
      if (staffSnap.exists()) {
        batch.update(staffRef, {
          active: params.active,
          status: params.active ? 'active' : 'disabled',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, emailKey ? `staff_invites/${emailKey}` : `staff/${targetUid}`);
  }
}

export async function removeStaffRecord(params: {
  email?: string;
  uid?: string;
}): Promise<void> {
  const emailKey = params.email ? normalizeEmail(params.email) : '';
  const targetUid = params.uid?.trim() || '';
  if (!emailKey && !targetUid) throw new Error('Staff record identifier missing.');

  const batch = writeBatch(db);
  try {
    if (emailKey) {
      batch.delete(doc(db, 'staff_invites', emailKey));
    }
    if (targetUid) {
      batch.delete(doc(db, 'staff', targetUid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, emailKey ? `staff_invites/${emailKey}` : `staff/${targetUid}`);
  }
}

/**
 * Mirrors a legacy staff/{uid} document into staff_invites/{email} so all accounts
 * share the unified email-based management table (one-click migration).
 */
export async function migrateLegacyStaffMember(member: StaffMember): Promise<void> {
  const actorUid = requireUid();
  const emailKey = normalizeEmail(member.email);
  if (!emailKey) throw new Error('Legacy staff record has no valid email address.');

  const batch = writeBatch(db);
  const isActive = member.active && member.status !== 'disabled';
  try {
    batch.set(doc(db, 'staff_invites', emailKey), {
      email: emailKey,
      displayName: clampStr(member.displayName || emailKey.split('@')[0], 80),
      role: member.role,
      status: isActive ? 'active' : 'disabled',
      active: isActive,
      uid: member.id,
      linkedAt: serverTimestamp(),
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'staff', member.id), {
      status: isActive ? 'active' : 'disabled',
      inviteEmail: emailKey,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_invites/${emailKey}`);
  }
}

