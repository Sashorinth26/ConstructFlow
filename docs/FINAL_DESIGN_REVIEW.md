# Final technical design review

**Date:** 2026-12-25. **Status: R0 to R8 and D59 are approved by the user, 2026-12-25.** D60 to D65 are approved too, see section 9. Whether coding is allowed is written only in `PROJECT_STATUS.md`.
Version 2, after D58 was approved and applied. All 26 CRUD groups and decisions D01 to D57 are unchanged.
This file collects the design for your approval. After approval, the files in `design/` stay the source of truth.

| Section | Approve as | State |
|---|---|---|
| Findings and D58 | R0 | **Approved** by the user, 2026-12-25. Applied |
| Corrections after a site is closed (D59) | R0b | **Approved** by the user, 2026-12-25. Applied |
| 1. Folder trees | R1 | **Approved** by the user, 2026-12-25 |
| 2. Files of each member | R2 | **Approved** by the user, 2026-12-25 |
| 3. UI design plan | R3 | **Approved** by the user, 2026-12-25 |
| 4. Integration plan | R4 | **Approved** by the user, 2026-12-25 |
| 5. Database relationships and API contracts | R5 | **Approved** by the user, 2026-12-25 |
| 6. Development sequence | R6 | **Approved** by the user, 2026-12-25 |
| 7. Git, tests, checkpoints | R7 | **Approved** by the user, 2026-12-25 |
| 8. Documentation workflow | R8 | **Approved** by the user, 2026-12-25 |

## 0. Findings and D58 (approved)

I compared every service method with every connection, screen, report and permission. The architecture holds. Six small problems were found, approved as **D58**, and corrected in the design.

| ID | Problem | Correction now in the design |
|---|---|---|
| F026 | M3 was not told the exact quantity at a goods receipt. The allocation of a closed request was not defined | One number, `released`, is used by M1, M2 and M3. Closing a request ends its allocation once |
| F027 | Data of other modules was needed without a contract | Read-only methods, connections I21 to I24 |
| F028 | A site could be closed with a delivery on the way | Clear closing rules |
| F029 | Reversals were missing in the connection list | Connection I20 |
| F030, F031 | Old wording, one address without an owner | Corrected. M1 owns `GET /approvals/mine` |

**A correction to my first version.** I had written that the allocation of a closed request falls when the goods arrive. That was imprecise: a closed request must not hold an allocation at all. It now ends when the request is closed. This needs one extra method that changes data, `RequisitionRecords.endClaims`. M1 owns it, and M3 calls it inside the closing transaction.

### Order quantity and request allocation

**Two different questions (D58)**

| | Outstanding on the order | Active allocation, "being bought" |
|---|---|---|
| Question | How much must the **supplier** still deliver? | How much of that is **for this site request**? |
| Belongs to | Purchase order, M1 | Site request, M3, and the requisition line, M1 |
| Calculated | ordered - accepted - closed short | sum of `claimedQuantity` |
| Ends | Goods accepted, order cancelled or closed short | The same, **or the site request is closed** |

| Event | Outstanding | Allocation | Reserved | Free stock |
|---|---|---|---|---|
| Order of 120 issued | 120 | 120 | 0 | 0 |
| **Site request closed** | 120 | **0** | 0 | 0 |
| 70 accepted | 50 | 0 | 0 | 70 |
| Order closed short | 0 | 0 | 0 | 70 |

The allocation ended **once**, when the request was closed. The receipt finds nothing left to release. While the request is open, both numbers move together: after 70 accepted, both are 50 and 70 are reserved.

**Checked with a planning model:** 6,000 random histories, also with receipts, reversals and losses after closing. No wrong number. With the old wording, 2,296 histories left a closed request holding quantity. It is a model, not the application.

### Closing a site

| Closing is refused while | Example |
|---|---|
| The site holds material | 10 bags are still at the site |
| A request is unfinished | Status is not DELIVERED, CLOSED or CANCELLED |
| A delivery is not received or decided | 100 bags on the truck, or 5 missing bags without a decision |
| A return is on the way | The warehouse has not received it |

After closing, nothing of this site can be posted or reversed. The confirmation window says this. Section 0b explains how errors found later are corrected. A project is completed only when all its sites are closed.

**One question about working together.** You will coordinate the complete development. That fits this design, if these two things stay separate:

- **Coordinating:** planning, reviewing, merging, running checkpoints. This is recorded as coordination.
- **Developing:** the member writes, tests and commits their own part with their own GitHub account.

If you or Claude Code write code for a teammate's component, the commit and the "Who did what" table must say so. Never commit in another person's name. This protects all four of you in the viva.

**Still unresolved, not design problems:** names for M1 to M4 (the codes M1 to M4 are used until then), the deadline, free hours, marking and report format, supervisor approval of the scope, and whether GitHub can enforce reviews on your plan. The AI rules are confirmed by you. Please add the required form of declaration to `HANDOVER_PACKAGE.md`, so the guides use the right wording.

R0 is approved.

---

## 0b. Corrections after a site is closed (D59, approved)

**Problem:** under D58 alone, a genuine error found after closing could not be corrected.

**Rule:** one extra site status, UNDER_CORRECTION, and one extra action, "open for correction".

```mermaid
stateDiagram-v2
  [*] --> ACTIVE
  ACTIVE --> CLOSED : close, all checks pass
  CLOSED --> UNDER_CORRECTION : open for correction, with reason
  UNDER_CORRECTION --> CLOSED : close again, all checks pass
```

| Question | Answer |
|---|---|
| Who? | The project manager opens and closes, with the existing permission `site.project.manage` |
| What is possible? | Reverse a wrong site receipt, use, waste or return, and enter the correct record. If the warehouse already received a wrong return, the warehouse manager first reverses that return receipt |
| What stays blocked? | New site requests, new dispatches, plan changes |
| Which rules still apply? | Different person, reason, dependent records, transaction, repeat key, audit |
| Project already COMPLETED? | The project manager first sets it back to ACTIVE with a reason. This uses the existing action |
| Can it be forgotten? | The site shows "Under correction" in the project list until it is closed again |

**Example:** 185 used was recorded. True: 180 used, 5 wasted.

| Step | Person | Used | Wasted | At site |
|---|---|---|---|---|
| Closed site | | 185 | 5 | 0 |
| Open for correction, reason | Project manager | 185 | 5 | 0 |
| Reverse the use of 185 | Project manager | 0 | 5 | 185 |
| Enter use 180 and waste 5 | Site engineer | 180 | 10 | 0 |
| Close again, checks pass | Project manager | 180 | 10 | 0 |

The project cost does not change here, because use and waste never add cost.

**History:** nothing is edited or deleted. The wrong record, the reversal, the new records, both closings, names, times and reasons stay visible.

**Errors that do not touch site stock** need no opening: invoices, payments, expenses and goods receipts keep their normal reversal.

**Cost of D59:** no new CRUD group, screen, collection or permission. One address, one status, three tests. My estimate: about 2 hours for M3.

**Condition of the user:** all existing authorization, audit, reversal, validation and transaction rules stay. Tests T-G13 to T-G15.

---

## 1. Folder trees

One repository with three packages. Simple comparison: `client` is the shop front, `server` is the office, `shared` is the rule book both use.

```text
constructflow/
  CLAUDE.md  README.md  package.json
  docker-compose.yml           local MongoDB as replica set, needed for transactions
  .env.example                 names of settings, never values
  .github/                     owners, pull request form, automatic checks
  .claude/rules/               one rule file for each member
  scripts/docs-check.js        checks the guides against the code
  scripts/create-admin.js      creates the first administrator once (D60)
  docs/                        design, decisions, guides, logs
  shared/                      rules for both sides
  server/                      Express API
  client/                      React website
  e2e/                         a few full tests in a real browser
```

### Backend

```text
server/
  src/
    server.js                  starts, refuses a database without transactions
    app.js                     middleware and routes
    container.js               creates all services and connects them
    config/env.js              stops if a setting is missing
    common/
      auth/  audit/  security/  attachments/      M1
      numbering/  exports/                        M2
      errors/  http/                              M3
      transactions/                               M4
    modules/
      procurement/             M1
      inventory/               M2
      site/                    M3
      finance/                 M4
        index.js               the only door for other modules
        routes/  controllers/  actions/  records/
        domain/  models/  repositories/  reports/  tests/
  seeds/                       demo data
  dev/                         fakes for development, deleted at IC2
  tests/
    setup/  fakes/  contracts/  flows/  concurrency/  reconciliation/
```

| Folder | Job | Example |
|---|---|---|
| `routes/` | Connects an address to its checks | `POST /goods-receipts/:id/post` needs `inventory.receipt.post` |
| `controllers/` | Takes the request, sends the answer | Reads the ID, calls the action |
| `actions/` | One business action in one transaction | Post a goods receipt |
| `records/` | Protects the data of its module | "Stock never below zero" |
| `domain/` | Only calculates | Average cost, supplier score |
| `models/` | Shape and limits of one record | A quantity is a whole number of thousandths |
| `repositories/` | Difficult, reused queries. Only seven exist | Stock movements with filters |
| `reports/` | Reads for dashboards and lists | Low stock |
| `common/` | Used by all modules | Login, errors, transactions |

### Frontend

```text
client/src/
  main.jsx
  app/                         M3  router, layout (AppShell, Sidebar, Topbar), menu
  auth/  admin/                M1  login, password, users, audit log
  home/                        M3  overview, my approvals, profile
  shared/
    ui/  api/  format/         M3  components, server calls, dates
    forms/                     M1  LineItemsEditor
  modules/
    procurement/  inventory/  site/  finance/      M1  M2  M3  M4
      routes.jsx  menu.js  pages/  components/  api/  tests/
```

