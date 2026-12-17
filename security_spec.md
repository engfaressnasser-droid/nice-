# Security Specification — NICE MART Café Ordering System

## 1. Data Invariants
1. Customers cannot browse or list other customers' or other tables' orders (`allow list` on `/orders` requires verified staff/admin or matching `customerUid`).
2. Individual order tracking (`allow get` on `/orders/{orderId}`) is restricted to verified staff/admin, the owning `customerUid`, or requests presenting a high-entropy unguessable `orderId` (`>= 24` chars) with no enumeration capability.
3. Order creation (`/orders/{orderId}`) enforces `status == 'pending'`, `createdAt == request.time`, `updatedAt == request.time`, non-negative `subtotal` and `total >= subtotal`, an existing active table in `/tables/{tableId}`, and at least one existing available product in `/products/{productId}`.
4. Order totals and line items are computed and validated server-side via `/api/orders/prepare` before submission.
5. Customers can never update or delete orders, change order prices, or alter order status.
6. Only authorized staff/admins (verified Google email in `staff_access` or bootstrapped owner `eng.faressnasser@gmail.com`) can transition order status (`pending -> accepted -> preparing -> ready -> delivered` or `-> cancelled` with reason) without altering `items`, `subtotal`, `total`, `tableId`, or `createdAt`.
7. Only administrators can manage `products`, `categories`, `tables`, `settings`, and `staff_access`.
8. Users cannot self-assign `staff` or `admin` roles in `/users/{userId}`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Customer creates order with `status: 'delivered'`** — rejected by `incoming().status == 'pending'`.
2. **Customer creates order with `total: 0` and negative subtotal `-50`** — rejected by `incoming().subtotal >= 0 && incoming().total >= incoming().subtotal`.
3. **Customer creates order for inactive or nonexistent `tableId: 'table-999'`** — rejected by `exists()` and `get(...).data.active == true`.
4. **Customer creates order with extra shadow field `isPaid: true`** — rejected by `data.keys().hasOnly(...)`.
5. **Customer updates existing order status from `pending` to `ready`** — rejected because `allow update` on `/orders` requires `isStaff()`.
6. **Customer lists `/orders` filtered by `tableId == 'table-2'`** — rejected because `allow list` requires `isStaff()` or `customerUid == request.auth.uid`.
7. **Customer reads `/orders/short-id` with guessable `< 24` char ID** — rejected by `orderId.size() >= 24`.
8. **Staff member attempts to modify `items` or `total` during status update** — rejected by `affectedKeys().hasOnly(['status', 'updatedAt', 'acceptedBy', 'cancelReason'])`.
9. **Staff member attempts to create/update a product price in `/products`** — rejected because `/products` write requires `isAdmin()`.
10. **Non-admin user registers `/users/{uid}` with `role: 'admin'`** — rejected because `/users` create enforces `incoming().role == 'customer'`.
11. **Unverified email token spoofing admin email (`email_verified: false`)** — rejected because `isAdmin()` requires `request.auth.token.email_verified == true`.
12. **Client-forged timestamp (`createdAt` in the past)** — rejected by `incoming().createdAt == request.time`.
