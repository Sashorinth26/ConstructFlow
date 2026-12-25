# Repository structure, ownership and workflow

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** D56 is included. No application code before "Coding allowed: YES".

## 1. The whole repository

```text
constructflow/
  CLAUDE.md                    rules for Claude Code, shared by everyone
  CLAUDE.local.md              "I am Member 2". Different on each laptop, never in Git
  README.md
  package.json                 connects client, server and shared
  docker-compose.yml           local MongoDB as a replica set
  .env.example                 setting names only
  .github/
    CODEOWNERS                 who must review which folder
    pull_request_template.md
    workflows/checks.yml       automatic checks
  .claude/
    settings.json              shared Claude Code settings
    rules/                     one rule file for each member, loaded for that member's folders
      m1-procurement.md  m2-inventory.md  m3-site.md  m4-finance.md
  scripts/docs-check.js        M1  checks paths and names in the guides
  scripts/create-admin.js      M1  creates the first administrator once (D60)
  docs/                        design, decisions, logs
    guides/                    learning guides: master and one for each member
  shared/                      rules used by both server and client
  server/                      Express API
  client/                      React website
  e2e/                         a few full tests in a real browser
```

## 2. Backend tree

```text
server/
  package.json
  src/
    server.js                  checks the database supports transactions, then starts
    app.js                     adds middleware and module routes
    container.js               creates the REAL services and connects them
    config/env.js              M4  stops at startup if a setting is missing (D68)
    common/
      auth/                    M1  login, sessions, users, permissions, scope, statusChange.js
      audit/                   M1  audit log
      attachments/             M1  file uploads (Stage C)
      security/                M1  security headers, CSRF, login limits
      numbering/               M2  document numbers
      errors/                  M3  error classes and central error handler
      http/                    M3  request ID, validation, answers, paging, crudRoutes.js
      exports/                 M2  PDF and CSV
      transactions/            M4  TransactionRunner, repeated-request protection
    modules/
      procurement/             M1
      inventory/               M2
      site/                    M3
      finance/                 M4
  dev/
    container.dev.js           replaces unfinished services with fakes. Deleted at IC2
  seeds/                       M2 leads. One file per module, fictional data only
  tests/
    setup/                     M4  test database and helpers
    fakes/                     one folder per module, written by the module owner
    contracts/                 one file per record service: fake and real must both pass
    flows/                     full business flows
    concurrency/               two users at the same moment
    reconciliation/            numbers kept twice must match
```

**Inside every module, the same shape:**

```text
modules/inventory/
  index.js                     the only file other modules may use
  routes/        goodsReceipt.routes.js
  controllers/   goodsReceipt.controller.js
  actions/       GoodsReceiptActions.js
  records/       StockRecords.js
  domain/        replenishment.js
  models/        goodsReceipt.model.js
  repositories/  StockMovementRepository.js      only the seven named in section 4
  reports/       InventoryReports.js             read only
  tests/         unit/  api/
```

## 3. Frontend tree

```text
client/
  package.json  vite.config.js  tailwind.config.js  index.html
  src/
    main.jsx                   starts the website
    app/                       M3
      App.jsx  router.jsx  providers.jsx
      layout/                  AppShell, Sidebar, Topbar
      menu.js                  joins the menu of each module
    auth/                      M1  LoginPage, ChangePasswordPage, useCurrentUser, PermissionGuard
    admin/                     M1  UsersPage, AuditLogPage
    home/                      M3  OverviewPage, MyApprovalsPage, ProfilePage
    shared/
      ui/                      M3  see section 6
      api/                     M3  apiClient (CSRF, errors, request ID)
      format/                  M3  dates. Money and quantity come from shared/
      forms/LineItemsEditor    M1  add and remove material lines
    modules/
      procurement/             M1
      inventory/               M2
      site/                    M3
      finance/                 M4
```

**Inside every module:**

```text
modules/inventory/
  routes.jsx                   pages and addresses of this module
  menu.js                      menu items and the permission each needs
  pages/         GoodsReceiptListPage.jsx, GoodsReceiptFormPage.jsx, GoodsReceiptDetailPage.jsx
                 MaterialListPage.jsx    simple group: one page with a side panel
  components/    parts used only in this module
  api/           goodsReceiptApi.js      calls to the server (TanStack Query)
  tests/
```

**Shared rules folder:**