### Shared rules

```text
shared/src/
  quantity.js  M2      money.js  M4      errorCodes.js  M3      roles.js  M1
  procurement/  inventory/  site/  finance/
    schemas.js                 which input is allowed (Zod)
    statuses.js                status names
    permissions.js             permission names
```

**Why shared validation?** The website shows a wrong quantity at once. The server checks the same rule again, because a person can skip the website.

**Figure R1. The way of one click**

```mermaid
flowchart LR
  P["Page<br/>client"] --> A["api file"]
  A --> R["Route:<br/>login, permission,<br/>validation"]
  R --> C["Controller"]
  C --> S["Action service:<br/>scope, status,<br/>transaction"]
  S --> K["Record services:<br/>own and other modules"]
  K --> D[("MongoDB")]
```

**R1 approved:** the folder trees.

---

## 2. Files of each member

Rule: **one owner for each file.** Everybody may read everything. Only the owner changes it, or approves a change.

| | M1 | M2 | M3 | M4 | Total |
|---|---|---|---|---|---|
| CRUD groups | 6 | 7 | 7 | 6 | 26 |
| Models | 6 | 11 | 9 | 8 | 34 |
| Action services | 6 | 8 | 7 | 6 | 27 |
| Record services | 4 | 4 | 5 | 4 | 17 |
| Page files | 15 | 17 | 17 | 13 | 62 |

The names of test, `api/` and `Panel` files follow one fixed pattern and are new in this review. Small extra components may be added inside a member's own folder without a new approval.

Validation has two places: `shared/src/<module>/schemas.js` checks the form of the input. The action service checks if it is allowed now.

### M1 Procurement

```text
server/src/modules/procurement/
  index.js                                   the only file other modules may import
  routes/
    supplier.routes.js
    requisition.routes.js
    rfq.routes.js
    quotation.routes.js
    purchaseOrder.routes.js
    supplierEvaluation.routes.js
  controllers/
    supplier.controller.js
    requisition.controller.js
    rfq.controller.js
    quotation.controller.js
    purchaseOrder.controller.js
    supplierEvaluation.controller.js
  actions/                                   business actions, open the transaction
    SupplierActions.js
    RequisitionActions.js
    RfqActions.js
    QuotationActions.js
    PurchaseOrderActions.js
    SupplierEvaluationActions.js
  records/                                   services other modules may call
    SupplierRecords.js
    RequisitionRecords.js
    OrderRecords.js
    ProcurementApprovals.js
  domain/                                    pure calculations
    supplierScoring.js
    supplierPerformance.js
  models/
    supplier.model.js
    requisition.model.js
    rfq.model.js
    quotation.model.js
    purchaseOrder.model.js
    supplierEvaluation.model.js
  repositories/
    PurchaseOrderRepository.js
  reports/
    ProcurementReports.js                    read only: dashboard and reports
  tests/unit/
    supplierScoring.test.js
    supplierPerformance.test.js
  tests/api/
    supplier.api.test.js
    requisition.api.test.js
    rfq.api.test.js
    quotation.api.test.js
    purchaseOrder.api.test.js
    supplierEvaluation.api.test.js
server/tests/
  fakes/procurement/
    FakeSupplierRecords.js
    FakeRequisitionRecords.js
    FakeOrderRecords.js
    FakeProcurementApprovals.js
  contracts/
    SupplierRecords.contract.test.js
    RequisitionRecords.contract.test.js
    OrderRecords.contract.test.js
    ProcurementApprovals.contract.test.js
server/seeds/procurement.seed.js             fictional demo data
shared/src/procurement/
  schemas.js                                 Zod validation, used by server and website
  statuses.js
  permissions.js
client/src/modules/procurement/
  routes.jsx
  menu.js
  pages/
    SupplierListPage.jsx
    SupplierDetailPage.jsx
    RequisitionListPage.jsx
    RequisitionFormPage.jsx
    RequisitionDetailPage.jsx
    RfqListPage.jsx
    RfqFormPage.jsx
    RfqDetailPage.jsx
    QuotationFormPage.jsx
    QuotationDetailPage.jsx
    PurchaseOrderListPage.jsx
    PurchaseOrderFormPage.jsx
    PurchaseOrderDetailPage.jsx
    SupplierEvaluationListPage.jsx
    ProcurementDashboardPage.jsx
  components/
    SupplierPanel.jsx                        side panel
    SupplierEvaluationPanel.jsx              side panel
    QuotationComparison.jsx                  comparison and scores, part of RfqDetailPage
  api/
    supplierApi.js
    requisitionApi.js
    rfqApi.js
    quotationApi.js
    purchaseOrderApi.js
    supplierEvaluationApi.js
  tests/                                     one test file for each form and special component
docs/guides/M1_PROCUREMENT_GUIDE.md
```

**Shared files of M1:**

```text
server/src/common/auth/                                 login, sessions, users, permissions, scope
  auth.routes.js  auth.controller.js  AuthActions.js
  user.routes.js  user.controller.js  UserActions.js
  user.model.js  session.model.js
  requirePermission.js  ScopeService.js
  ApprovalList.js  approvals.routes.js                  GET /approvals/mine (D58)
  statusChange.js                                       shared helper of D55 S7
server/src/common/audit/                                AuditService.js, auditLog.model.js, audit.routes.js
server/src/common/security/                             securityHeaders.js, csrf.js, loginLimit.js
server/src/common/attachments/                          Stage C
server/src/config/env.js
shared/src/roles.js
client/src/auth/                                        LoginPage, ChangePasswordPage, useCurrentUser, PermissionGuard
client/src/admin/                                       UsersPage, AuditLogPage
client/src/shared/forms/LineItemsEditor.jsx
.github/  scripts/docs-check.js
```

### M2 Inventory

```text
server/src/modules/inventory/
  index.js                                 the only file other modules may import
  routes/
    material.routes.js
    warehouse.routes.js
    goodsReceipt.routes.js
    materialIssue.routes.js
    warehouseTransfer.routes.js
    stockAdjustment.routes.js
    returnReceipt.routes.js
    transitDiscrepancy.routes.js
  controllers/
    material.controller.js
    warehouse.controller.js
    goodsReceipt.controller.js
    materialIssue.controller.js
    warehouseTransfer.controller.js
    stockAdjustment.controller.js
    returnReceipt.controller.js
    transitDiscrepancy.controller.js
  actions/                                 business actions, open the transaction
    MaterialActions.js
    WarehouseActions.js
    GoodsReceiptActions.js
    MaterialIssueActions.js
    WarehouseTransferActions.js
    StockAdjustmentActions.js
    ReturnReceiptActions.js
    TransitDiscrepancyActions.js
  records/                                 services other modules may call
    MaterialRecords.js
    StockRecords.js
    TransitRecords.js
    InventoryApprovals.js
  domain/                                  pure calculations
    replenishment.js
    stockRules.js
  models/
    material.model.js
    warehouse.model.js
    goodsReceipt.model.js
    materialIssue.model.js
    warehouseTransfer.model.js
    stockAdjustment.model.js
    returnReceipt.model.js
    stockBalance.model.js
    reservation.model.js
    stockMovement.model.js
    transitDiscrepancy.model.js
  repositories/
    StockBalanceRepository.js
    StockMovementRepository.js
  reports/
    InventoryReports.js                    read only: dashboard and reports
  tests/unit/
    replenishment.test.js
    stockRules.test.js
  tests/api/
    material.api.test.js
    warehouse.api.test.js
    goodsReceipt.api.test.js
    materialIssue.api.test.js
    warehouseTransfer.api.test.js
    stockAdjustment.api.test.js
    returnReceipt.api.test.js
    transitDiscrepancy.api.test.js
server/tests/
  fakes/inventory/
    FakeMaterialRecords.js
    FakeStockRecords.js
    FakeTransitRecords.js
    FakeInventoryApprovals.js
  contracts/
    MaterialRecords.contract.test.js
    StockRecords.contract.test.js
    TransitRecords.contract.test.js
    InventoryApprovals.contract.test.js
server/seeds/inventory.seed.js             fictional demo data
shared/src/inventory/
  schemas.js                               Zod validation, used by server and website
  statuses.js
  permissions.js
client/src/modules/inventory/
  routes.jsx
  menu.js
  pages/
    MaterialListPage.jsx
    WarehouseListPage.jsx
    GoodsReceiptListPage.jsx
    GoodsReceiptFormPage.jsx
    GoodsReceiptDetailPage.jsx
    MaterialIssueListPage.jsx
    MaterialIssueFormPage.jsx
    MaterialIssueDetailPage.jsx
    WarehouseTransferListPage.jsx
    WarehouseTransferDetailPage.jsx
    StockAdjustmentListPage.jsx
    ReturnReceiptListPage.jsx
    StockBalancesPage.jsx
    StockMovementsPage.jsx
    ReplenishmentPage.jsx
    TransitDiscrepanciesPage.jsx
    InventoryDashboardPage.jsx
  components/
    MaterialPanel.jsx                      side panel
    WarehousePanel.jsx                     side panel
    WarehouseTransferPanel.jsx             side panel
    StockAdjustmentPanel.jsx               side panel
    ReturnReceiptPanel.jsx                 side panel
  api/
    materialApi.js
    warehouseApi.js
    goodsReceiptApi.js
    materialIssueApi.js
    warehouseTransferApi.js
    stockAdjustmentApi.js
    returnReceiptApi.js
    transitDiscrepancyApi.js
  tests/                                   one test file for each form and special component
docs/guides/M2_INVENTORY_GUIDE.md
```

**Shared files of M2:**

```text
server/src/common/numbering/        NumberService.js, counter.model.js
server/src/common/exports/          PdfExporter.js, CsvExporter.js
shared/src/quantity.js
server/seeds/                       leads. Each member writes their own file
docker-compose.yml  .env.example
```

