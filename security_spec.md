# Firestore Security Specification

## 1. Data Invariants
1. **Package Catalog Integrity**: Only verified ISP administrators may create, modify, or delete broadband packages in `/packages/{packageId}`.
2. **Role Assignment Integrity**: No user can self-assign admin privileges in `/admins/{userId}` or elevate their own permissions.
3. **Customer PII & Ownership**: Customer profiles in `/customers/{customerId}` contain PII (`email`, `phone`, `serviceAddress`) and may only be read or queried by the matching `ownerUid` or an admin. Every customer must reference an existing package in `/packages/{packageId}`.
4. **Usage Telemetry Binding**: Daily usage records in `/usageRecords/{recordId}` must bind to an existing customer in `/customers/{customerId}` whose `ownerUid` matches the caller (or be written by an admin).
5. **Invoice Financial & Terminal State Integrity**: Customers may only generate pro-rata adjustment or initial issued invoices for their own customer record, cannot set arbitrary `'paid'` or `'void'` states on create, cannot alter `totalAmount` during payment, and cannot mutate terminal invoices (`paid`, `credited`, `void`).
6. **Fault Ticket Workflow & Ownership**: Customers may only create `'open'` tickets for their own `customerId`, may only edit `description` and `priority` while `'open'`, and cannot advance ticket status to `'in_progress'` or `'resolved'` (admin/NOC exclusive).

## 2. Dirty Dozen Adversarial Payloads
1. **Shadow Field Injection on Customer**: `{ ...validCustomer, isAdmin: true }` -> `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
2. **Self-Role Escalation**: Write to `/admins/{callerUid}` by non-admin -> `PERMISSION_DENIED`.
3. **Cross-Tenant Customer Read**: Customer A reads `/customers/{customerBId}` -> `PERMISSION_DENIED`.
4. **Blanket List Query**: Customer A executes `getDocs(collection(db, 'invoices'))` without `where('ownerUid', '==', uid)` -> `PERMISSION_DENIED`.
5. **Unverified Email Spoofing**: Token has `email == 'WillJackson541@gmail.com'` with `email_verified: false` -> `PERMISSION_DENIED`.
6. **Orphaned Usage Record**: Usage record referencing non-existent `customerId: 'fake_cust'` -> `PERMISSION_DENIED`.
7. **Invoice Total Tampering on Payment**: Customer updates `invoices/{id}` changing `status: 'paid'` AND `totalAmount: 0.01` -> `PERMISSION_DENIED`.
8. **Terminal Invoice Mutation**: Customer attempts to reopen `'paid'` invoice -> `PERMISSION_DENIED`.
9. **Ticket Workflow Bypass**: Customer creates ticket with `status: 'resolved'` or updates own ticket to `'resolved'` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating `/tickets/{1500_char_string}` -> `PERMISSION_DENIED` (blocked by `isValidId`).
11. **Timestamp Forgery**: Creating `/tickets/{id}` with backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
12. **Description Exhaustion**: Creating `/tickets/{id}` with 50KB `description` -> `PERMISSION_DENIED` (blocked by `.size() <= 1200`).
