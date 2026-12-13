# Balcão Mini-ERP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a stock & sales mini-ERP (API + web) that runs with `docker compose up`, with data-driven RBAC, an immutable stock ledger and reports.

**Architecture:** npm-workspaces monorepo. `apps/api` is a Fastify app whose modules each own `routes.ts` (HTTP + Zod) and `service.ts` (business rules inside Prisma transactions). `apps/web` is a React SPA talking to `/api` through a same-origin proxy (Vite in dev, nginx in Docker).

**Tech Stack:** Node 24, TypeScript ~6.0, Fastify 5, Prisma 7.10 (+ `@prisma/adapter-pg`), PostgreSQL 17, Zod 4, Vitest, React 19, Vite 8, Tailwind CSS 4, TanStack Query 5, React Router 7, Recharts 3, lucide-react, sonner.

**Spec:** `docs/design/2026-12-12-mini-erp-design.md`

## Global Constraints

- Money is integer cents (`*_cents` / `*Cents`); quantities are integers.
- Code identifiers in English; every UI string, error message and doc in pt-BR.
- `products.stock_qty >= 0`, `price_cents >= 0`, `cost_cents >= 0`, `stock_movements.quantity <> 0` enforced by DB `CHECK`s.
- Stock movements are insert-only: no update/delete route or service function exists.
- Every route except `POST /api/auth/login` and `GET /api/health` requires auth; every mutating route declares a permission.
- Auth: JWT in `httpOnly` cookie `balcao_token`, `SameSite=Lax`, 8 h; passwords hashed with `node:crypto` scrypt.
- API errors are JSON `{ error: { code, message, details? } }` with codes `VALIDATION`(400), `UNAUTHENTICATED`(401), `FORBIDDEN`(403), `NOT_FOUND`(404), `CONFLICT`(409), `INSUFFICIENT_STOCK`(409).
- Dev Postgres on host port **5433** (5432 is taken by a local install).

## Permission keys (single source: `apps/api/src/modules/auth/permissions.ts`)

`products:read products:write stock:read stock:adjust purchases:read purchases:create sales:read sales:read_all sales:create sales:cancel reports:read audit:read users:manage`

Role → keys exactly as the spec §7 table (`sales:read_all` = Admin, Gerente; Vendedor has `sales:read` only → sees own sales).

## Review Focus

1. Same product twice in one sale/purchase payload → 400 `VALIDATION` (not a double lock or silent merge). Test in Task 6 and Task 7.
2. Discount larger than subtotal → 400. Test in Task 7.
3. Inactive product sold or inactive user with a still-valid cookie → 409 / 401. Tests in Task 7 and Task 3.
4. Vendedor opening another seller's sale by id → 404 (no existence leak). Test in Task 7.
5. CSV export with `;`, `"` and accents in product names → correctly quoted, UTF-8 BOM, `;` separator (Excel pt-BR). Test in Task 8.

---

### Task 1: Monorepo scaffold, Postgres and Prisma schema

**Files:** root `package.json` (workspaces `apps/*`), `tsconfig.base.json`, `eslint.config.js`, `.prettierrc`, `.editorconfig`, `.gitignore`, `.gitattributes`, `docker-compose.yml` (service `db`, postgres:17-alpine, port `5433:5432`, db/user/pass `balcao`), `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/prisma.config.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/*/migration.sql`, `apps/api/.env.example`.

- [ ] Write schema with models `Role, Permission, RolePermission, User, Category, Supplier, Product, StockMovement, Purchase, PurchaseItem, Sale, SaleItem, AuditLog` and enums `MovementType {PURCHASE SALE SALE_CANCEL ADJUSTMENT_IN ADJUSTMENT_OUT LOSS}`, `PaymentMethod {CASH PIX DEBIT CREDIT}`, `SaleStatus {COMPLETED CANCELED}`; snake_case table/column names via `@@map/@map`; `Sale.number` autoincrement unique; indexes on `stock_movements(product_id, created_at)`, `sales(created_at)`, `sales(user_id)`.
- [ ] `prisma migrate dev --create-only --name init`, append the four `CHECK` constraints to the SQL, then `prisma migrate dev`.
- [ ] Verify: `psql`/`prisma db execute` inserting a product with `stock_qty = -1` fails with check violation.
- [ ] Commit.

### Task 2: API core — app factory, errors, config, test harness

**Files:** `apps/api/src/app.ts`, `src/server.ts`, `src/config.ts`, `src/lib/prisma.ts`, `src/lib/errors.ts`, `src/lib/pagination.ts`, `test/helpers.ts`, `vitest.config.ts`, `test/health.test.ts`.