### M3 Site

```text
server/src/modules/site/
  index.js                                the only file other modules may import
  routes/
    project.routes.js
    materialPlan.routes.js
    siteRequest.routes.js
    siteReceipt.routes.js
    consumption.routes.js
    waste.routes.js
    siteReturn.routes.js
  controllers/
    project.controller.js
    materialPlan.controller.js
    siteRequest.controller.js
    siteReceipt.controller.js
    consumption.controller.js
    waste.controller.js
    siteReturn.controller.js
  actions/                                business actions, open the transaction
    ProjectActions.js
    MaterialPlanActions.js
    SiteRequestActions.js
    SiteReceiptActions.js
    ConsumptionActions.js
    WasteActions.js
    SiteReturnActions.js
  records/                                services other modules may call
    ProjectRecords.js
    RequestRecords.js
    SiteStockRecords.js
    SiteReturnRecords.js
    SiteApprovals.js
  domain/                                 pure calculations
    variance.js
    wasteRate.js
  models/
    project.model.js
    materialPlan.model.js
    siteRequest.model.js
    siteReceipt.model.js
    consumption.model.js
    waste.model.js
    siteReturn.model.js
    site.model.js
    siteBalance.model.js
  repositories/
    SiteRequestRepository.js
    SiteUsageRepository.js
  reports/
    SiteReports.js                        read only: dashboard and reports
  tests/unit/
    variance.test.js
    wasteRate.test.js
  tests/api/
    project.api.test.js
    materialPlan.api.test.js
    siteRequest.api.test.js
    siteReceipt.api.test.js
    consumption.api.test.js
    waste.api.test.js
    siteReturn.api.test.js
server/tests/
  fakes/site/
    FakeProjectRecords.js
    FakeRequestRecords.js
    FakeSiteStockRecords.js
    FakeSiteReturnRecords.js
    FakeSiteApprovals.js
  contracts/
    ProjectRecords.contract.test.js
    RequestRecords.contract.test.js
    SiteStockRecords.contract.test.js
    SiteReturnRecords.contract.test.js
    SiteApprovals.contract.test.js
server/seeds/site.seed.js                 fictional demo data
shared/src/site/
  schemas.js                              Zod validation, used by server and website
  statuses.js
  permissions.js
client/src/modules/site/
  routes.jsx
  menu.js
  pages/
    ProjectListPage.jsx
    ProjectDetailPage.jsx
    MaterialPlanListPage.jsx
    MaterialPlanFormPage.jsx
    MaterialPlanDetailPage.jsx
    SiteRequestListPage.jsx
    SiteRequestFormPage.jsx
    SiteRequestDetailPage.jsx
    SiteReceiptListPage.jsx
    SiteReceiptFormPage.jsx
    SiteReceiptDetailPage.jsx
    ConsumptionListPage.jsx
    WasteListPage.jsx
    SiteReturnListPage.jsx
    SiteBalancesPage.jsx
    VariancePage.jsx
    SiteDashboardPage.jsx
  components/
    ProjectPanel.jsx                      side panel
    ConsumptionPanel.jsx                  side panel
    WastePanel.jsx                        side panel
    SiteReturnPanel.jsx                   side panel
  api/
    projectApi.js
    materialPlanApi.js
    siteRequestApi.js
    siteReceiptApi.js
    consumptionApi.js
    wasteApi.js
    siteReturnApi.js
  tests/                                  one test file for each form and special component
docs/guides/M3_SITE_PLANNING_GUIDE.md
```

**Shared files of M3:**

```text
server/src/common/errors/               AppError.js and its types, errorHandler.js
server/src/common/http/                 requestId.js, validate.js, crudRoutes.js, paging.js
server/src/app.js
shared/src/errorCodes.js
client/src/app/                         App, router, providers, layout, menu
client/src/home/                        OverviewPage, MyApprovalsPage, ProfilePage
client/src/shared/ui/  api/  format/    26 shared components, apiClient, dates
client/tailwind.config.js               theme
```

### M4 Finance

```text
server/src/modules/finance/
  index.js                               the only file other modules may import
  routes/
    budget.routes.js
    invoice.routes.js
    invoiceDispute.routes.js
    payment.routes.js
    materialExpense.routes.js
    budgetRevision.routes.js
  controllers/
    budget.controller.js
    invoice.controller.js
    invoiceDispute.controller.js
    payment.controller.js
    materialExpense.controller.js
    budgetRevision.controller.js
  actions/                               business actions, open the transaction
    BudgetActions.js
    InvoiceActions.js
    InvoiceDisputeActions.js
    PaymentActions.js
    MaterialExpenseActions.js
    BudgetRevisionActions.js
  records/                               services other modules may call
    CostingService.js
    BudgetRecords.js
    ExpenseRecords.js
    FinanceApprovals.js
  domain/                                pure calculations
    threeWayMatch.js
    averageCost.js
    commitments.js
    aging.js
  models/
    budget.model.js
    invoice.model.js
    invoiceDispute.model.js
    payment.model.js
    materialExpense.model.js
    budgetRevision.model.js
    materialCostBalance.model.js
    costEntry.model.js
  repositories/
    CostEntryRepository.js
    InvoiceRepository.js
  reports/
    FinanceReports.js                    read only: dashboard and reports
  tests/unit/
    threeWayMatch.test.js
    averageCost.test.js
    commitments.test.js
    aging.test.js
  tests/api/
    budget.api.test.js
    invoice.api.test.js
    invoiceDispute.api.test.js
    payment.api.test.js
    materialExpense.api.test.js
    budgetRevision.api.test.js
server/tests/
  fakes/finance/
    FakeCostingService.js
    FakeBudgetRecords.js
    FakeExpenseRecords.js
    FakeFinanceApprovals.js
  contracts/
    CostingService.contract.test.js
    BudgetRecords.contract.test.js
    ExpenseRecords.contract.test.js
    FinanceApprovals.contract.test.js
server/seeds/finance.seed.js             fictional demo data
shared/src/finance/
  schemas.js                             Zod validation, used by server and website
  statuses.js
  permissions.js
client/src/modules/finance/
  routes.jsx
  menu.js
  pages/
    BudgetListPage.jsx
    BudgetDetailPage.jsx
    InvoiceListPage.jsx
    InvoiceFormPage.jsx
    InvoiceDetailPage.jsx
    InvoiceDisputeListPage.jsx
    PaymentListPage.jsx
    MaterialExpenseListPage.jsx
    ProjectCostPage.jsx
    PayablesAgingPage.jsx
    StockValuePage.jsx
    ReconciliationPage.jsx
    FinanceDashboardPage.jsx
  components/
    BudgetPanel.jsx                      side panel
    InvoiceDisputePanel.jsx              side panel
    PaymentPanel.jsx                     side panel
    MaterialExpensePanel.jsx             side panel
    BudgetRevisionPanel.jsx              side panel
    InvoiceMatching.jsx                  line matching, part of InvoiceDetailPage
    BudgetPosition.jsx                   part of BudgetDetailPage
  api/
    budgetApi.js
    invoiceApi.js
    invoiceDisputeApi.js
    paymentApi.js
    materialExpenseApi.js
    budgetRevisionApi.js
  tests/                                 one test file for each form and special component
docs/guides/M4_FINANCE_GUIDE.md
```

**Shared files of M4:**

```text
server/src/common/transactions/       TransactionRunner.js, idempotency.js, idempotencyKey.model.js
server/src/server.js  container.js
server/dev/container.dev.js           deleted at IC2
shared/src/money.js
server/tests/setup/                   test database and helpers
```

### Together

`CLAUDE.md`, `package.json` files, `docs/design/`, `MASTER_SYSTEM_GUIDE.md`, `server/tests/flows`, `concurrency`, `reconciliation` and `e2e/`. Every change needs one more member's approval.

**R2 approved:** ownership and file names.

---

## 3. UI design plan

Pictures: `design/ui_designs.html` (new 1 to 15) and `reference/ui/` (ref 01 to 09). Rules: `design/06_SCREENS.md`.

### Theme

| Token | Colour | Used for |
|---|---|---|
| sidebar | `#182B3A`, selected `#243E4C` | Menu, with an amber mark at the selected item |
| page, surface, border | `#F3F5F5`, `#FFFFFF`, `#DEE5E7` | Background, cards, lines |
| text, muted | `#182C38`, `#576772` | Text |
| primary | `#E8A32D` with dark text | One main button on each page |
| positive, info, warning, danger | text `#0E6A61`, `#2C618A`, `#7C5210`, `#A03A37` | Status, on a light background of the same family |

Font Inter, text 14 to 16 px, page title 26 to 34 px, spaces 16 to 20 px, corners 8 to 12 px. The names go into `tailwind.config.js`. **Components never contain colour codes.**

### Page frame

```text
+-----------+-------------------------------------------------------+
| Logo      | Path of the page    Project v  Site v       User v    |
|           +-------------------------------------------------------+
| Overview  | Page title                         [Main button]      |
| Approvals | One sentence that explains the page                   |
|           +-------------------------------------------------------+
| Own       | Filters                                               |
| modules,  | Table, form or details                                |
| only what | Lines, change preview, linked records                 |
| the user  | History                                               |
| may read  |                                                       |
+-----------+-------------------------------------------------------+
```

On a phone, the menu closes behind a button, columns stack and material lines become cards.

### Navigation