```text
shared/src/
  quantity.js                  M2
  money.js                     M4
  errorCodes.js                M3
  procurement/  inventory/  site/  finance/      one owner each
    schemas.js                 Zod: which input is allowed
    statuses.js                status names
    permissions.js             permission names
  roles.js                     M1  which role has which permission
```

Each member has their own files here too, so four people do not edit one long list.

## 4. What each layer does

Follow one request from top to bottom:

| Layer | Simple meaning | May do | Must not do |
|---|---|---|---|
| **Route** | The door | Connect an address to checks and a controller | Contain logic |
| **Validation** (Zod schema) | The guard who checks the form | Refuse missing, wrong or extra input | Read the database |
| **Controller** | The receptionist | Read the request, call one action, send the answer | Decide business rules |
| **Action service** | The manager | Run one business action in one transaction, check scope and status | Change data directly, or call another action service |
| **Record service** | The keeper of one cupboard | Protect one module's data, for example "stock never below zero" | Open a transaction, or call an action service |
| **Domain** | The calculator | Pure calculation, for example supplier score | Read or save anything |
| **Repository** | The librarian | Difficult or reused queries | Decide business rules |
| **Model** | The shape of one record | Fields, limits, indexes | Know about other modules |

Two kinds of validation: the **schema** checks that the input is well formed. The **service** checks that it is allowed now.

Simple groups such as suppliers use the same path with a short action service. Do not add empty files only to fill the pattern.

**Only seven repositories (D55 S5):** `PurchaseOrderRepository` (M1), `StockBalanceRepository`, `StockMovementRepository` (M2), `SiteRequestRepository`, `SiteUsageRepository` (M3), `CostEntryRepository`, `InvoiceRepository` (M4). Other services use the Mongoose models of **their own** module directly.

Fewer repositories never means access to another module's data. These side roads are forbidden and checked:

| Side road | Stopped by |
|---|---|
| Import of another module's model or repository | Lint rule (T-A03). Exceptions: section 7, rule 8 (D67) |
| `populate` or looking up a model by name, **also on the module's own collections** (D66) | Automatic check (T-S05) |
| The stages `$lookup`, `$unionWith`, `$graphLookup` (read other collections), `$merge`, `$out` (can write into them), **also on the module's own collections** (D66) | Automatic check (T-S05) |
| Direct database driver call (D66) | Automatic check (T-S05) |

The automatic check covers all of `server/src/modules/`. Defining your own model in `models/` is allowed, and so is other aggregation on the module's own collection. Inside `models/`, `model()` takes no third argument (a collection name). The check does not cover `server/src/common/`, `server.js` or test setup.

**Two shared helpers (D55 S7):**

| Helper | Owner | Does | Never does |
|---|---|---|---|
| `crudRoutes` | M3 | Prepares list, details, create, edit and delete addresses with login, permission, scope and validation | Start without a permission or scope rule |
| `statusChange` | M1 | Checks status, "different person" and reason, saves the submitted copy, writes the audit entry, all in the caller's transaction | Contain stock, reservation, cost, matching, budget or payment logic |

A record without a place, such as a supplier, says so openly: `scope: "none"` with a reason. A missing rule is an error, never "allowed".
Special logic stays visible in the member's own action service.

## 5. Exact ownership

**One owner per file.** Owners write the code, tests, documentation and viva notes. Others may read everything.

### M1 Procurement

Folders: `server/src/modules/procurement/`, `client/src/modules/procurement/`, `shared/src/procurement/`.

| CRUD group | Action service | Model, routes, controller | Main pages |
|---|---|---|---|
| M1.1 Suppliers | `SupplierActions.js` | `supplier.model.js`, `supplier.routes.js`, `supplier.controller.js` | `SupplierListPage`, `SupplierDetailPage` with side panel |
| M1.2 Requisitions | `RequisitionActions.js` | `requisition.model.js`, `requisition.routes.js`, `requisition.controller.js` | `RequisitionListPage`, `RequisitionFormPage`, `RequisitionDetailPage` |
| M1.3 RFQs | `RfqActions.js` | `rfq.model.js`, `rfq.routes.js`, `rfq.controller.js` | `RfqListPage`, `RfqFormPage`, `RfqDetailPage` |
| M1.4 Quotations | `QuotationActions.js` | `quotation.model.js`, `quotation.routes.js`, `quotation.controller.js` | `QuotationFormPage`, `QuotationDetailPage`. The list is on the RFQ page |
| M1.5 Purchase orders | `PurchaseOrderActions.js` | `purchaseOrder.model.js`, `purchaseOrder.routes.js`, `purchaseOrder.controller.js` | `PurchaseOrderListPage`, `PurchaseOrderFormPage`, `PurchaseOrderDetailPage` |
| M1.6 Supplier evaluations | `SupplierEvaluationActions.js` | `supplierEvaluation.model.js`, `supplierEvaluation.routes.js`, `supplierEvaluation.controller.js` | `SupplierEvaluationListPage` with side panel |

