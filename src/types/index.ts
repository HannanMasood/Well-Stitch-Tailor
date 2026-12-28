import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'owner' | 'admin' | 'master' | 'staff';

export type StaffStatus = 'invited' | 'active' | 'disabled';

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  master: 'Cutting Master',
  staff: 'Staff',
};

export function isOwnerOrAdminRole(role: UserRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

export type OrderStatus =
  | 'Fabric Received'
  | 'Cutting'
  | 'Stitching'
  | 'Finishing / Ironing'
  | 'Ready for Pickup'
  | 'Delivered / Returned';

export const ORDER_STATUS_SEQUENCE: OrderStatus[] = [
  'Fabric Received',
  'Cutting',
  'Stitching',
  'Finishing / Ironing',
  'Ready for Pickup',
  'Delivered / Returned',
];

export type PaymentStatus = 'Paid' | 'Partial' | 'Unpaid';
export type PaymentMethod = 'Cash' | 'JazzCash' | 'Easypaisa' | 'Bank Transfer';

export type OrderCategory =
  | 'Daily Wear'
  | 'Eid / Formal'
  | 'Wedding'
  | 'Kurta Pajama'
  | 'Waistcoat'
  | 'Alteration';

export const ORDER_CATEGORIES: OrderCategory[] = [
  'Daily Wear',
  'Eid / Formal',
  'Wedding',
  'Kurta Pajama',
  'Waistcoat',
  'Alteration',
];

export type FabricType =
  | 'Boski'
  | 'Wash & Wear'
  | 'Cotton'
  | 'Khaddar'
  | 'Lawn'
  | 'Latha'
  | 'Karandi'
  | 'Linen';

export const FABRIC_TYPES: FabricType[] = [
  'Boski',
  'Wash & Wear',
  'Cotton',
  'Khaddar',
  'Lawn',
  'Latha',
  'Karandi',
  'Linen',
];

export type FabricIntakeStatus =
  | 'In Storage'
  | 'Assigned to Order'
  | 'Returned to Customer'
  | 'Consumed';

export type ExpenseCategory =
  | 'Rent'
  | 'Electricity / Utility'
  | 'Master / Karigar Wages'
  | 'Threads / Buttons / Canvas'
  | 'Packaging'
  | 'Tea / Misc';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Electricity / Utility',
  'Master / Karigar Wages',
  'Threads / Buttons / Canvas',
  'Packaging',
  'Tea / Misc',
];

export interface StaffMember {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  status?: 'active' | 'disabled';
  inviteEmail?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: StaffStatus;
  active: boolean;
  uid?: string;
  linkedAt?: Timestamp | null;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  whatsapp?: string;
  cnic?: string;
  address?: string;
  notes?: string;
  isVip: boolean;
  totalOrders: number;
  lifetimeSpend: number;
  pendingBalance: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FabricIntake {
  id: string;
  customerId: string;
  fabricType: FabricType;
  metersReceived: number;
  unit: 'meters' | 'yards';
  color: string;
  defectNotes?: string;
  photoUrl?: string;
  status: FabricIntakeStatus;
  receivedDate: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface KameezMeasurements {
  length: string;
  chest: string;
  waist: string;
  hip: string;
  shoulder: string;
  sleeveLength: string;
  cuff: string;
  bicep: string;
  collarBan: string;
  neckDepth: string;
  frontPocket: string;
  sidePocket: string;
  backPocket: string;
  damanStyle: 'Straight' | 'Round' | 'Chauk';
}

export interface ShalwarMeasurements {
  length: string;
  waist: string;
  paincha: string;
  thigh: string;
  style: 'Shalwar' | 'Trouser' | 'Pajama';
}

export interface StitchingNotes {
  collarStyle: string;
  placket: string;
  buttons: string;
  embroidery: string;
  cuttingMasterNotes: string;
}

export interface MeasurementProfile {
  id: string;
  customerId: string;
  customerName: string;
  label: string;
  version: number;
  measuredDate: string;
  unit: 'in' | 'cm';
  isActive: boolean;
  kameez: KameezMeasurements;
  shalwar: ShalwarMeasurements;
  stitchingNotes: StitchingNotes;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  measurementId?: string;
  measurementLabel?: string;
  category: OrderCategory;
  fabricType: FabricType | 'Customer Own';
  fabricColor?: string;
  fabricMeters?: number;
  suitCount: number;
  status: OrderStatus;
  stitchingCharges: number;
  extraCharges: number;
  discount: number;
  totalAmount: number;
  advancePaid: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  orderDate: string;
  deliveryDate: string;
  assignedMaster?: string;
  notes?: string;
  fabricPhotoUrl?: string;
  referencePhotoUrl?: string;
  lastLedgerEntryId?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  paidBy: string;
  notes?: string;
  billPhotoUrl?: string;
  ledgerEntryId?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PurseState {
  balance: number;
  totalIn: number;
  totalOut: number;
  currency: 'PKR';
  openingBalanceSet: boolean;
  lastTransactionId?: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export type PurseTransactionType =
  | 'sale_in'
  | 'delivery_in'
  | 'expense_out'
  | 'opening_balance'
  | 'deposit'
  | 'withdrawal'
  | 'reconciliation'
  | 'reversal_in'
  | 'reversal_out';

export type PurseSourceType = 'order' | 'expense' | 'delivery' | 'manual';

export interface PurseTransaction {
  id: string;
  ledgerEntryId: string;
  sourceId: string;
  sourceType: PurseSourceType;
  type: PurseTransactionType;
  direction: 'in' | 'out';
  amount: number;
  signedDelta: number;
  balanceBefore: number;
  balanceAfter: number;
  paymentMethod: PaymentMethod;
  date: string;
  reference: string;
  reason?: string;
  createdBy: string;
  createdByName?: string;
  createdAt?: Timestamp | null;
}

export interface DeliveryAllocation {
  orderId: string;
  amount: number;
}

export interface DeliveryReceiptOrderLine {
  orderId: string;
  orderNumber: string;
  amountPaid: number;
  previousBalance: number;
  remainingBalance: number;
  newStatus: OrderStatus;
  paymentStatus: PaymentStatus;
}

export interface DeliveryReceiptSummary {
  ledgerEntryId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  totalPaid: number;
  paymentMethod: PaymentMethod;
  date: string;
  markedDelivered: boolean;
  notes?: string;
  lines: DeliveryReceiptOrderLine[];
  purseBalanceAfter: number;
  wasDuplicateRetry?: boolean;
}

export interface ShopSettings {
  brandName: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  currency: 'PKR';
  defaultStitchingRate: number;
  formalStitchingRate: number;
  weddingStitchingRate: number;
  extraWorkRate: number;
  monthlyExpenseBudget: number;
  receiptFooter: string;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export type AppRoute =
  | 'dashboard'
  | 'orders'
  | 'customers'
  | 'measurements'
  | 'sales'
  | 'expenses'
  | 'settings';