| Module | Menu items |
|---|---|
| Procurement | Procurement dashboard, Suppliers, Requisitions, RFQs, Purchase orders, Supplier evaluations |
| Inventory | Inventory dashboard, Materials, Warehouses, Stock balances, opening stock, levels, Stock movements, Goods receipts, Material issues, Transit discrepancies, Warehouse transfers, Stock adjustments, Return receipts, Replenishment |
| Site | Site dashboard, Projects, Material plans, Site requests, Site receipts, Site stock, Consumption, Waste, Site returns, Variance report |
| Finance | Finance dashboard, Budgets, Invoices, Invoice disputes, Payments, Payables aging, Material expenses, Stock value, Reconciliation |
| Shared | Overview, Waiting for my approval, Users, Audit log, Profile |

A storekeeper sees no finance items. If they type the address of a finance page, the page shows "not allowed" and the server answers 403.

### Four page types

| Type | Used for | Parts |
|---|---|---|
| List | Every group | Filters, table, status, pages, export |
| Side panel | Short records such as suppliers and payments | Same fields, checks and history as a page |
| Form | Documents with 1 to 20 materials | LineItemsEditor, totals, "what will change" |
| Details | Documents with a status | Status, actions, lines, linked records, history |

Every page has loading, empty, error and "not allowed" states. A rejected document shows "Returned" with name, time and reason.

### Dashboards

| Dashboard | Figures | Every figure comes from |
|---|---|---|
| Overview (M3) | Only the modules the user may read | The four addresses below |
| Procurement (M1) | Open requisitions, orders waiting, order value by month, supplier performance | `GET /reports/procurement/dashboard` |
| Inventory (M2) | Low stock, open deliveries, missing deliveries, movements | `GET /reports/inventory/dashboard` |
| Site (M3) | Plan against use, waste rate, open requests, deliveries to confirm | `GET /reports/site/dashboard` |
| Finance (M4) | Budget use, project cost, approved invoices, unpaid, overdue, as separate figures | `GET /reports/finance/dashboard` |

No fixed numbers. Different units are never added. Each figure opens its filtered list.

### Screens of M1

| Screen | Address | Shows | Actions | Design |
|---|---|---|---|---|
| Procurement dashboard | `/procurement` | Open requisitions, orders waiting, order value by month, supplier performance | Open a filtered list | ref 02 |
| Suppliers (M1.1) | `/suppliers` | Code, name, categories, rating or "New", active | Add, edit, deactivate, export | new 13 |
| Supplier details and performance (M1.1) | `/suppliers/:id` | Contact details, on-time rate, rejected quantity by unit, evaluations, orders | Edit, deactivate | new 5 |
| Requisitions (M1.2) | `/requisitions` | Number, source, project or refill, date, status | Create, export | new 13 |
| Requisition form (M1.2) | `/requisitions/new` | Source, delivery warehouse, date, lines with open shortage | Add line, save, submit | new 2 |
| Requisition details (M1.2) | `/requisitions/:id` | Lines with requested and ordered, linked RFQs, history | Edit, submit, approve, reject, cancel | new 3, new 15 |
| RFQs (M1.3) | `/rfqs` | Number, requisition, suppliers, due date, quotations received, status | Create, export | new 13 |
| RFQ form (M1.3) | `/rfqs/new` | Requisition, invited suppliers, due date, lines | Save, send | new 2 |
| RFQ details and quotation comparison (M1.3, M1.4) | `/rfqs/:id` | Total comparison, price for each material, score parts, weights | Change weights, close, select supplier | new 4, ref 03 |
| Quotation form (M1.4) | `/quotations/new` | Supplier, valid until, days, delivery charge, price and discount for each line, total | Save, record | new 2 |
| Quotation details (M1.4) | `/quotations/:id` | Prices, total, score, selection reason | Edit draft, record, withdraw | new 5 |
| Purchase orders (M1.5) | `/purchase-orders` | Number, supplier, project, total, promised date, status, late marker | Create, export | new 13 |
| Purchase order form (M1.5) | `/purchase-orders/new` | Selected quotation, fixed lines and prices, promised date, budget result | Save, submit | new 3 |
| Purchase order details (M1.5) | `/purchase-orders/:id` | Lines with ordered, accepted, outstanding, for the site request, and billed, linked receipts and invoices, history | Edit, submit, approve, reject, issue, cancel, close short, PDF | new 5 |
| Supplier evaluations (M1.6) | `/supplier-evaluations` | Order, supplier, three marks, average, status | Add, edit, finalize | new 13 |

### Screens of M2

| Screen | Address | Shows | Actions | Design |
|---|---|---|---|---|
| Inventory dashboard | `/inventory` | Low stock, open deliveries, missing deliveries, movements | Open a filtered list | ref 04 |
| Materials (M2.1) | `/materials` | Code, name, category, unit, decimals, active | Add, edit, deactivate, export | new 13 |
| Warehouses (M2.2) | `/warehouses` | Code, name, address, active | Add, edit, deactivate (administrator) | new 13 |
| Stock balances, opening stock, levels (M2.2) | `/stock` | Warehouse, material, on hand, reserved, available, levels, reservations of the selected row | Opening stock, set levels, export | new 13 |
| Stock movements (M2.2) | `/stock/movements` | Date, type, material, in or out, quantity after, source document | Filter, open source, export | new 13 |
| Goods receipts (M2.3) | `/goods-receipts` | Number, order, supplier, date, status | Create, export | new 13 |
| Goods receipt form (M2.3) | `/goods-receipts/new` | Order, delivery note, lines with delivered, accepted, rejected, effect on stock | Save draft | new 6, ref 08 |
| Goods receipt details (M2.3) | `/goods-receipts/:id` | Lines, stock effect, history, linked reversal | Edit draft, post, reverse | new 6 |
| Material issues (M2.4) | `/material-issues` | Number, request, site, date, status | Create, export | new 13 |
| Material issue form (M2.4) | `/material-issues/new` | Approved request, vehicle, lines with approved, reserved, in stock and quantity to send | Save draft | new 6 |
| Material issue details (M2.4) | `/material-issues/:id` | Lines sent, received and missing, site receipt, replacement link | Edit draft, dispatch, reverse | new 5 |
| Transit discrepancies (M2.4) | `/transit-discrepancies` | Source, material, missing quantity, days open, status, decision panel | Confirm found, authorize loss, return to stock, reverse | new 8 |
| Warehouse transfers (M2.5) | `/warehouse-transfers` | From, to, material, quantity, status | Create, edit draft, export | new 13 |
| Transfer details (M2.5) | `/warehouse-transfers/:id` | Both warehouses before and after, sent, received, missing | Dispatch, receive, reverse | new 7 |
| Stock adjustments (M2.6) | `/stock-adjustments` | System quantity, counted, difference, reason, status | Count, post, export | new 13 |
| Return receipts (M2.7) | `/return-receipts` | Site return, usable, unusable, missing, status | Receive, post, reverse | new 13 |
| Replenishment | `/replenishment` | Available, incoming, projected, levels, suggested quantity, site shortages beside it | Create requisition | new 12 |

### Screens of M3

| Screen | Address | Shows | Actions | Design |
|---|---|---|---|---|
| Site dashboard | `/site` | Plan against use, waste rate, open requests, deliveries to confirm | Open a filtered list | ref 05 |
| Projects (M3.1) | `/projects` | Code, name, client, sites, status | Add (administrator), edit, export | new 13 |
| Project details, sites and phases (M3.1) | `/projects/:id` | Sites with status, phases, progress, open requests | Edit, add site, close site, open for correction, change status | new 1 |
| Material plans (M3.2) | `/material-plans` | Number, project, site, status, revision waiting | Create, export | new 13 |
| Material plan form (M3.2) | `/material-plans/new` | Site, lines with phase, material, quantity and waste limit | Add line, save, submit | new 2 |
| Material plan details and revision (M3.2) | `/material-plans/:id` | Planned, requested and free quantity, earlier versions | Edit, submit, approve, reject, cancel draft, request and decide revision | new 3, new 15 |
| Site requests (M3.3) | `/site-requests` | Number, site, needed by, priority, status | Create, export | new 13 |
| Site request form (M3.3) | `/site-requests/new` | Site, plan, warehouse, date, lines with free plan quantity | Add line, save, submit | new 2 |
| Site request details (M3.3) | `/site-requests/:id` | Lines from requested to received, being bought, budget result for the approver, linked documents | Edit, submit, approve, reject, cancel, close | new 3, new 15 |
| Site receipts (M3.4) | `/site-receipts` | Deliveries waiting for confirmation first, then confirmed ones | Confirm, export | new 13 |
| Confirm delivery (M3.4) | `/site-receipts/new` | Issue lines with sent, accepted, missing and reason | Confirm delivery | new 7, new 14 |
| Site receipt details (M3.4) | `/site-receipts/:id` | Accepted and missing, linked missing delivery | Reverse | new 5 |
| Site stock | `/site-stock` | Site, material, on site, received, used, wasted, returned | Export | new 13 |
| Consumption (M3.5) | `/consumptions` | Date, material, quantity, activity, status | Record, post, reverse, export | new 13, ref 09 |
| Waste (M3.6) | `/wastes` | Date, material, quantity, reason, limit warning, status | Record, post, reverse, export | new 13 |
| Site returns (M3.7) | `/site-returns` | Material, quantity, warehouse, status, result of the warehouse | Record, dispatch, reverse | new 13 |
| Variance report | `/reports/variance` | Plan, used, wasted, difference, percent, waste rate, one unit at a time | Filter by site and phase, export | ref 05 |

### Screens of M4