**Produces:**
- `buildApp(opts?: { logger?: boolean }): Promise<FastifyInstance>`
- `class AppError(statusCode, code, message, details?)` + helpers `notFound(entity)`, `conflict(msg)`, `forbidden()`, `insufficientStock(details)`.
- `paginationQuery` (Zod: `page` ≥1 default 1, `pageSize` 1–100 default 20) and `paginate(total, page, pageSize)` → `{ page, pageSize, total, totalPages }`.
- Test helpers: `resetDb()` (TRUNCATE all tables RESTART IDENTITY CASCADE then seed roles/permissions), `createUser(role: 'ADMIN'|'MANAGER'|'SELLER'|'STOCKIST')`, `loginAs(app, role) → cookie string`, `makeProduct(overrides)`.

- [ ] Test `GET /api/health` → 200 `{ status: 'ok' }`; unknown route → 404 `{ error: { code: 'NOT_FOUND' } }`; Zod failure → 400 `VALIDATION` with `details`.
- [ ] Implement; tests use `DATABASE_URL` pointing at `balcao_test` DB (vitest globalSetup runs `prisma migrate deploy`). Tests run with `fileParallelism: false`.
- [ ] Commit.

### Task 3: Auth & RBAC

**Files:** `src/modules/auth/{permissions.ts,password.ts,plugin.ts,routes.ts}`, `test/auth.test.ts`, `test/password.test.ts`.

**Produces:** `hashPassword(plain): Promise<string>` (`scrypt$<salt>$<hash>`), `verifyPassword(plain, stored): Promise<boolean>` (timingSafeEqual); `app.authenticate` preHandler setting `request.user: { id, name, email, role, permissions: Set<string> }`; `requirePermission(...keys)` preHandler (any-of); `ROLE_PERMISSIONS: Record<RoleName, PermissionKey[]>`.

- [ ] Tests: hash ≠ plain and verifies; wrong password false. Login ok → 200 + `Set-Cookie balcao_token` HttpOnly; wrong password → 401 with generic message "E-mail ou senha inválidos"; `GET /api/auth/me` without cookie → 401; me returns permissions array; **deactivated user with valid cookie → 401**; logout clears cookie; 11th login attempt in a minute → 429.
- [ ] Implement (permissions loaded from DB per request).
- [ ] Commit.

### Task 4: Catalog — categories, suppliers, products

**Files:** `src/modules/{categories,suppliers,products}/{routes.ts,service.ts}`, `test/catalog.test.ts`.

Routes: `GET/POST /api/categories`, `PUT/DELETE /api/categories/:id`; `GET/POST /api/suppliers`, `PUT /api/suppliers/:id`; `GET /api/products?search&categoryId&lowStock&active&page&pageSize`, `GET /api/products/:id`, `POST /api/products`, `PUT /api/products/:id`, `GET /api/products/lookup?code=` (SKU or barcode, active only). Reads need `products:read`, writes `products:write`. Product create/update never accepts `stockQty` or `costCents` (they come only from movements); create accepts optional `initialStock` + `initialCostCents` which writes an `ADJUSTMENT_IN` movement.

- [ ] Tests: STOCKIST creates product 201; SELLER create → 403; duplicate SKU → 409; `priceCents: -1` → 400; search matches name/SKU/barcode case-insensitively; `lowStock=true` returns only `stock_qty <= min_stock`; deleting a category in use → 409; `initialStock: 10` produces a movement with `balanceAfter: 10`.
- [ ] Implement.
- [ ] Commit.

### Task 5: Stock ledger core

**Files:** `src/modules/stock/{ledger.ts,cost.ts,routes.ts}`, `test/stock.test.ts`, `test/cost.test.ts`.

**Produces:**
- `weightedAverageCost(currentQty: number, currentCostCents: number, inQty: number, inCostCents: number): number` (rounds half-up to integer cents; when `currentQty <= 0` returns `inCostCents`).
- `applyMovement(tx: Prisma.TransactionClient, input: { productId: string; type: MovementType; quantity: number /* signed */; unitCostCents?: number; userId: string; note?: string; purchaseId?: string; saleId?: string }): Promise<StockMovement>` — `SELECT … FOR UPDATE` on the product, throws `insufficientStock` if new balance < 0, updates `stock_qty` (and `cost_cents` for `PURCHASE`/`ADJUSTMENT_IN` with cost), inserts movement with `balanceAfter`.
- Routes: `GET /api/stock/movements?productId&type&from&to&page` (`stock:read`), `POST /api/stock/adjustments` `{ productId, type: 'ADJUSTMENT_IN'|'ADJUSTMENT_OUT'|'LOSS', quantity > 0, note (min 3 chars) }` (`stock:adjust`).

