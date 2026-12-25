# Implementation breakdown

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** Written before any code existed.
Generated from the same specification as `design/02` to `05`. If the numbers differ, those files win.

## 1. Collections by component

| Component | Collections | Users edit directly | Changed only by the system |
|---|---|---|---|
| M1 Procurement | 6 | 6 | 0 |
| M2 Inventory | 11 | 7 | 4 |
| M3 Site | 9 | 8 | 1 |
| M4 Finance | 8 | 6 | 2 |
| Shared | 6 | 2 | 4 |
| **Total** | **40** | | |

### M1 Procurement

| Collection | What it keeps |
|---|---|
| suppliers | Companies we buy from |
| requisitions | Approved wish to buy |
| rfqs | Price request sent to suppliers |
| quotations | Prices offered by a supplier |
| purchaseOrders | Official orders |
| supplierEvaluations | Marks given after an order |

### M2 Inventory

| Collection | What it keeps |
|---|---|
| materials | Cement, steel, sand and so on |
| warehouses | Storage places |
| stockBalances | How much is in each warehouse now |
| reservations | Stock promised to a site request |
| stockMovements | History of every stock change |
| goodsReceipts | Deliveries from suppliers (GRN) |
| materialIssues | Material sent to sites |
| warehouseTransfers | Material moved between warehouses |
| stockAdjustments | Differences found by counting |
| returnReceipts | Material received back from sites |
| transitDiscrepancies | Material missing on the way |

### M3 Site

| Collection | What it keeps |
|---|---|
| projects | Construction projects |
| sites | Places inside a project, with phases |
| materialPlans | Planned quantities |
| siteRequests | What a site asks for |
| siteReceipts | What really arrived at a site |
| consumptions | Material used in work |
| wastes | Material wasted |
| siteReturns | Material sent back |
| siteBalances | How much is at each site now |

### M4 Finance

| Collection | What it keeps |
|---|---|
| budgets | Money approved for a project |
| budgetRevisions | Changes to a budget |
| invoices | Supplier bills |
| invoiceDisputes | Problems with a bill |
| payments | Payments recorded |
| materialExpenses | Delivery and other costs |
| materialCostBalances | Value of stock in each place |
| costEntries | History of every value change |

### Shared

| Collection | What it keeps |
|---|---|
| users | Accounts, roles and assignments |
| sessions | Who is logged in |
| auditLogs | Who did what |
| counters | Next document number |
| idempotencyKeys | Stops the same request working twice |
| attachments | Uploaded files (Stage C) |

M2 has the most collections because every stock change needs a balance and a history. It does not mean M2 has the most screens or rules.

## 2. API endpoints by component

| Component | Standard CRUD | Business operations | Reports | Shared | Total |
|---|---|---|---|---|---|
| M1 Procurement | 29 | 20 | 4 | 17 | 70 |
| M2 Inventory | 38 | 19 | 2 | 0 | 59 |
| M3 Site | 35 | 22 | 2 | 1 | 60 |
| M4 Finance | 30 | 24 | 6 | 0 | 60 |
| **Total** | **132** | **85** | **14** | **18** | **249** |

- **Standard CRUD:** list, details, create, edit, delete draft. The same small pattern every time.
- **Business operation:** changes a status, stock or money, for example `post`, `dispatch`, `approve`.
- **Shared:** login, users, audit log, uploads.

### M1 Procurement: business operations

| CRUD group | Operations |
|---|---|
| M1.1 | `deactivate`, `activate` |
| M1.2 | `submit`, `approve`, `reject`, `cancel` |
| M1.3 | `weights`, `send`, `close`, `cancel` |
| M1.4 | `record`, `withdraw`, `select` |
| M1.5 | `submit`, `approve`, `reject`, `issue`, `close-short`, `cancel` |
| M1.6 | `finalize` |

### M2 Inventory: business operations

| CRUD group | Operations |
|---|---|
| M2.1 | `deactivate`, `activate` |
| M2.2 | `deactivate` (warehouses), `activate` (warehouses), `PUT /stock-balances/settings`, `POST /opening-stock` |
| M2.3 | `post`, `reverse` |
| M2.4 | `dispatch` (material-issues), `reverse` (material-issues), `confirm-found` (transit-discrepancies), `decide` (transit-discrepancies), `reverse` (transit-discrepancies) |
| M2.5 | `dispatch`, `receive`, `reverse` |
| M2.6 | `post` |
| M2.7 | `post`, `reverse` |