| Screen | Address | Shows | Actions | Design |
|---|---|---|---|---|
| Finance dashboard | `/finance` | Budget use, project cost, approved invoices, unpaid, overdue, as separate figures | Open a filtered list | ref 06 |
| Budgets (M4.1) | `/budgets` | Project, total, used, available, status | Create, edit draft, export | new 13 |
| Budget details, revisions and overrides (M4.1, M4.6) | `/budgets/:id` | Position, categories, revisions, override requests | Edit, submit, approve, reject, cancel draft, request revision, decide override | new 11 |
| Invoices (M4.2) | `/invoices` | Supplier number, supplier, total, unpaid, due date, status | Create, export | new 13 |
| Invoice form (M4.2) | `/invoices/new` | Order, supplier number, dates, delivery charge, lines with billable quantity | Save, submit for matching | new 6 |
| Invoice details and matching (M4.2, M4.3) | `/invoices/:id` | Matching for each line, other checks, amounts, payments, disputes | Edit, submit again, cancel, dispute, approve, void | new 9, ref 07 |
| Invoice disputes (M4.3) | `/invoice-disputes` | Invoice, reason, days open, status | Open, resolve, cancel | new 13 |
| Payments (M4.4) | `/payments` | Invoice, amount, date, method, reference, status | Record, post, reverse, export | new 13 |
| Payables aging (M4.4) | `/payables` | Unpaid by supplier and age group | Filter, export | new 12 |
| Material expenses (M4.5) | `/material-expenses` | Project, type, amount, date, source, status | Add, submit, approve, reject, cancel draft, reverse | new 13 |
| Project cost | `/project-costs/:id` | Net cost, use, waste, expenses, by site. Debt in a separate box | Export | new 10 |
| Stock value | `/stock-value` | Quantity, average price and value by location | Export | new 12 |
| Reconciliation | `/reconciliation` | Four checks and any differences | Run again | new 12 |

### Shared screens

| Screen | Address | Shows | Actions | Design |
|---|---|---|---|---|
| Login (M1) | `/login` | Email, password, one general error text | Log in | new 14 |
| Change password (M1) | `/change-password` | Old and new password, rules | Save | new 14 |
| Users (M1) | `/users` | Name, email, roles, projects, sites, warehouses, active | Add, edit, temporary password, deactivate | new 13 |
| Audit log (M1) | `/audit-log` | Time, user, action, record, result, reason | Filter only. Nothing can be changed | new 13 |
| Overview (M3) | `/` | Only the figures of modules the user may read | Open a module | ref 01 |
| Waiting for my approval (M3) | `/approvals` | All documents this user may approve, oldest first | Open the document | new 13 |
| My profile and sessions (M3) | `/profile` | Name, roles, assigned places, active logins | Change password, log out other devices | new 13 |

Total: **69 screens.**

**R3 approved:** theme, navigation, dashboards and screens.

---

## 4. Integration plan

**The rule in one sentence:** the module that starts the action opens one transaction and asks the other modules, through their record services, to change their own data.

**Figure R2. Who calls whom**

```mermaid
flowchart LR
  M1["<b>M1 Procurement</b><br/>orders, suppliers"]
  M2["<b>M2 Inventory</b><br/>warehouse stock, transit"]
  M3["<b>M3 Site</b><br/>requests, site stock"]
  M4["<b>M4 Finance</b><br/>value, cost, debt"]
  M1 -->|"shortage, being bought"| M3
  M1 -->|"budget check"| M4
  M1 -->|"material active?"| M2
  M2 -->|"accepted quantity"| M1
  M2 -->|"reserved, sent, lost"| M3
  M2 -->|"cost event"| M4
  M3 -->|"reserve, confirm delivery"| M2
  M3 -->|"budget, cost event"| M4
  M4 -->|"price, accepted, billed"| M1
  M4 -->|"undelivered requests"| M3
```

The arrows go in circles between modules, but not between services: an action calls a record service, and a record service never calls an action. So there is no endless loop.

### All connections

"Key" means that a repeated click is recognised by its `Idempotency-Key`.

| No | Business action | Web address | Key | Starts | Other modules called | Gets back | If something fails |
|---|---|---|---|---|---|---|---|
| I1 | Approve a site request | `POST /site-requests/:id/approve` | yes | M3 | `CostingService.getExpectedPrice`<br>`BudgetRecords.checkAndHold`<br>`StockRecords.reserve` | Expected price, available budget, quantity really reserved | Request stays SUBMITTED. Nothing is reserved |
| I2 | Create a requisition from a shortage | `POST /requisitions/:id/submit` | yes | M1 | `RequestRecords.getLine`<br>`RequestRecords.addRequisitioned` | Open shortage | Requisition stays a draft |
| I3 | Issue a purchase order | `POST /purchase-orders/:id/issue` | yes | M1 | `BudgetRecords.checkAndHold`<br>`RequestRecords.setExpectedPrice` | Available budget | Order stays APPROVED |
| I4 | Post a goods receipt | `POST /goods-receipts/:id/post` | yes | M2 | `OrderRecords.addAccepted`<br>`RequestRecords.removeRequisitioned`<br>`RequestRecords.addReserved`<br>`CostingService.record` | New accepted total, `released`, open request quantity, cost entry ID | Stock, order, allocation and value all stay as before |
| I5 | Reverse a goods receipt | `POST /goods-receipts/:id/reverse` | yes | M2 | `OrderRecords.removeAccepted`<br>`RequestRecords.removeReserved`<br>`RequestRecords.addRequisitioned`<br>`CostingService.reverse` | New accepted total, `restored`, reversing cost entry | Refused with `HAS_DEPENDENT_RECORDS` |
| I6 | Dispatch material to a site | `POST /material-issues/:id/dispatch` | yes | M2 | `RequestRecords.addDispatched`<br>`CostingService.record` | Open request quantity, cost entry ID | Material stays in the warehouse |
| I7 | Confirm a delivery at the site | `POST /site-receipts` | yes | M3 | `TransitRecords.confirmIssue`<br>`CostingService.record` | Discrepancies created, cost entry ID | Material stays in transit. The project is not charged |
| I8 | Decide about missing material | `POST /transit-discrepancies/:id/decide` | yes | M2 | `RequestRecords.addLost`<br>`RequestRecords.addBroughtBack`<br>`CostingService.record` | Open request quantity, cost entry ID | Discrepancy stays open |
| I9 | Record use or waste | `POST /consumptions/:id/post`<br>`POST /wastes/:id/post` | yes | M3 | `CostingService.record` | Cost entry ID | Site balance stays as before |
| I10 | Return material to the warehouse | `POST /site-returns/:id/dispatch`<br>`POST /return-receipts/:id/post` | yes | M3, then M2 | `CostingService.record`<br>`SiteReturnRecords.markReceived` | Cost entry ID, return details | The failed step changes nothing |
| I11 | Approve an invoice | `POST /invoices/:id/approve` | yes | M4 | `OrderRecords.getLine`<br>`OrderRecords.addBilled`<br>`OrderRecords.addBilledDelivery` | Price, accepted and billed totals | Invoice stays MATCHED. No debt is created |
| I12 | Void an invoice | `POST /invoices/:id/void` | yes | M4 | `OrderRecords.removeBilled`<br>`OrderRecords.removeBilledDelivery` | New billed totals | Invoice stays APPROVED |
| I13 | Show the budget position | `GET /projects/:id/budget-position` | - | M4 | `RequestRecords.getCommitted`<br>`OrderRecords.getUnbilledDelivery` | Commitments in cents | An error is shown, no partial figure |
| I14 | Show replenishment suggestions | `GET /reports/inventory/replenishment` | - | M2 | `OrderRecords.getOpenRefill`<br>`RequisitionRecords.getUnorderedRefill` | Quantities on the way | An error is shown, no partial suggestion |
| I15 | Check a material before using it | every save with these fields | - | M1, M3 and M4 | `MaterialRecords.requireActive`<br>`MaterialRecords.get` | Code, name, unit, decimals | The form shows which line is wrong |
| I16 | Transfer, count or post opening stock | `POST /warehouse-transfers/:id/dispatch`<br>`POST /warehouse-transfers/:id/receive`<br>`POST /stock-adjustments/:id/post`<br>`POST /opening-stock` | yes | M2 | `CostingService.record` | Cost entry ID | Stock stays as before |
| I17 | Reject a requisition, or cancel an approved one | `POST /requisitions/:id/reject`<br>`POST /requisitions/:id/cancel` | yes | M1 | `RequestRecords.removeRequisitioned` | Open shortage, higher again | Requisition and request stay as before |
| I18 | Close a site request | `POST /site-requests/:id/close` | yes | M3 | `RequisitionRecords.endClaims`<br>`StockRecords.release` | The allocation that ended for each line, new reservation of zero | Request stays open, stock stays reserved, allocation stays active |
| I19 | Close an order short | `POST /purchase-orders/:id/close-short` | yes | M1 | `RequestRecords.removeRequisitioned` | Open shortage, higher again | Order stays open |
| I20 | Reverse a dispatch, delivery, transfer, use, return or decision | `POST /material-issues/:id/reverse`<br>`POST /site-receipts/:id/reverse`<br>`POST /consumptions/:id/reverse`<br>`POST /wastes/:id/reverse`<br>`POST /site-returns/:id/reverse`<br>`POST /return-receipts/:id/reverse`<br>`POST /warehouse-transfers/:id/reverse`<br>`POST /transit-discrepancies/:id/reverse` | yes | M2 and M3 | `RequestRecords.removeDispatched`<br>`TransitRecords.undoConfirm`<br>`SiteReturnRecords.undoReceived`<br>`RequestRecords.removeLost`<br>`RequestRecords.removeBroughtBack`<br>`CostingService.reverse` | New open quantity, reversing cost entry ID | Everything stays as it was before the reversal |
| I21 | Check a warehouse or project before using it | every save with these fields | - | M1, M3 and M4 | `StockRecords.requireActiveWarehouse`<br>`ProjectRecords.requireActiveProject` | Code and name | The form shows which field is wrong |
| I22 | Show supplier performance | `GET /suppliers/:id/performance` | - | M1 | `StockRecords.getReceiptFacts` | Received dates, accepted and rejected quantity. No prices | An error is shown, no partial rate |
| I23 | Run the reconciliation check | `GET /reports/finance/reconciliation` | - | M4 | `OrderRecords.getCheckFigures`<br>`RequisitionRecords.getCheckFigures`<br>`StockRecords.getCheckFigures`<br>`TransitRecords.getCheckFigures`<br>`RequestRecords.getCheckFigures`<br>`SiteStockRecords.getCheckFigures` | Totals by location, material and line | An error is shown, no partial result |
| I24 | List what waits for my approval | `GET /approvals/mine` | - | M1 | `ProcurementApprovals.getWaitingApprovals`<br>`InventoryApprovals.getWaitingApprovals`<br>`SiteApprovals.getWaitingApprovals`<br>`FinanceApprovals.getWaitingApprovals` | Type, number, date and link | An error is shown, no partial list |