- **Record services:** SupplierRecords, RequisitionRecords, OrderRecords, ProcurementApprovals
- **Calculations** in `domain/`: supplierScoring.js, supplierPerformance.js
- **Other pages:** ProcurementDashboardPage. The quotation comparison is part of `RfqDetailPage`

### M2 Inventory

Folders: `server/src/modules/inventory/`, `client/src/modules/inventory/`, `shared/src/inventory/`.

| CRUD group | Action service | Model, routes, controller | Main pages |
|---|---|---|---|
| M2.1 Materials | `MaterialActions.js` | `material.model.js`, `material.routes.js`, `material.controller.js` | `MaterialListPage` with side panel |
| M2.2 Warehouses and stock levels | `WarehouseActions.js` | `warehouse.model.js`, `warehouse.routes.js`, `warehouse.controller.js` | `WarehouseListPage` with side panel |
| M2.3 Goods receipts | `GoodsReceiptActions.js` | `goodsReceipt.model.js`, `goodsReceipt.routes.js`, `goodsReceipt.controller.js` | `GoodsReceiptListPage`, `GoodsReceiptFormPage`, `GoodsReceiptDetailPage` |
| M2.4 Material issues | `MaterialIssueActions.js` | `materialIssue.model.js`, `materialIssue.routes.js`, `materialIssue.controller.js` | `MaterialIssueListPage`, `MaterialIssueFormPage`, `MaterialIssueDetailPage` |
| M2.5 Warehouse transfers | `WarehouseTransferActions.js` | `warehouseTransfer.model.js`, `warehouseTransfer.routes.js`, `warehouseTransfer.controller.js` | `WarehouseTransferListPage`, `WarehouseTransferDetailPage` with side panel |
| M2.6 Stock adjustments | `StockAdjustmentActions.js` | `stockAdjustment.model.js`, `stockAdjustment.routes.js`, `stockAdjustment.controller.js` | `StockAdjustmentListPage` with side panel |
| M2.7 Return receipts | `ReturnReceiptActions.js` | `returnReceipt.model.js`, `returnReceipt.routes.js`, `returnReceipt.controller.js` | `ReturnReceiptListPage` with side panel |

- **Record services:** MaterialRecords, StockRecords, TransitRecords, InventoryApprovals
- **Calculations** in `domain/`: replenishment.js, stockRules.js
- **Other pages:** StockBalancesPage, StockMovementsPage, ReplenishmentPage, TransitDiscrepanciesPage, InventoryDashboardPage
- **Also:** stockBalance, reservation, stockMovement, transitDiscrepancy models. TransitDiscrepancyActions with its route and controller (part of M2.4)

### M3 Site

Folders: `server/src/modules/site/`, `client/src/modules/site/`, `shared/src/site/`.

| CRUD group | Action service | Model, routes, controller | Main pages |
|---|---|---|---|
| M3.1 Projects and sites | `ProjectActions.js` | `project.model.js`, `project.routes.js`, `project.controller.js` | `ProjectListPage`, `ProjectDetailPage` with side panel |
| M3.2 Material plans | `MaterialPlanActions.js` | `materialPlan.model.js`, `materialPlan.routes.js`, `materialPlan.controller.js` | `MaterialPlanListPage`, `MaterialPlanFormPage`, `MaterialPlanDetailPage` |
| M3.3 Site requests | `SiteRequestActions.js` | `siteRequest.model.js`, `siteRequest.routes.js`, `siteRequest.controller.js` | `SiteRequestListPage`, `SiteRequestFormPage`, `SiteRequestDetailPage` |
| M3.4 Site receipts | `SiteReceiptActions.js` | `siteReceipt.model.js`, `siteReceipt.routes.js`, `siteReceipt.controller.js` | `SiteReceiptListPage`, `SiteReceiptFormPage`, `SiteReceiptDetailPage` |
| M3.5 Consumption | `ConsumptionActions.js` | `consumption.model.js`, `consumption.routes.js`, `consumption.controller.js` | `ConsumptionListPage` with side panel |
| M3.6 Waste | `WasteActions.js` | `waste.model.js`, `waste.routes.js`, `waste.controller.js` | `WasteListPage` with side panel |
| M3.7 Site returns | `SiteReturnActions.js` | `siteReturn.model.js`, `siteReturn.routes.js`, `siteReturn.controller.js` | `SiteReturnListPage` with side panel |