- [ ] Tests: `weightedAverageCost(10, 500, 10, 700) === 600`; `(0, 0, 5, 333) === 333`; `(3, 100, 0 ...)` not called with 0 (Zod rejects). Adjustment OUT larger than stock → 409 `INSUFFICIENT_STOCK` and nothing written; after a mix of movements, `stock_qty === SUM(quantity)` for the product; SELLER adjustment → 403.
- [ ] Implement.
- [ ] Commit.

### Task 6: Purchases (entradas)

**Files:** `src/modules/purchases/{routes.ts,service.ts}`, `test/purchases.test.ts`.

Routes: `POST /api/purchases` `{ supplierId, invoiceNumber?, note?, items: [{ productId, quantity>0, unitCostCents>=0 }] (1..200) }` (`purchases:create`); `GET /api/purchases` (`purchases:read`, filters `supplierId, from, to`); `GET /api/purchases/:id`.

- [ ] Tests: product at 10 un / 500 → purchase 10 un @ 700 → stock 20, cost 600, one `PURCHASE` movement; total = Σ qty×cost; **duplicate productId in items → 400**; inactive supplier → 409; whole purchase rolls back if one product id doesn't exist (404, no movements).
- [ ] Implement (single `prisma.$transaction`, items locked in productId order to avoid deadlocks).
- [ ] Commit.

### Task 7: Sales (PDV) and cancellation

**Files:** `src/modules/sales/{routes.ts,service.ts}`, `test/sales.test.ts`.

Routes: `POST /api/sales` `{ items: [{ productId, quantity>0 }], discountCents>=0, paymentMethod, customerName? }` (`sales:create`) — price/cost snapshot taken from the product inside the transaction; `GET /api/sales?from&to&status&userId&page` (`sales:read`; without `sales:read_all` forced to own); `GET /api/sales/:id`; `POST /api/sales/:id/cancel { reason (min 5) }` (`sales:cancel`).

- [ ] Tests: sale of 2 un reduces stock by 2, `totalCents = subtotal − discount`, items carry `unitPriceCents` and `unitCostCents` snapshots; quantity > stock → 409 with `details: [{ productId, available, requested }]`; **two concurrent sales of the last unit → exactly one 201 and one 409, final stock 0**; **discount > subtotal → 400**; **inactive product → 409**; **duplicate productId → 400**; cancel returns stock with `SALE_CANCEL` movements and status `CANCELED`; second cancel → 409; SELLER cancel → 403; **SELLER listing sees only own sales and GET of another's sale → 404**; sale numbers are sequential.
- [ ] Implement.
- [ ] Commit.

### Task 8: Reports

**Files:** `src/modules/reports/{routes.ts,service.ts,abc.ts,csv.ts}`, `test/reports.test.ts`, `test/abc.test.ts`, `test/csv.test.ts`.

**Produces:** `classifyAbc(rows: { productId: string; revenueCents: number }[]): { productId; revenueCents; share; cumulativeShare; class: 'A'|'B'|'C' }[]` (sorted desc; A while cumulative share *before* the item < 0.80, B < 0.95, else C); `toCsv(headers: string[], rows: (string|number|null)[][]): string` (BOM, `;`, CRLF, quote fields containing `;`, `"`, CR/LF, double inner quotes).

Routes (all `reports:read`): `GET /api/reports/dashboard?from&to` → `{ revenueCents, salesCount, averageTicketCents, grossMarginCents, marginPct, lowStockCount, stockValueCents, dailySales[], topProducts[], byPaymentMethod[], byCategory[] }`; `GET /api/reports/sales?from&to&groupBy=day|month`; `GET /api/reports/abc?from&to`; `GET /api/reports/reorder`; `GET /api/reports/valuation`; each with `?format=csv`.

- [ ] Tests: `classifyAbc` on revenues [50,30,10,6,4] → A,A,B,B,C; canceled sales excluded from dashboard revenue; margin = Σ(price−cost)×qty − discount; **CSV of `Café "Pilão"; 500g`** → `"Café ""Pilão""; 500g"` and file starts with `﻿`; SELLER → 403.
- [ ] Implement with `$queryRaw` aggregates (convert bigint → number).
- [ ] Commit.

### Task 9: Users, roles matrix, audit

**Files:** `src/modules/users/{routes.ts,service.ts}`, `src/modules/roles/routes.ts`, `src/modules/audit/{routes.ts,log.ts}`, `test/admin.test.ts`.