### M3 Site: business operations

| CRUD group | Operations |
|---|---|
| M3.1 | `change-status` (projects), `close` (sites), `open-for-correction` (sites) |
| M3.2 | `submit`, `approve`, `reject`, `request-revision`, `decide-revision`, `cancel` |
| M3.3 | `submit`, `approve`, `reject`, `close`, `cancel` |
| M3.4 | `POST /site-receipts`, `reverse` |
| M3.5 | `post`, `reverse` |
| M3.6 | `post`, `reverse` |
| M3.7 | `dispatch`, `reverse` |

### M4 Finance: business operations

| CRUD group | Operations |
|---|---|
| M4.1 | `submit` (budgets), `approve` (budgets), `reject` (budgets), `cancel` (budgets), `POST /budget-overrides`, `approve` (budget-overrides), `reject` (budget-overrides) |
| M4.2 | `submit`, `cancel`, `approve`, `void` |
| M4.3 | `resolve`, `cancel` |
| M4.4 | `post`, `reverse` |
| M4.5 | `submit`, `approve`, `reject`, `reverse`, `cancel` |
| M4.6 | `submit`, `approve`, `reject`, `cancel` |

Every address, permission and input is in `05_API_CONTRACT.md`.

## 3. Screens by component

69 screens: M1 15, M2 17, M3 17, M4 13, Shared 7. "List + side form" means the form opens beside the list, so no separate page is needed.

### M1 Procurement

| Screen | Address | Type | CRUD group |
|---|---|---|---|
| Procurement dashboard | `/procurement` | Dashboard |  |
| Suppliers | `/suppliers` | List + side form | M1.1 |
| Supplier details and performance | `/suppliers/:id` | Details | M1.1 |
| Requisitions | `/requisitions` | List | M1.2 |
| Requisition form | `/requisitions/new` | Multi-line form | M1.2 |
| Requisition details | `/requisitions/:id` | Details + approval | M1.2 |
| RFQs | `/rfqs` | List | M1.3 |
| RFQ form | `/rfqs/new` | Form | M1.3 |
| RFQ details and quotation comparison | `/rfqs/:id` | Comparison | M1.3, M1.4 |
| Quotation form | `/quotations/new` | Multi-line form | M1.4 |
| Quotation details | `/quotations/:id` | Details | M1.4 |
| Purchase orders | `/purchase-orders` | List | M1.5 |
| Purchase order form | `/purchase-orders/new` | Form | M1.5 |
| Purchase order details | `/purchase-orders/:id` | Details + approval | M1.5 |
| Supplier evaluations | `/supplier-evaluations` | List + side form | M1.6 |

### M2 Inventory

| Screen | Address | Type | CRUD group |
|---|---|---|---|
| Inventory dashboard | `/inventory` | Dashboard |  |
| Materials | `/materials` | List + side form | M2.1 |
| Warehouses | `/warehouses` | List + side form | M2.2 |
| Stock balances, opening stock, levels | `/stock` | List + side form | M2.2 |
| Stock movements | `/stock/movements` | List | M2.2 |
| Goods receipts | `/goods-receipts` | List | M2.3 |
| Goods receipt form | `/goods-receipts/new` | Multi-line form | M2.3 |
| Goods receipt details | `/goods-receipts/:id` | Details + posting | M2.3 |
| Material issues | `/material-issues` | List | M2.4 |
| Material issue form | `/material-issues/new` | Multi-line form | M2.4 |
| Material issue details | `/material-issues/:id` | Details + dispatch | M2.4 |
| Transit discrepancies | `/transit-discrepancies` | List + decision panel | M2.4 |
| Warehouse transfers | `/warehouse-transfers` | List + side form | M2.5 |
| Transfer details | `/warehouse-transfers/:id` | Details + receive | M2.5 |
| Stock adjustments | `/stock-adjustments` | List + side form | M2.6 |
| Return receipts | `/return-receipts` | List + side form | M2.7 |
| Replenishment | `/replenishment` | Suggestions |  |

### M3 Site