- **Record services:** ProjectRecords, RequestRecords, SiteStockRecords, SiteReturnRecords, SiteApprovals
- **Calculations** in `domain/`: variance.js, wasteRate.js
- **Other pages:** SiteBalancesPage, VariancePage, SiteDashboardPage
- **Also:** site and siteBalance models

### M4 Finance

Folders: `server/src/modules/finance/`, `client/src/modules/finance/`, `shared/src/finance/`.

| CRUD group | Action service | Model, routes, controller | Main pages |
|---|---|---|---|
| M4.1 Budgets and overrides | `BudgetActions.js` | `budget.model.js`, `budget.routes.js`, `budget.controller.js` | `BudgetListPage`, `BudgetDetailPage` with side panel |
| M4.2 Invoices | `InvoiceActions.js` | `invoice.model.js`, `invoice.routes.js`, `invoice.controller.js` | `InvoiceListPage`, `InvoiceFormPage`, `InvoiceDetailPage` |
| M4.3 Invoice disputes | `InvoiceDisputeActions.js` | `invoiceDispute.model.js`, `invoiceDispute.routes.js`, `invoiceDispute.controller.js` | `InvoiceDisputeListPage` with side panel |
| M4.4 Payments | `PaymentActions.js` | `payment.model.js`, `payment.routes.js`, `payment.controller.js` | `PaymentListPage` with side panel |
| M4.5 Material expenses | `MaterialExpenseActions.js` | `materialExpense.model.js`, `materialExpense.routes.js`, `materialExpense.controller.js` | `MaterialExpenseListPage` with side panel |
| M4.6 Budget revisions | `BudgetRevisionActions.js` | `budgetRevision.model.js`, `budgetRevision.routes.js`, `budgetRevision.controller.js` | Panel on `BudgetDetailPage` |

- **Record services:** CostingService, BudgetRecords, ExpenseRecords, FinanceApprovals
- **Calculations** in `domain/`: threeWayMatch.js, averageCost.js, commitments.js, aging.js
- **Other pages:** ProjectCostPage, PayablesAgingPage, StockValuePage, ReconciliationPage, FinanceDashboardPage. Matching is part of `InvoiceDetailPage`, the budget position is part of `BudgetDetailPage`
- **Also:** materialCostBalance and costEntry models

### Shared work

| Owner | Files |
|---|---|
| **M1** | `common/auth` with `ApprovalList.js` for `GET /approvals/mine` (D58), `common/audit`, `common/security`, `common/attachments`, `shared/src/roles.js`, `client/src/auth`, `client/src/admin`, `LineItemsEditor`, `.github/`, `scripts/` |
| **M2** | `common/numbering`, `common/exports`, `shared/src/quantity.js`, `seeds/`, `docker-compose.yml`, `.env.example` |
| **M3** | `common/errors`, `common/http`, `app.js`, `shared/src/errorCodes.js`, `client/src/app`, `client/src/home`, `client/src/shared` except the line editor, Tailwind theme |
| **M4** | `common/transactions`, `config/` (D68), `server.js`, `container.js`, `server/dev`, `shared/src/money.js`, `server/tests/setup` |
| **Each member** | Their own guide in `docs/guides/` |
| **Together** | `CLAUDE.md`, `docs/design`, `docs/guides/MASTER_SYSTEM_GUIDE.md`, `package.json` files, `tests/flows`, `e2e`. Any change needs one more member's approval (D69: see section 9) |

## 6. Shared parts

**Middleware, in this order:** request ID, security headers, size limit, session, CSRF, login limit, then for each route: logged in, permission, validation, idempotency key. The error handler is last.

**UI components (M3):** PageHeader, ScopeSelector, DataTable, FilterBar, Pagination, SidePanel, FormField, SelectField, DateField, QuantityInput, MoneyText, StatusBadge, KpiCard, ChartCard, ApprovalActionBar, ConfirmDialog, ReasonDialog, LineTable, ChangePreview, HistoryList, LinkedRecords, Alert, Toast, LoadingState, EmptyState, ErrorState.