**What each reversal in I20 calls.** Each one runs in one transaction and needs another person and a reason.

| Reverse | Starts | Calls | Refused when |
|---|---|---|---|
| Dispatch | M2 | `RequestRecords.removeDispatched`, `CostingService.reverse` | The site already confirmed |
| Site receipt | M3 | `TransitRecords.undoConfirm`, `CostingService.reverse` | Material was used, a decision was made, or the site is closed |
| Use, waste, site return | M3 | `CostingService.reverse` | Already reversed, return already received, or the site is closed |
| Warehouse transfer | M2 | `CostingService.reverse` | The material left the receiving warehouse, or a missing quantity was decided |
| Decision about missing material | M2 | `RequestRecords.removeLost` or `removeBroughtBack`, `CostingService.reverse` | A replacement was already sent |
| Return receipt | M2 | `SiteReturnRecords.undoReceived`, `CostingService.reverse` | The material left the warehouse, or the site is closed |

**Read-only connections (I21 to I24).** The owner decides what is visible. They never change data, and M4 or M1 never read the other collection directly.

### Data exchanged

| No | Data sent | Checks before saving | Records changed |
|---|---|---|---|
| I1 | Project, materials, quantities, extra cost | Project scope, other person, inside plan, inside budget | siteRequests, budgets, stockBalances, reservations |
| I2 | Request line and quantity | Request is approved, quantity <= shortage | requisitions, siteRequests |
| I3 | Project, extra cost, new price | Order is approved, supplier is active, inside budget | purchaseOrders, requisitions, budgets, siteRequests |
| I4 | Order line and accepted quantity. To M3: exactly the `released` quantity that M1 gave back. Cost event | Warehouse scope, other person, accepted <= outstanding on the order. If `released` is 0, M3 is not changed and all goods become free stock (D58) | goodsReceipts, purchaseOrders, requisitions, siteRequests, stockBalances, stockMovements, reservations, materialCostBalances, costEntries |
| I5 | Order line, quantity, the `releasedQuantity` saved on the receipt. To M3: exactly the `restored` quantity | Not billed, other person, reason. The goods must still be there: in the reservation of the request, or in free stock if the request is closed (D58) | Same as I4 |
| I6 | Request line, quantity, cost event | Warehouse scope, other person, enough stock, no open discrepancy for the replacement | materialIssues, stockBalances, reservations, stockMovements, siteRequests, materialCostBalances, costEntries |
| I7 | Issue lines with accepted and missing, cost event | Site scope, issue is dispatched, accepted + missing = dispatched | siteReceipts, materialIssues, transitDiscrepancies, siteBalances, siteRequests, materialCostBalances, costEntries |
| I8 | Request line, quantity, cost event | Finance manager, not the sender or receiver, note | transitDiscrepancies, siteRequests, stockBalances if found, costEntries |
| I9 | Site, project, material, quantity | Site scope, enough at the site, date not in the future | consumptions or wastes, siteBalances, materialCostBalances, costEntries |
| I10 | Return, usable, unusable and missing quantity | Scope on both sides, total equals returned quantity | siteReturns, siteBalances, returnReceipts, stockBalances, stockMovements, costEntries |
| I11 | Order lines, billed quantity, delivery charge | Other person, three-way match again, no open dispute. Submitting an invoice runs the same match first and only reads `OrderRecords.getLine` | invoices, purchaseOrders, materialExpenses |
| I12 | Order lines and quantities | No active payment, other person, reason | invoices, purchaseOrders, materialExpenses |
| I13 | Project | Project scope | None. Read only |
| I14 | Warehouse and material | Warehouse scope | None. Read only |
| I15 | Material ID | Material exists. For new work it must also be active (D61) | None. Read only |
| I16 | Locations, material, quantity | Warehouse scope, enough available stock | stockBalances, stockMovements, materialCostBalances, costEntries |
| I17 | Request line and the claimed quantity | Status, reason, nothing ordered yet. To reject: other person. If the request was closed, nothing is released (D58) | requisitions, siteRequests |
| I18 | Request lines | Project scope, status, reason. Issued orders stay open and are not changed (D58) | siteRequests, requisitions, reservations, stockBalances, materialPlans |
| I19 | Request line and the quantity that never arrived | Procurement manager, status, reason, something is still outstanding. If the request was closed, nothing is released (D58) | purchaseOrders, requisitions, siteRequests |
| I20 | The original record and its quantities. Each action calls only the methods it needs, and always `CostingService.reverse` | Other person, reason, not reversed before, no later record depends on it. Refused when the site is closed (D58), unless it is open for correction (D59) | The same records as the original action |
| I21 | Warehouse or project ID | User scope first, then: exists. For new work it must also be active and not on hold (D61, D62) | None. Read only |
| I22 | IDs of the completed orders of this supplier | `procurement.supplier.read` | None. Read only |
| I23 | Nothing | `finance.reconciliation.run` | None. Read only |
| I24 | The logged-in user | Each owner checks permission, scope and "not prepared by the same person" | None. Read only |

### Example 1: posting a goods receipt

Order 120, delivered 75, accepted 70, rejected 5, price LKR 1,920. The request is open.

**Figure R3. Goods receipt with success and failure**

```mermaid
sequenceDiagram
  autonumber
  actor W as Warehouse manager
  participant G as GoodsReceiptActions (M2)
  participant O as OrderRecords (M1)
  participant Q as RequestRecords (M3)
  participant S as StockRecords (M2)
  participant C as CostingService (M4)
  participant A as AuditService (M1)
  W->>G: Post receipt, with key
  Note over G: Permission, scope, other person,<br/>transaction starts
  G->>O: addAccepted(line, 70)
  O-->>G: accepted 70, released 70
  G->>Q: removeRequisitioned(line, 70)
  G->>S: receive 70, reserve 70
  G->>Q: addReserved(line, 70)
  G->>C: record(70 x 1,920)
  C-->>G: value LKR 134,400
  G->>A: write success entry
  alt Everything worked
    G-->>W: Posted
  else One step failed
    Note over G,C: Transaction is cancelled
    G->>A: writeRefused, outside the transaction
    G-->>W: Clear message, nothing changed
  end
```

| Number | Before | Success, request open | Success, request closed before | Failure at any step |
|---|---|---|---|---|
| Accepted on the order | 0 | 70 | 70 | 0 |
| Outstanding on the order | 120 | 50 | 50 | 120 |
| Allocation, "being bought" | 120, or 0 if closed | 50 | 0 | as before |
| Warehouse stock | 0 | 70 | 70 | 0 |
| Reserved for the request | 0 | 70 | 0 | 0 |
| Free stock | 0 | 0 | 70 | 0 |
| Stock value, LKR | 0 | 134,400 | 134,400 | 0 |
| Receipt status | DRAFT | POSTED | POSTED | DRAFT |
| Project cost | 0 | 0, charged only at the site | 0 | 0 |

### Example 2: 100 sent, 95 arrive

**Figure R4. Site receipt with missing material**

```mermaid
sequenceDiagram
  autonumber
  actor E as Site engineer
  participant R as SiteReceiptActions (M3)
  participant T as TransitRecords (M2)
  participant C as CostingService (M4)
  participant A as AuditService (M1)
  E->>R: Confirm 95 accepted, 5 missing, with key
  R->>T: confirmIssue(issue, lines)
  T-->>R: discrepancy for 5 created
  Note over R: Own data: site stock + 95,<br/>request line received + 95
  R->>C: record(95 to the project)
  C-->>R: cost entry
  R->>A: write success entry
  R-->>E: Confirmed. 5 stay in transit
```

### When something fails

| Situation | What the system does | What the user sees |
|---|---|---|
| A rule is broken, for example not enough stock | Cancels everything. Writes a refusal outside the transaction | 409 and a clear reason |
| Two users change the same record | The database lets one win. `TransactionRunner` tries the other again. It then checks the rules again | Success, or 409 with the new state |
| Same click twice | The key returns the first answer | One result |
| Connection lost after saving | The website sends the same key again | The first answer, no second effect |
| Server or database stops in the middle | The database cancels the unfinished transaction | Error with request ID. Nothing is half saved |
| Unexpected program error | Cancels. Details go only to the technical log | Safe message with request ID |

**R4 approved:** connections, data and failure handling.

---

## 5. Database relationships and API contracts

### Relationships between modules

**Figure R5. References that cross a module border**