| Screen | Address | Type | CRUD group |
|---|---|---|---|
| Site dashboard | `/site` | Dashboard |  |
| Projects | `/projects` | List + side form | M3.1 |
| Project details, sites and phases | `/projects/:id` | Details | M3.1 |
| Material plans | `/material-plans` | List | M3.2 |
| Material plan form | `/material-plans/new` | Multi-line form | M3.2 |
| Material plan details and revision | `/material-plans/:id` | Details + approval | M3.2 |
| Site requests | `/site-requests` | List | M3.3 |
| Site request form | `/site-requests/new` | Multi-line form | M3.3 |
| Site request details | `/site-requests/:id` | Details + approval | M3.3 |
| Site receipts | `/site-receipts` | List | M3.4 |
| Confirm delivery | `/site-receipts/new` | Multi-line form | M3.4 |
| Site receipt details | `/site-receipts/:id` | Details | M3.4 |
| Site stock | `/site-stock` | List |  |
| Consumption | `/consumptions` | List + side form | M3.5 |
| Waste | `/wastes` | List + side form | M3.6 |
| Site returns | `/site-returns` | List + side form | M3.7 |
| Variance report | `/reports/variance` | Report |  |

### M4 Finance

| Screen | Address | Type | CRUD group |
|---|---|---|---|
| Finance dashboard | `/finance` | Dashboard |  |
| Budgets | `/budgets` | List + side form | M4.1 |
| Budget details, revisions and overrides | `/budgets/:id` | Details + approval | M4.1, M4.6 |
| Invoices | `/invoices` | List | M4.2 |
| Invoice form | `/invoices/new` | Multi-line form | M4.2 |
| Invoice details and matching | `/invoices/:id` | Matching + approval | M4.2, M4.3 |
| Invoice disputes | `/invoice-disputes` | List + side form | M4.3 |
| Payments | `/payments` | List + side form | M4.4 |
| Payables aging | `/payables` | Report | M4.4 |
| Material expenses | `/material-expenses` | List + side form | M4.5 |
| Project cost | `/project-costs/:id` | Report |  |
| Stock value | `/stock-value` | Report |  |
| Reconciliation | `/reconciliation` | Report |  |

### Shared

| Screen | Address | Type | Built by |
|---|---|---|---|
| Login | `/login` | Form | M1 |
| Change password | `/change-password` | Form | M1 |
| Users | `/users` | List + side form | M1 |
| Audit log | `/audit-log` | List | M1 |
| Overview | `/` | Dashboard | M3 |
| Waiting for my approval | `/approvals` | List | M3 |
| My profile and sessions | `/profile` | Form | M3 |

Layouts, fields and matching mockups follow in `06_SCREENS.md`.

## 4. Files for each member

Planned names. Exact folders are in `10_REPOSITORY_STRUCTURE.md`.

### M1 Procurement

| Kind | Number | Names |
|---|---|---|
| Models | 6 | One for each collection in section 1 |
| Action services | 6 | SupplierActions, RequisitionActions, RfqActions, QuotationActions, PurchaseOrderActions, SupplierEvaluationActions |
| Record services | 4 | SupplierRecords, RequisitionRecords, OrderRecords, ProcurementApprovals |
| Domain calculations | 2 | supplierScoring.js, supplierPerformance.js |
| Repositories | 1 | PurchaseOrderRepository (open refill quantity and unbilled delivery charges) |
| Routes and controllers | 6 each | One pair for each action service, plus one for reports |
| Reports | 1 | ProcurementReports |
| Shared rules | 3 | `schemas.js`, `statuses.js`, `permissions.js` |
| Screens | 15 | Section 3 |
| Tests | | Unit, contract, API and flow tests for all of the above |
| Guide | 1 | `docs/guides/M1_PROCUREMENT_GUIDE.md` |

### M2 Inventory

| Kind | Number | Names |
|---|---|---|
| Models | 11 | One for each collection in section 1 |
| Action services | 8 | MaterialActions, WarehouseActions, GoodsReceiptActions, MaterialIssueActions, WarehouseTransferActions, StockAdjustmentActions, ReturnReceiptActions, TransitDiscrepancyActions |
| Record services | 4 | MaterialRecords, StockRecords, TransitRecords, InventoryApprovals |
| Domain calculations | 2 | replenishment.js, stockRules.js |
| Repositories | 2 | StockBalanceRepository (change a balance only if enough is available); StockMovementRepository (long history with filters) |
| Routes and controllers | 8 each | One pair for each action service, plus one for reports |
| Reports | 1 | InventoryReports |
| Shared rules | 3 | `schemas.js`, `statuses.js`, `permissions.js` |
| Screens | 17 | Section 3 |
| Tests | | Unit, contract, API and flow tests for all of the above |
| Guide | 1 | `docs/guides/M2_INVENTORY_GUIDE.md` |

