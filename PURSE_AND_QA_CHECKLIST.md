# Well Stitch Tailor — Purse Ledger, Backfill Note & QA Checklist

## 1. Atomic Purse & Delivery Architecture

Every monetary event runs inside a single Firestore `runTransaction` with **all reads before writes** and a deterministic idempotency key (`ledgerEntryId` / `sourceId`):

- **Purse Singleton**: `purse/main` (`balance`, `totalIn`, `totalOut`, `currency: 'PKR'`, `openingBalanceSet`, `lastTransactionId`, `updatedBy`, `updatedAt`).
- **Immutable Ledger**: `purse_transactions/{ledgerEntryId}` (`update: false`, `delete: false` in `firestore.rules`).
- **Order Created with Advance**: `ord_adv_{orderId}` (`sale_in`). Retrying with the same key returns cleanly without creating duplicate orders or double-crediting.
- **Single Order Payment**: `pay_{orderId}_{key}` (`delivery_in`). Credits purse and updates order + customer pending balance atomically.
- **Multi-Order Delivery Payment (`collectDeliveryPayment`)**: `del_{key}` (`delivery_in`). Updates all selected orders, optional `Delivered / Returned` status, customer `pendingBalance`, and `purse/main` in one transaction.
- **Order Edited (`updateOrderDetails`)**: Reads live order snapshot inside the transaction and posts only the exact delta (`delivery_in` for increase, `reversal_out` for decrease).
- **Order Deleted (`deleteOrder`)**: Reads live order snapshot and reverses `liveAdvance` once (`ord_del_{orderId}`, `reversal_out`).
- **Shop Expense Created (`createExpense`)**: `exp_out_{expenseId}` (`expense_out`). Prompts Owner/Staff for confirmation if balance would go negative.
- **Shop Expense Deleted (`deleteExpense`)**: Reverses `exp_rev_{expenseId}` (`reversal_in`) **only if** the expense has a `ledgerEntryId` (so deleting pre-purse historical expenses never falsely inflates the cash box).
- **Owner-Only Manual Adjustments (`recordPurseAdjustment`)**: `opening_balance`, `deposit`, `withdrawal`, and `reconciliation` (enter actual counted cash; delta is calculated atomically inside the transaction).

## 2. Historical Purse Backfill Note

Existing customers, fabric intakes, measurements, orders, and expenses created **before** the Purse module was added are preserved untouched.

To initialize `purse/main` accurately without double-counting historical records:

1. **Count actual cash in hand** (physical drawer + connected JazzCash/Easypaisa/bank balance tracked as shop cash).
2. **Optional cross-check formula** (from historical records):
   `Expected Balance = Sum(all orders.advancePaid) − Sum(all expenses.amount)`
3. Sign in as the **Owner** (`www.abaan207@gmail.com`).
4. Open **Purse & Expenses → Set Opening Balance**.
5. Enter the **verified starting PKR amount** with a reason such as `Opening balance reconciled from historical ledger` and save.
6. Going forward, every new advance, delivery payment, expense, edit reversal, and deletion reversal updates `purse/main` automatically.

*(Tip: Do NOT re-run historical `orders.advancePaid` through `recordOrderPayment`—that would double-credit both `orders.advancePaid` and `purse.balance`.)*

## 3. QA Checklist (Mobile, Desktop & Security)

### Duplicate-Submit & Validation
- [ ] Double-tapping **Save Order**, **Save Payment**, **Collect & Deliver**, **Save Expense**, or **Purse Adjustment** creates only one record and one `purse_transactions` entry.
- [ ] Entering `-500`, `NaN`, or non-numeric strings in PKR fields is blocked with a friendly toast error.
- [ ] Discount greater than subtotal or advance greater than total is blocked on order create/edit.
- [ ] Entering an expense/withdrawal that drops `purse.balance` below `PKR 0` triggers the negative-balance warning and requires explicit confirmation.

### Idempotency & Reversals
- [ ] Creating an order with `PKR 2,000` advance adds `+2,000` (`sale_in`) to `purse/main`.
- [ ] Editing that order's advance from `2,000` to `1,500` records `reversal_out` of `-500` (net purse effect `+1,500`).
- [ ] Deleting a new order reverses its `advancePaid` once (`ord_del_{id}`).
- [ ] Deleting a new expense refunds its amount once (`exp_rev_{id}`).
- [ ] Deleting a **historical** expense (no `ledgerEntryId`) removes the expense without altering `purse/main`.

### Customer-Lookup Delivery Payment Flow
- [ ] Search by customer name, partial phone digits, or slip ID (`WST-...`).
- [ ] Confirm customer profile, fabric intake summary, latest Shalwar Kameez measurements, and unpaid orders load cleanly.
- [ ] Select multiple unpaid orders, adjust one to a partial PKR payment, pick payment method (`Cash`, `JazzCash`, `Easypaisa`, `Bank Transfer`), toggle **Mark selected orders Delivered**, and submit.
- [ ] Verify customer `pendingBalance`, each order's `remainingBalance` / `paymentStatus` / `status`, and `purse/main.balance` update together.
- [ ] Verify Receipt modal offers **Copy**, **Share** (native share sheet on mobile), **Print / PDF**, and **WhatsApp Receipt (`wa.me`)**.

### Security & Mobile Polish
- [ ] Verify `firestore.rules` blocks unauthenticated requests (`request.auth != null`) and unverified emails.
- [ ] Verify Staff accounts cannot perform `opening_balance`, `deposit`, `withdrawal`, or `reconciliation` adjustments, and cannot update/delete `purse_transactions`.
- [ ] Verify mobile bottom navigation (`Dashboard`, `Customers`, `Orders`, `Purse`, `More`) and FAB speed dial (`Delivery Payment`, `Add Expense`, `New Order`) respect safe-area insets and do not overlap keyboards.
- [ ] Toggle Airplane Mode: cached data displays, offline banner appears, and reconnecting syncs pending changes.