```mermaid
erDiagram
  SITE_REQUEST |o--o{ REQUISITION : "M3 to M1"
  WAREHOUSE ||--o{ PURCHASE_ORDER : "M2 to M1"
  PURCHASE_ORDER ||--o{ GOODS_RECEIPT : "M1 to M2"
  SITE_REQUEST ||--o{ RESERVATION : "M3 to M2"
  SITE_REQUEST ||--o{ MATERIAL_ISSUE : "M3 to M2"
  MATERIAL_ISSUE ||--o| SITE_RECEIPT : "M2 to M3"
  SITE_RETURN ||--o| RETURN_RECEIPT : "M3 to M2"
  PROJECT ||--o| BUDGET : "M3 to M4"
  PURCHASE_ORDER ||--o{ INVOICE : "M1 to M4"
  SUPPLIER ||--o{ INVOICE : "M1 to M4"
  PROJECT |o--o{ COST_ENTRY : "M3 to M4"
```

An issue has at most one **active** site receipt, a return at most one active return receipt. Reversed ones stay as history.

A reference stores only the **ID** and a copy of the name at that time. To read or change the other record, call its owner. The full ERD with all 40 collections: `design/database_erd.html`.

**Material lines are linked too.** Each line keeps the ID of the line before it:

```text
plan line -> request line -> requisition line -> order line -> goods receipt line -> invoice line
                   |-> issue line -> site receipt line
```

An invoice line points to the order line. The accepted quantity is read there.

### Numbers kept in two modules

| Number | Kept in | Must equal | Changed together by |
|---|---|---|---|
| Stock quantity | M2, M3 | Quantity in M4 | `CostingService.record` |
| Being bought (active allocation) | M3 request line | Sum of claimed quantities in M1 | I2, I4, I5, I17, I18, I19 |
| Reserved | M3 request line | Reservations in M2 | I1, I4, I5, I6, I18 |
| Accepted | M1 order line | Posted receipts in M2 | I4, I5 |
| Billed | M1 order line | Approved invoices in M4 | I11, I12 |

### Contracts for the integrations

Complete list with errors: `design/05_API_CONTRACT.md`, section 5.

| Owner | Record service | Main methods | Callers |
|---|---|---|---|
| M1 | `OrderRecords` | `getLine`, `addAccepted`, `removeAccepted`, `addBilled`, `removeBilled`, `addBilledDelivery`, `getUnbilledDelivery`, `getOpenRefill` | M2, M4 |
| M1 | `RequisitionRecords` | `getUnorderedRefill`, `endClaims` | M2, M3 |
| M2 | `MaterialRecords` | `requireActive` | M1, M3, M4 |
| M2 | `StockRecords` | `getAvailable`, `reserve`, `release`, `requireActiveWarehouse`, `getReceiptFacts` | M1, M3 |
| M2 | `TransitRecords` | `confirmIssue`, `undoConfirm` | M3 |
| M3 | `ProjectRecords` | `requireActiveSite`, `requireActiveProject` | M2, M4 |
| M3 | `RequestRecords` | `getLine`, `addRequisitioned`, `addReserved`, `addDispatched`, `addLost`, `addBroughtBack` and their `remove` pairs, `setExpectedPrice`, `getCommitted` | M1, M2, M4 |
| M3 | `SiteReturnRecords` | `markReceived`, `undoReceived` | M2 |
| M4 | `CostingService` | `record`, `reverse`, `getExpectedPrice` | M2, M3 |
| M4 | `BudgetRecords` | `checkAndHold` | M1, M3 |
| Each | Record services | `getCheckFigures`, read only | M4 |
| Each | `...Approvals` | `getWaitingApprovals`, read only | `ApprovalList` (M1) |

Every method that writes needs the `session` of the open transaction and refuses to write without it.

### Example of the web contract

```text
POST /api/v1/goods-receipts/:id/post
Idempotency-Key: 5f0c...
{ "version": 3 }

200  { "data": { "id": "6650...", "number": "GRN-2026-0007", "status": "POSTED" }, "meta": {} }

409  { "error": { "code": "EXCEEDS_ORDER", "message": "Only 50 bags are still open on this order.",
       "fieldErrors": {}, "requestId": "a1b2..." } }
```

| Code | Meaning |
|---|---|
| 401, 403 | Not logged in, no permission |
| 404 | Not found, or outside the user's places |
| 409 | Correct input, but the current stock, status or balance does not allow it |
| 422 | Wrong input |

**R5 approved:** relationships and contracts.

---

## 6. Development sequence

**Figure R6. Shared foundation, weeks 1 and 2**

```mermaid
flowchart LR
  F1["F1 Repository,<br/>checks (M1)"] --> F2["F2 Database<br/>(M2)"]
  F1 --> F4["F4 Errors,<br/>validation (M3)"]
  F1 --> F67["F6 Quantity (M2)<br/>F7 Money (M4)"]
  F2 --> F3["F3 Server<br/>start (M4)"]
  F3 --> F5["F5 Transactions<br/>(M4)"]
  F3 --> F8["F8 Login<br/>(M1)"]
  F4 --> F8
  F8 --> F9["F9 Permission,<br/>scope (M1)"]
  F5 --> F10["F10 Audit (M1)<br/>F11 Numbers (M2)"]
  F5 --> F12["F12 Repeat<br/>protection (M4)"]
  F8 --> F12
  F8 --> F13["F13 Website<br/>shell (M3)"]
  F9 --> F14["F14 Shared<br/>helpers (M3, M1)"]
  F10 --> F14
  F5 --> F15["F15 Contracts,<br/>fakes (all)"]
  F2 --> F16["F16 Docs check,<br/>install guide<br/>(M1, M2)"]
```

**Checkpoint IC1:** a test action goes through all four modules, and a forced error leaves nothing behind.
The methods of D58 are part of F15. My estimate is one to three extra hours for each member. They are not in the hours below.

**Order inside every CRUD group:** contract, input rules, model, calculation, record service, action service, route, screen, guide, review.

**Why the whole flow first, and details later?** In week 4, one material already goes from request to payment. Wrong ideas about the connections appear in week 4, not in week 10.

### M1 Procurement

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Repository, folders, checks and pull request rules | IC1 | 6 |
| 2 | Contracts and fakes for SupplierRecords, RequisitionRecords, OrderRecords | IC1 | 6 |
| 3 | Login, sessions, permission check, scope check | IC1 | 18 |
| 4 | Audit log | IC1 | 5 |
| 5 | Suppliers: server | IC2 | 5 |
| 6 | OrderRecords with quantity limits | IC2 | 8 |
| 7 | Requisition, RFQ, quotation and order: simplest server version | IC2 | 14 |
| 8 | Supplier scoring and comparison screen | IC3 | 12 |
| 9 | Requisition to order: complete rules, several materials | IC3 | 23 |
| 10 | Line items editor | IC5 | 8 |
| 11 | User and audit log screens | IC5 | 10 |
| 12 | Screens: suppliers, requisitions, RFQs, quotations, orders | IC5 | 30 |
| 13 | Supplier evaluations | IC6 | 8 |
| 14 | Supplier performance and rating | IC6 | 5 |
| 15 | Procurement dashboard | IC6 | 8 |
| 16 | File uploads (Stage C, only if IC6 passed) | Week 12 | 8 |
| 17 | Finish guide and practise viva | Week 12 | 10 |

### M2 Inventory

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Docker database, quantity helper, document numbers, first demo data | IC1 | 12 |
| 2 | Contracts and fakes for MaterialRecords, StockRecords, TransitRecords | IC1 | 6 |
| 3 | Materials and warehouses: server | IC2 | 13 |
| 4 | StockRecords, reservation, movements | IC2 | 16 |
| 5 | Goods receipt and issue: simplest server version | IC2 | 16 |
| 6 | Demo data for the main scenario | IC3 | 6 |
| 7 | Screens: materials, warehouses, stock | IC3 | 9 |
| 8 | Goods receipt and issue: complete rules, several materials, reversal | IC4 | 10 |
| 9 | Return receipts: server | IC4 | 8 |
| 10 | Missing deliveries and replacements: server | IC4 | 7 |
| 11 | Replenishment: calculation | IC4 | 5 |
| 12 | Screens: goods receipts, issues, returns, missing deliveries, replenishment | IC5 | 30 |
| 13 | Warehouse transfers | IC6 | 14 |
| 14 | Stock adjustments | IC6 | 8 |
| 15 | PDF and CSV exports | IC6 | 8 |
| 16 | Inventory dashboard | IC6 | 8 |
| 17 | Finish guide and practise viva | Week 12 | 10 |

### M3 Site

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Error classes, error handler, validation, common routes | IC1 | 10 |
| 2 | Website shell: layout, theme, menu | IC1 | 8 |
| 3 | Contracts and fakes for ProjectRecords, RequestRecords, SiteStockRecords, SiteReturnRecords | IC1 | 6 |
| 4 | Projects and sites: server | IC2 | 8 |
| 5 | RequestRecords and SiteStockRecords | IC2 | 12 |
| 6 | Plan, request and site receipt: simplest server version | IC2 | 17 |
| 7 | Shared screen components | IC3 | 22 |
| 8 | Plans and requests: complete rules, several materials | IC3 | 12 |
| 9 | Site receipt, use, waste and return: complete rules and reversal | IC4 | 21 |
| 10 | Variance and waste rate: calculation | IC4 | 5 |
| 11 | Screens: projects, plans, requests, deliveries, use | IC5 | 27 |
| 12 | Overview, my approvals, profile, mobile layout | IC5 | 4 |
| 13 | Screens: waste, returns, variance | IC6 | 12 |
| 14 | Plan revisions | IC6 | 4 |
| 15 | Site dashboard | IC6 | 8 |
| 16 | Finish guide and practise viva | Week 12 | 10 |