A member builds a page from these. A new shared component is requested from M3, or built by the member and reviewed by M3 (D69: by the user).

## 7. How modules talk to each other

1. A module imports only another module's `index.js`. A lint rule refuses anything else.
2. `index.js` exposes **record services only**. Never models, controllers or actions. It imports and exports only from its own `records/`.
3. The action service that starts the work opens **one** transaction and passes the same `session` to every record service.
4. Record services may call only these others: BudgetRecords calls CostingService, RequestRecords and OrderRecords. CostingService calls OrderRecords. Nothing else.
5. The `...Approvals` services and the methods marked "read only" never change data (D58). A page or report that needs data of another module uses them, never the other module's collection.
6. All methods, inputs and errors are in `05_API_CONTRACT.md`, section 5.
7. On the website, modules do not import each other. They link to each other's pages.
8. Narrow exceptions to rule 1 (D67). Nobody else gets one. All may use `shared/`.

| File | May import from a module |
|---|---|
| `server/src/app.js` | Only `modules/*/routes/` |
| `server/src/container.js` and `server/dev/container.dev.js` | Only `actions/`, `records/`, `reports/`, `repositories/` and `index.js`. Never models, controllers or routes |
| Tests | What they test |

`seeds/` has no exception. Seeds use `container.js`.

9. `server/` and `client/` never import each other. They share code only through `shared/`.
10. `shared/` imports only from `shared/` and from downloaded packages. Never from `server/` or `client/`.

**The largest transaction, as an example.** A site confirms receipt of 95 out of 100:

| Step | Called | Owner |
|---|---|---|
| 1 | `SiteReceiptActions` opens the transaction | M3 |
| 2 | `TransitRecords.confirmIssue` marks 95 received and opens a discrepancy for 5 | M2 |
| 3 | `SiteStockRecords.receive` adds 95 to the site | M3 |
| 4 | `RequestRecords` updates the request line | M3 |
| 5 | `CostingService.record` moves the value of 95 to the project | M4 |
| 6 | `AuditService.write`, then commit | M1, M4 |

If step 5 fails, steps 2, 3 and 4 are cancelled too. The refusal is saved separately in the audit log.

## 8. Developing alone, without waiting

1. Before a phase, all members agree the contracts it needs.
2. The **owner** of a record service writes three things first: the contract in `05_API_CONTRACT.md`, section 5, a small fake, and contract tests. A comment above each method repeats inputs, result and errors (D55 S3).
3. Others build against the fake.
4. When the real service is ready, it must pass the **same** contract tests. Then it replaces the fake.

**Fakes can never reach the final system:**

- `container.js` connects real services only. It cannot import a fake: a lint rule and a test check this.
- Fakes live in `server/tests/fakes`, outside `server/src`, so they are not in the deployed container.
- `server/dev/container.dev.js` is the only way to run with fakes, and it refuses to start when the environment is production.
- At IC2 (week 4) `server/dev` is deleted. After that, fakes exist only in unit tests.
- Flow, concurrency and reconciliation tests always use real services and a real replica set.

**Daily commands** (created in Phase 1): start the database, start the app, load demo data, run my module's tests, run all tests.

## 9. Git workflow

```text
main  (protected, always works)
  m1/login-session
  m2/goods-receipt-posting
  m3/site-request-form
  m4/costing-service
```

1. Update `main`. Create a branch: `m<number>/<short-name>`.
2. Commit small steps. Message example: `inventory: post goods receipt in one transaction`.
3. Bring in the latest `main` every day.
4. Open a pull request within three days. Keep it small, about 400 changed lines or less.
5. Automatic checks: lint, module borders, tests, build, dependency audit, secret scan, and `docs:check` for the guides.
   The pull request template asks: guide updated? State correct? Who helped?
6. Review: one other member. If the change touches another owner's files, **that owner** must approve.
   **While D69 applies** (one developer): the user reviews each pull request personally, and the required automatic checks replace every other member's approval in this document.
7. Squash and merge. Delete the branch.
8. At each checkpoint, tag `main`: `ic1`, `ic2` and so on.