**Produces:** `audit(tx, { userId, action, entity, entityId, data?, ip? })` — called from product/purchase/sale/adjustment/user/role mutations.

Routes: `GET/POST /api/users`, `PUT /api/users/:id` (name, email, roleId, active, password?) — `users:manage`; `GET /api/roles` (with permission keys), `GET /api/permissions`, `PUT /api/roles/:id/permissions { keys[] }` — `users:manage`; `GET /api/audit?entity&userId&from&to&page` — `audit:read`.

- [ ] Tests: admin creates user who can log in; duplicate e-mail → 409; admin cannot deactivate self or remove `users:manage` from own role → 409; removing `sales:create` from SELLER makes the next SELLER request 403 immediately; a sale creates an audit row `sale.create`; MANAGER → 403 on users.
- [ ] Implement.
- [ ] Commit.

### Task 10: Demo seed

**Files:** `apps/api/prisma/seed.ts`, `src/modules/auth/seed-rbac.ts` (shared with tests).

- [ ] Seed: 4 users (`admin@balcao.dev`, `gerente@…`, `vendedor@…`, `estoque@…`, password `balcao123` — documented in README as demo credentials), ~10 categories, ~8 suppliers, ~70 products of a neighborhood market, 120 days of purchases and sales generated through the real services (so ledger invariants hold), a few cancellations and losses, several products below minimum. Deterministic PRNG (seeded) so screenshots are reproducible.
- [ ] Verify: `npm run db:seed` then SQL check `stock_qty = SUM(movements)` for every product returns 0 mismatches.
- [ ] Commit.

### Task 11: Web foundation

**Files:** `apps/web/{package.json,vite.config.ts,index.html,tsconfig.json}`, `src/main.tsx`, `src/styles.css` (Tailwind 4 `@theme` tokens), `src/lib/{api.ts,format.ts,permissions.ts}`, `src/auth/AuthProvider.tsx`, `src/components/layout/{AppShell.tsx,Sidebar.tsx,Topbar.tsx}`, `src/components/ui/*` (Button, Input, Select, Badge, Card, Table, Dialog, Drawer, EmptyState, Pagination, Skeleton, Money), `src/pages/LoginPage.tsx`, `src/router.tsx`.

**Produces:** `api<T>(path, init?)` throwing `ApiError { status, code, message, details }`; `useAuth() → { user, can(key), login, logout }`; `<RequirePermission perm>`; `formatMoney(cents)`, `formatDate`, `parseMoneyInput("1.234,56") → 123456`.

- [ ] Unit tests (Vitest) for `formatMoney(123456) === 'R$ 1.234,56'` and `parseMoneyInput`.
- [ ] Implement; sidebar items hidden by permission; 401 anywhere → redirect to login.
- [ ] Verify in browser: login with each demo user shows a different menu.
- [ ] Commit.

### Task 12–15: Web feature pages

- **12 Catálogo:** Produtos (table with search/filters, stock badge, drawer form), Produto detail (kardex table + stock chart), Categorias, Fornecedores.
- **13 Vendas:** PDV (barcode/SKU input with Enter, product search, cart with qty steppers, discount, payment method, keyboard shortcuts F2 search / F9 finish, receipt dialog), Vendas list + detail + cancel dialog.
- **14 Estoque:** Movimentações (filters), Ajuste dialog, Entradas list + Nova entrada (multi-line form with live total).
- **15 Painel e Relatórios:** KPI tiles, daily revenue area chart, top products bars, payment-method split, category breakdown; Relatórios tabs (Vendas, Curva ABC, Reposição, Valorização) with CSV download.
- **16 Administração:** Usuários (table + form), Perfis (permission matrix with checkboxes, save), Auditoria (filterable log with JSON diff viewer).

Each: build page → verify in browser with the right role → commit.

### Task 17: Ship — Docker, CI, docs

**Files:** `apps/api/Dockerfile`, `apps/web/Dockerfile`, `apps/web/nginx.conf`, `docker-compose.yml` (db + api + web on :8080; api runs `migrate deploy` + seed-if-empty), `.github/workflows/ci.yml`, `README.md`, `docs/adr/0001…000N.md`, `docs/screenshots/*.png`, `LICENSE`.

- [ ] `docker compose up --build` → `http://localhost:8080` login works.
- [ ] CI: install, lint, typecheck, API tests with `postgres:17` service, web tests, build.
- [ ] README: pitch, screenshots, features, ER diagram (Mermaid), RBAC table, architecture, how to run, demo credentials, tests, decisions (ADRs), roadmap.
- [ ] Commit.