### M4 Finance

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Transaction helper, repeat protection, money helper | IC1 | 12 |
| 2 | Server start, connection of services, test database | IC1 | 8 |
| 3 | Contracts and fakes for CostingService, BudgetRecords | IC1 | 6 |
| 4 | CostingService: average cost | IC2 | 16 |
| 5 | Budget, invoice and payment: simplest server version | IC2 | 16 |
| 6 | Budget check, commitments, overrides | IC3 | 14 |
| 7 | Reconciliation check | IC3 | 4 |
| 8 | Costing: reversals, losses, returns | IC4 | 8 |
| 9 | Three-way matching, several materials | IC4 | 10 |
| 10 | Invoices, payments and delivery charges: complete rules and reversal | IC5 | 14 |
| 11 | Screens: budgets, invoices, matching, payments | IC5 | 21 |
| 12 | Payables aging, project cost and stock value | IC5 | 7 |
| 13 | Invoice disputes | IC6 | 8 |
| 14 | Material expenses | IC6 | 4 |
| 15 | Budget revisions | IC6 | 8 |
| 16 | Finance dashboard | IC6 | 8 |
| 17 | Finish guide and practise viva | Week 12 | 10 |

Add 16 hours for meetings and reviews for each member. Totals: M1 200, M2 202, M3 202, M4 190. These are estimates. The plan needs about 17 hours a week, and up to about 22 in the first half. The 12 weeks are provisional.

**R6 approved:** the sequence.

---

## 7. Git, tests and checkpoints

**Figure R7. From task to main**

```mermaid
flowchart LR
  B["Branch<br/>m2/goods-receipt"] --> C["Small commits<br/>by the owner"]
  C --> P["Pull request<br/>within 3 days"]
  P --> Q["Automatic checks:<br/>lint, borders, tests,<br/>build, secrets, docs"]
  Q --> V["Review.<br/>Owner approves<br/>changed files"]
  V --> M["Squash and<br/>merge to main"]
  M --> T["Tag at<br/>checkpoint"]
```

`main` always works. Nobody pushes to it directly. If it breaks, undo the last merge first, then search the cause. A squash merge keeps one commit, so the pull request must name everybody who helped, with `Co-authored-by` lines.

### Test strategy

| Level | Proves | Where | Who |
|---|---|---|---|
| Unit | Calculations are right | `modules/*/tests/unit` | Owner |
| Contract | Fake and real service behave the same | `server/tests/contracts` | Owner |
| API | Success, wrong role, wrong place, wrong status, wrong input | `modules/*/tests/api` | Owner |
| Flow | Several modules together, and a failure leaves nothing | `server/tests/flows` | All |
| Same moment | Two users, one last bag | `server/tests/concurrency` | All |
| Reconciliation | Numbers kept twice are equal | `server/tests/reconciliation` | M4 leads |
| Screen | Forms and states | `client/.../tests` | Owner |
| Browser | A few complete paths | `e2e/` | All |

Tools: Vitest, Supertest, a real MongoDB replica set in Docker, Playwright. Test IDs: `design/07_TEST_PLAN.md`.
Tests T-G01 to T-G12 cover D58: closed requests, site closing, every reversal and every read-only method. T-G13 to T-G15 cover D59: corrections after closing.

### Checkpoints

| | Week | Must work together | Demonstrated by |
|---|---|---|---|
| IC1 | 2 | Login, one test action through all modules, forced error | M4 |
| IC2 | 4 | One material from request to payment, real services only | M2 |
| IC3 | 5 | Several materials from request to order, scoring, budget | M1 |
| IC4 | 6 | Receive, send, confirm, use, waste, return, reversals | M3 |
| IC5 | 8 | Stage A with screens, invoices, payments | M4 |
| IC6 | 10 | All 26 CRUD groups, dashboards, exports | All |
| End | 12 | Security, backup, fresh installation, practice vivas | All |

One failed row means: stop new features and repair it. At each checkpoint, every member explains one feature of **another** member.

**R7 approved:** Git, tests and checkpoints.

---

## 8. Documentation workflow

**Figure R8. From code to guide**

```mermaid
flowchart LR
  P["Planned:<br/>it is in the design"] --> I["Implemented:<br/>code is merged,<br/>paths checked"]
  I --> T["Tested:<br/>tests ran<br/>and passed"]
  T --> W["Walkthrough<br/>from the real code"]
  W --> E["Owner explains it<br/>to another member"]
  E -->|"code changes"| I
```

| Guide | Owner | Content |
|---|---|---|
| `MASTER_SYSTEM_GUIDE.md` | All | Whole workflow, all connections, architecture, security, transactions, installation, viva |
| `M1_PROCUREMENT_GUIDE.md` to `M4_FINANCE_GUIDE.md` | M1 to M4 | Features, logic, walkthroughs, calls to other modules, exercises, viva questions, who did what |

### What every topic must contain

| Topic | In the guide | Real example, after the code exists |
|---|---|---|
| Code walkthrough | From click to database and back, with file, line and method | Post a goods receipt |
| Calls between modules | Who calls, what is sent, what comes back, what if it fails. In **both** guides | I4 in the guides of M1, M2, M3 and M4 |
| OOP | The class, the idea and **why** it helps | `StockRecords` protects stock, so nobody can skip the limit |
| Security | Permission, scope and one refused request | A storekeeper of another warehouse gets 404 |
| Error handling | One real error, its code and the rollback | T-A05: costing fails, nothing is saved |
| Viva | Question, short answer, where to show it in the code | "Why is project cost still 0 after the goods receipt?" |

**Example of the style. It shows the form only. The code does not exist yet:**

```text
Feature:   Post goods receipt        State: Planned
The click: GoodsReceiptDetailPage.jsx, line <after coding>
Other modules: OrderRecords.addAccepted checks accepted <= ordered
In my own words: <written by the owner>
```

### Rules in every pull request

1. The guide changes in the same pull request as the code.
2. `npm run docs:check` compares paths, methods and addresses with the code. A person checks the explanation.
3. "Who did what" names the developer, helpers, AI tools and coordination, and matches the Git history.
4. The owner explains the feature without help. Otherwise it is not finished.
5. Numbers and test results are copied from real runs, never invented.

**R8 approved:** the documentation workflow.

---

## Result of the last completeness check

| Section | Checked by script | Result |
|---|---|---|
| R1, R2 | 26 groups, 40 models, all pages, one owner for each module file | Complete |
| R3 | Each group has a screen, each screen has a permission and a role | Complete |
| R4 | Each action with a repeat key: does it need another module? | Two omissions corrected: reversing a warehouse transfer (I20), and the match when an invoice is submitted (I11) |
| R5 | Each address has a permission, each permission is used, each method has a contract | Complete |
| R6 | Hours and tasks for each member | Complete. Hours are estimates |
| R7 | Each of the 97 tests belongs to a step or checkpoint | T-S08 and T-S09 were missing. Now in IC5 |
| R8 | 26 features and 24 connections are in the guides | Complete. All are marked planned |

This proves that the documents are complete and agree. It does not prove that future code works.

## 9. Last rules (D60 to D65, approved)

**Approved by the user on 2026-12-25 with clarifications. Applied to the design.**

The other risks I compared by reading are already answered in the design, for example two orders using the last budget, the time zone, duplicate invoices and rounding.

| ID | Practical example | Without a rule | Recommendation | Built by |
|---|---|---|---|---|
| **D60** Security | The administrator adds "finance manager" to their own account and approves an override | The separation of duties can be avoided by one person | Nobody edits their own roles or places. Administrator is never combined with another role. The last active administrator stays | M1 |
| **D61** Database, integration | 120 bags of cement type A are ordered. Type A is set to inactive. The lorry arrives | The receipt may be refused, although the order is valid | Inactive blocks only **new** use. Started documents can be finished, also receipts, issues, returns, counts and invoices | M2, rule used by all |
| **D62** Business rule | A project is on hold. 100 bags are already on the lorry | If everything is blocked, the bags stay "in transit" for months | Block new requests, approvals, new orders and dispatch. Allow everything that finishes or corrects what has started | M3 |
| **D63** Money | An order has a delivery charge of LKR 15,000. The site request is closed. The goods arrive as company stock | M1 and M4 could charge two different places | The project of the order pays. The goods themselves become company stock | M4 |
| **D64** Money | A project has no approved budget, and 200 bags are requested. Or: budget 1,000,000, already used 700,000, revision to 500,000 | The check passes by accident, or "available" becomes negative | Refuse until a budget is approved. Refuse a revision below cost + expenses + commitments | M4 |
| **D65** Contract | 200 bags are requested. The project manager wants to allow 150 | M3 builds a reduced approval, M1 and M4 do not expect it | Approve all, or reject with a reason. The engineer submits 150. Both submissions stay in the history | M3 |

None of them needs a new CRUD group, screen, collection or address.

**How your clarifications are built in:**

| | In the design |
|---|---|
| D60 | Checks run on the server. Two administrators who remove each other at the same moment: one passes, the other is refused (T-G17) |
| D61, D62 | One table in `design/02_STATUSES.md` says for each action: blocked or allowed. A correct entry after a reversal is allowed when it names the reversed record |
| D63 | The order's project pays the charge once. The goods are free stock and cost this project nothing (T-G22) |
| D64 | One table in `design/08_MATERIAL_COSTING.md`, section 13, shows where each amount is counted. Refill buying has no project |
| D65 | Approve in full or reject. Every submission and every reason stays in the history |

**Four details added because of them:** `correctsId` on three records, the read-only method `MaterialRecords.get`, the calculated end of a delivery charge commitment, and a setup command for the first administrator.

**A technical default:** an `Idempotency-Key` is kept for 24 hours. After that, the status check and unique indexes still stop a second effect.

## Next steps

1. Package version 4 and `FIRST_DEVELOPMENT_PROMPT.md` are ready.
2. You write clearly that coding is allowed, and change the line in `PROJECT_STATUS.md` to YES. Only then Phase 1 starts, with step F1.