### M3 Site

| Kind | Number | Names |
|---|---|---|
| Models | 9 | One for each collection in section 1 |
| Action services | 7 | ProjectActions, MaterialPlanActions, SiteRequestActions, SiteReceiptActions, ConsumptionActions, WasteActions, SiteReturnActions |
| Record services | 5 | ProjectRecords, RequestRecords, SiteStockRecords, SiteReturnRecords, SiteApprovals |
| Domain calculations | 2 | variance.js, wasteRate.js |
| Repositories | 2 | SiteRequestRepository (undelivered quantity x price for the budget); SiteUsageRepository (use and waste totals for variance) |
| Routes and controllers | 7 each | One pair for each action service, plus one for reports |
| Reports | 1 | SiteReports |
| Shared rules | 3 | `schemas.js`, `statuses.js`, `permissions.js` |
| Screens | 17 | Section 3 |
| Tests | | Unit, contract, API and flow tests for all of the above |
| Guide | 1 | `docs/guides/M3_SITE_PLANNING_GUIDE.md` |

### M4 Finance

| Kind | Number | Names |
|---|---|---|
| Models | 8 | One for each collection in section 1 |
| Action services | 6 | BudgetActions, InvoiceActions, InvoiceDisputeActions, PaymentActions, MaterialExpenseActions, BudgetRevisionActions |
| Record services | 4 | CostingService, BudgetRecords, ExpenseRecords, FinanceApprovals |
| Domain calculations | 4 | threeWayMatch.js, averageCost.js, commitments.js, aging.js |
| Repositories | 2 | CostEntryRepository (project cost figures); InvoiceRepository (payables aging) |
| Routes and controllers | 6 each | One pair for each action service, plus one for reports |
| Reports | 1 | FinanceReports |
| Shared rules | 3 | `schemas.js`, `statuses.js`, `permissions.js` |
| Screens | 13 | Section 3 |
| Tests | | Unit, contract, API and flow tests for all of the above |
| Guide | 1 | `docs/guides/M4_FINANCE_GUIDE.md` |

## 5. Overengineering review

I checked every technical part with one question: *does it protect a business rule, or only add files?*
Result: eight proposals (D55), decided by the user on 2026-12-25. **Seven are accepted with conditions. S2 is rejected**, so reserved quantities stay on the request line. Details: `docs/D55_SIMPLIFICATION_REVIEW.md`.

The old count was 251 endpoints. Eight "revise" addresses are gone. Five "cancel" addresses were added, so that a returned draft can be closed. Now: 249.

**Checked and kept, because they protect a rule:**

| Part | Why it stays |
|---|---|
| Action and record services | Prevent circular calls and protect each member's data |
| M4's own quantity in cost balances | The average needs it, and it keeps ownership clear |
| Reconciliation check | The only proof that stock and money agree |
| Contract tests and fakes | Let four people work at the same time. Fakes are deleted at IC2 |
| Refused actions logged separately | Otherwise a rollback also deletes the evidence |

## 6. Estimated workload

**These are planning estimates, not measurements.** They could be wrong by about 30%. They are hours of student work, including tests and guide sections, and include the approved simplifications (D55). AI tools may shorten typing, but not understanding, testing and review, so no saving is assumed.

Basis: simple group 8 hours, medium group 14, large group 22.

| Hours | M1 | M2 | M3 | M4 |
|---|---|---|---|---|
| CRUD groups | 80 | 102 | 94 | 74 |
| Special business logic | 25 | 34 | 24 | 56 |
| Shared work | 55 | 26 | 44 | 20 |
| Contracts, dashboard, meetings, guide, viva | 40 | 40 | 40 | 40 |
| **Total** | **200** | **202** | **202** | **190** |

**Balance:** PDF and CSV exports moved from M3 to M2 (D56, accepted). The highest and lowest member are 12 hours apart.

M4 has the fewest hours but the most difficult logic, so its remaining time is a safety margin.

