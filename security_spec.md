# Security Specification — Well Stitch Tailor

## 1. Data Invariants
1. **Verified Team Gate**: All shop collections (`customers`, `customers/{id}/fabricIntakes`, `measurements`, `orders`, `expenses`, `settings`) are readable and writable only by verified `isOwner()` (`www.abaan207@gmail.com` with `email_verified == true`, or active `staff/{uid}` with `role == 'owner'`) or active `staff/{uid}` (`active == true`).
2. **PII Isolation**: Customer phones, WhatsApp numbers, CNICs, and addresses are never publicly readable or readable by arbitrary signed-in users outside the shop team.
3. **Immutability & Ownership**: `createdBy`, `createdAt`, and relational IDs (`customerId`, `orderNumber`) cannot be mutated on update.
4. **Server Timestamp Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on both create and update.
5. **Terminal State Locking**: Orders in status `'Delivered / Returned'` cannot be modified by staff; only `isOwner()` may reopen or adjust a delivered order.
6. **Admin-Only Destructive Operations**: Only `isOwner()` may delete customers, orders, measurements, expenses, fabric intakes, or modify `settings/shop` and `staff/{uid}`.
7. **Parent Existence (Master Gate)**: `fabricIntakes` require their parent `/customers/{customerId}` document to exist. `measurements` and `orders` require their referenced `customerId` document to exist.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/customers`: `auth: null`, `GET /customers/cust_1`
2. Unverified spoofed owner email: `auth: { email: "www.abaan207@gmail.com", email_verified: false }`, `GET /orders`
3. Random signed-in non-staff listing customers: `auth: { uid: "stranger", email_verified: true }`, `LIST /customers`
4. Shadow field injection on customer create: `{ ...validCustomer, isAdmin: true }`
5. Identity spoofing on order create: `{ ...validOrder, createdBy: "other_uid" }`
6. Forged client timestamp on expense create: `{ ...validExpense, createdAt: "2020-01-01T00:00:00Z" }`
7. Oversized string ID poisoning: `CREATE /customers/` + `"a".repeat(200)`
8. Negative amount expense injection: `{ ...validExpense, amount: -5000 }`
9. Staff privilege escalation: staff user updating `/staff/{ownUid}` with `{ role: "owner" }`
10. Staff modifying delivered order: order currently `'Delivered / Returned'`, staff sends `status: "Cutting"`
11. Orphan fabric intake: creating `/customers/nonexistent/fabricIntakes/fi_1`
12. Value poisoning on whitelisted order status update: `{ status: 12345 }` or `{ status: "Free" }`