| Situation | What to do |
|---|---|
| I need a change in another module | Ask its owner, or open a pull request that the owner approves (D69: the user reviews it) |
| Two people changed the same file | The later one merges `main` into their branch and tests again |
| `main` is broken | Everyone stops. Undo the last merge first, then find the cause |
| A contract must change | Change `05_API_CONTRACT.md` first. The owner and all users approve (D69: the user) |

Everyone commits with their own GitHub account, so individual work is visible. Record AI help honestly, following the module rules.

## 10. How Claude Code respects ownership

All four members use Claude Code. It must know **who** is working. Five layers, from guidance to real enforcement:

| Layer | What it does | How strong |
|---|---|---|
| **1. `CLAUDE.local.md`** on each laptop | Contains one line: "I am Member 2 (inventory)". Claude Code loads it at every start. Never in Git | Guidance |
| **2. Root `CLAUDE.md`** | Rules for everyone: "Edit only the current member's files. If the member is unknown, ask first" | Guidance |
| **3. `.claude/rules/` files**, one for each member (D55 S4) | Owner, purpose, contracts and special rules. The top of each file lists the member's server, client and shared folders. Claude Code loads it when it works there | Guidance |
| **4. `.claude/settings.local.json`** on each laptop | Claude Code must **ask** before editing other members' folders | Strong for normal edits, but a terminal command can bypass it |
| **5. GitHub** | `CODEOWNERS`, required review and automatic checks | The real protection |

Example for Member 2, layer 4:

```json
{
  "permissions": {
    "ask": [
      "Edit(/server/src/modules/procurement/**)",
      "Edit(/server/src/modules/site/**)",
      "Edit(/server/src/modules/finance/**)",
      "Edit(/client/src/modules/procurement/**)",
      "Edit(/client/src/modules/site/**)",
      "Edit(/client/src/modules/finance/**)"
    ],
    "deny": ["Read(.env)", "Edit(/docs/reference/**)"]
  }
}
```

Example for layer 3, `.claude/rules/m2-inventory.md`, written in step F1:

```markdown
---
paths:
  - "server/src/modules/inventory/**"
  - "client/src/modules/inventory/**"
  - "shared/src/inventory/**"
---
Owner: Member 2. Read docs/design/05_API_CONTRACT.md, section 5, before changing a record service.
Only StockRecords and TransitRecords change stock. Stock never goes below zero.
Update docs/guides/M2_INVENTORY_GUIDE.md in the same pull request.
```

Start Claude Code from the repository root, because these paths are counted from there.

Text for the root `CLAUDE.md`, added when Phase 1 starts:

> 1. Find the current member in `CLAUDE.local.md`. If it is missing, ask before changing anything.
> 2. Edit only files that member owns (`docs/design/10_REPOSITORY_STRUCTURE.md`, section 5).
> 3. If another member's file must change, stop. Explain the change and who must approve it (D69: the user).
> 4. Never work around a contract by reading another module's collection.
> 5. Never use a fake service in `server/src`.
> 6. Work in small steps, and explain each one so the member can defend it.

The repository is **public** (the user's choice, 2026-12-25). GitHub offers protected branches and required code owner review for public repositories on the free plan. `main` is protected since 2026-12-25: pull request and both checks required, with 0 approvals. Required code owner review stays off while one person develops (D69).

## 11. Development order

The foundation steps, the sequence of each member and the checkpoints are in `13_DEVELOPMENT_PLAN.md`.

## 12. Explaining it in the viva

**The one-minute explanation:**

> "ConstructFlow is one server with four separate modules. Each of us owns one module, from the database to the screen. A request passes login, permission and input checks, then reaches an action service. The action service opens one transaction and asks each module's record service to change its own data. If anything fails, everything is cancelled."

**A simple comparison:** a hospital. The receptionist (controller) does not treat patients. The doctor (action service) decides. Each department (record service) controls its own room. No doctor takes medicine from the pharmacy without the pharmacist.

| Likely question | Short answer |
|---|---|
| Why so many layers? | Each has one job, so rules are in one place and can be tested alone |
| What is your individual work? | My module's folders on both sides, my shared part, my tests and my commits |
| Why can you not read another module's collection? | Its owner's rules would be skipped |
| What is a fake? | A small stand-in used only in development and tests. The real service passes the same tests |
| Where is OOP? | Encapsulation in record services, dependency injection in `container.js`, inheritance in errors, polymorphism in exporters |
| What if two users act together? | The version check and transaction let only one succeed |

Each member should be able to open one action in their own module and follow it from the screen to the database.