**Is 12 weeks enough?** About 198 hours each means **17 hours every week for each member**. If each person has only 10 hours a week, that is 120 hours, and the full scope will not fit. Compare this with your timetable now. At IC1 (week 2), compare the real hours with the plan.

### Details

**M1 Procurement**

| Work | Hours |
|---|---|
| Suppliers | 8 |
| Requisitions | 14 |
| RFQs | 14 |
| Quotations | 14 |
| Purchase orders | 22 |
| Supplier evaluations | 8 |
| Supplier scoring and comparison screen | 12 |
| Supplier performance and rating | 5 |
| OrderRecords and quantity limits | 8 |
| Shared: Repository and automatic checks | 6 |
| Shared: Login, sessions, users, permissions, scope | 28 |
| Shared: Audit log | 5 |
| Shared: Line items editor | 8 |
| Shared: File uploads (Stage C) | 8 |

**M2 Inventory**

| Work | Hours |
|---|---|
| Materials | 8 |
| Warehouses, opening stock, levels | 14 |
| Goods receipts | 22 |
| Material issues | 22 |
| Warehouse transfers | 14 |
| Stock adjustments | 8 |
| Return receipts | 14 |
| StockRecords, reservation, movements | 16 |
| Transit discrepancies and replacements | 10 |
| Replenishment | 8 |
| Shared: Docker, quantity helper, numbering, demo data | 18 |
| Shared: PDF and CSV exports | 8 |

**M3 Site**

| Work | Hours |
|---|---|
| Projects, sites, phases | 14 |
| Material plans | 14 |
| Site requests | 22 |
| Site receipts | 14 |
| Consumption | 8 |
| Waste | 8 |
| Site returns | 14 |
| RequestRecords and SiteStockRecords | 12 |
| Variance and waste alerts | 8 |
| Plan revisions | 4 |
| Shared: Layout, theme, menu | 12 |
| Shared: Shared UI components | 22 |
| Shared: Errors, validation, common routes | 10 |

**M4 Finance**

| Work | Hours |
|---|---|
| Budgets | 14 |
| Invoices | 22 |
| Invoice disputes | 8 |
| Payments | 14 |
| Material expenses | 8 |
| Budget revisions | 8 |
| Costing, averages, reversals | 24 |
| Three-way matching | 10 |
| Budget, commitments, overrides | 14 |
| Aging and reconciliation | 8 |
| Shared: Transactions, repeated requests, money helper | 12 |
| Shared: Server start, wiring, test database | 8 |

**Same for everyone:** contracts and fakes 6, dashboard 8, integration, reviews, meetings 16, finishing the guide and viva practice 10.

## 7. Repeated patterns and difficult logic

About half of the endpoints are the same pattern. Learn a pattern once, and you understand every place it is used.

| Reusable pattern | Learn it once | Used in |
|---|---|---|
| List with search, filter and pages | `DataTable` with `crudRoutes` | Every list |
| Draft: create, edit, delete | Form, schema, action service | Every document |
| Submit, approve, reject | `statusChange` with "other person" check | Requisitions, orders, plans, requests, budgets, revisions, expenses |
| Post and reverse | `TransactionRunner` | Receipts, issues, transfers, returns, use, waste, payments |
| Material lines | `LineItemsEditor`, line references | Site request to invoice |
| Dashboard | `KpiCard`, `ChartCard`, report query | Four dashboards |

**This logic is different for each member. It needs the most study and the most tests:**

| Member | Difficult logic | Level | Why it is difficult |
|---|---|---|---|
| M1 | Supplier scoring with several materials | Medium | Fair comparison, locked weights, reason for another choice |
| M1 | Ordered, accepted and billed limits | Medium | Partial deliveries and invoices |
| M2 | Stock and reservations at the same moment | High | Two users, one last bag |
| M2 | Missing deliveries and replacements | High | The same bag must never count twice |
| M2 | Replenishment | Medium | Each quantity counted at one stage |
| M3 | Request quantities from approval to delivery | Medium | Several numbers must always fit together |
| M3 | Variance and waste rate | Medium | Correct units, zero plan shows N/A |
| M4 | Average cost and reversals | High | Rounding, order of events |
| M4 | Three-way matching | Medium | Checked again at approval |
| M4 | Budget and commitments | High | Never count undelivered and delivered twice |

**Advice:** write the pattern code quickly and spend the saved time on this second table. It is also what examiners will ask about.
