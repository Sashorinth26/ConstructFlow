# ConstructFlow
## Integrated Construction Material & Procurement Management System

**Complete implementation blueprint — SLIIT Information Systems Project (ISP)**  
**Version:** 1.0 (proposed) · **Date:** 25 December 2026  
**Team:** Four students · **Stack:** React, Node.js, Express, MongoDB/Mongoose · **AI/ML:** Not required

> **Project name recommendation:** ConstructFlow. It communicates a continuous material and purchasing workflow, rather than a generic site tracker or a complete ERP. Formal academic title: *ConstructFlow — Integrated Construction Material and Procurement Management System*. This is a proposed product name, not a trademark/domain availability claim.

## 1. Executive summary and scope

ConstructFlow is an ERP-inspired information system for small and medium construction contractors. It connects material requests, supplier procurement, warehouse movements, site utilization and material expenses. It does **not** estimate engineering BOQs, manage all construction activities, replace accounting, or move money.

**Aim:** design and develop a centralized, role-controlled, web-based material management and procurement system that improves stock accuracy, supplier decisions, site material accountability and financial verification using deterministic business logic and data analytics.

| Problem | Response | Expected measurable result (validate with client) |
|---|---|---|
| Requests communicated informally | Approved digital site requests | Percentage of requests recorded and fulfilled |
| Unnecessary purchasing | Stock/shortage and incoming-stock check | Avoided duplicate/excess purchases |
| Difficult supplier selection | Comparable quotations and transparent scoring | Quote comparison time; on-time delivery rate |
| Unclear warehouse balances | Accepted goods and immutable issue/return movements | Physical-to-system quantity discrepancies |
| Site material losses | Usage, waste, returns and planned-versus-actual | Material-specific waste and variance |
| Unverified invoices and overdue payments | Three-way match, payment ledger, budget reports | Disputed invoice rate; outstanding balance |

Assumptions: a single construction company, multiple projects/sites and warehouses, LKR, manually entered quantities and invoices, synthetic demonstration data. Construction phases are labels for material planning; no engineering calculations. Validate the rubric and at least one construction professional before freezing requirements. No guaranteed operational savings are asserted.

## 2. Team allocation and scope priorities

| Member | Component | Primary business owner | Distinct advanced feature | Core relative difficulty |
|---|---|---|---|---|
| 1 | Supplier & Procurement Management | Procurement officer/manager | Weighted quotation evaluation and approval lifecycle | 6/10 |
| 2 | Inventory & Warehouse Management | Storekeeper/warehouse manager | Replenishment and atomic stock movement | 6.5/10 |
| 3 | Site Material Planning & Utilization | Site engineer/supervisor | Material balance and plan variance/waste alerts | 6/10 |
| 4 | Cost, Invoice & Supplier Payments | Finance officer/manager | Three-way matching, payables and budget control | 6.5/10 |

Target equal academic contribution (approximately 25% each), not identical screen or collection counts. All members own full-stack implementation, validation, dashboards, tests and documentation. Shared login, authorization, audit, layout and infrastructure are **not a fifth member's component**.

### Core vs extensions

- **Core:** complete approved site-request → stock check → procurement → accepted GRN → warehouse issue → site receipt → utilization/return → invoice matching → payment recording scenario; four dashboards; CRUD and protected API; reports; individual tests.
- **Optional M1:** separate RFQ lifecycle and supplier quality evaluation history. Core procurement can export/send RFQ information manually and enter quotations.
- **Optional M2:** reservations, warehouse-to-warehouse transfers, physical stock count adjustments and in-transit status. Core has warehouse stock, accepted receipts, site issues and return confirmation.
- **Optional M3:** richer phase progress and formal plan revisions; core has simple phase labels.
- **Optional M4:** detailed dispute workflow, external expense records, budget revision request history and PO commitment accounting.
- **Out of scope:** AI/ML, OCR, external training datasets, real payments, full accounting/HR, payroll, BIM/CAD, forecasting, supplier portal, tax engine, multi-tenant SaaS.

**Scope control:** optional work must never delay integration or the final demonstrate-able P2P flow. Posted operational records cannot undergo arbitrary edit/delete; use cancellation before posting or authorized compensating reversal after posting.

## 3. Actors and process

| Actor | Main actions |
|---|---|
| Procurement officer | Create suppliers, draft requisitions and quotations; prepare PO |
| Procurement manager | Authorize requisition/order; review recommended supplier |
| Storekeeper | Record delivery, acceptance, issue and return drafts; confirm physical receipt where authorized |
| Warehouse manager | Review stock and approve/post inventory transactions |
| Site engineer/supervisor | Plan materials, request, accept deliveries, record utilization/waste/returns for assigned projects |
| Project manager | Approve plans/requests, see site and cost information within project scope |
| Finance officer | Record budgets/invoices, matching results and external payments |
| Finance manager | Approve budget, verified invoice and payment posting |
| System administrator | Account/role provisioning and maintenance; not automatic permission to approve business transactions |
| Owner / auditor | Authorized read-only dashboard and audit |

Use distinct permissions for create, read, update, cancel, submit, approve, post, export and reverse. Use project/warehouse assignments as row-level constraints.

### Example end-to-end flow

1. M3 approves plan and request for 200 cement bags at Site A.
2. M2 checks 80 available at Central Warehouse (and considers outstanding incoming quantities without double-counting). M1 receives shortage of 120.
3. M1 creates purchase requisition for 120; manager approves. M4 checks budget and warns/requires authorization if over budget.
4. M1 records supplier quotations for the same material specification, quantity and delivery terms, evaluates offers and selects one; issues PO for 120 at LKR 1,920.
5. M2 creates and posts GRN for 120 accepted bags (rejected quantities do not enter stock); warehouse now has 200.
6. M2 dispatches 200 against approved site request. Warehouse stock decreases once; M3 confirms actual accepted receipt using issue ID; site stock increases once.
7. M3 records 185 productive use, 5 wasted and 10 dispatched returns; site stock becomes zero.
8. M2 confirms 10 usable returned bags; warehouse stock increases once to 10.
9. M4 enters supplier invoice for 120 × 1,920 = LKR 230,400 and matches PO + accepted receipt lines; authorized finance manager approves.
10. Finance records external payment, e.g., LKR 100,000; remaining payable LKR 130,400. Payment does not add a second charge to the project budget.

```mermaid
flowchart TD
 A[Site material plan and request - M3] --> B[Warehouse availability - M2]
 B --> C{Enough available stock?}
 C -->|No| D[Purchase requisition and approval - M1]
 D --> E[Quotation scoring and purchase order - M1]
 E --> F[Accepted goods receipt - M2]
 F --> G[Warehouse issue - M2]
 C -->|Yes| G
 G --> H[Site confirmation - M3]
 H --> I[Consumption, waste and return - M3]
 I --> J[Confirm unused return - M2]
 E --> K[Three-way invoice matching - M4]
 F --> K
 K --> L[Invoice approval and payment records - M4]
 L --> M[Budget and payables analysis - M4]
```

## 4. Member 1 — Supplier & Procurement Management

**Purpose:** acquire requested materials at appropriate terms; prevent unauthorized orders. M1 does not confirm physical goods or record payment.

| Feature | Create | Read | Update | Delete/cancel and unique behavior |
|---|---|---|---|---|
| Supplier master | Company, contact, category, payment terms, quality | Search/filter/history | Maintain profile, terms, rating | Delete unused draft or deactivate referenced supplier |
| Requisition | Approved shortage, project/request ID, quantity and date | Queue, status and details | Edit draft, submit, approve/reject with reason | Cancel unprocessed draft only; link shortage source |
| RFQ (optional separate record) | Build from approved requisition | Requirements, suppliers and deadline | Amend draft | Cancel draft; PDF/RFQ export in core |
| Quotation | Supplier, line items, price, delivery, quality evidence | Compare offers | Amend before selection | Delete draft; validate positive comparable terms |
| Purchase order | Generate from selected quote/approved requisition | PO details and receipt status | Edit draft then authorize/issue; derive receipts from M2 | Cancel only eligible unfulfilled order; never silently alter issued cost |
| Supplier evaluations (optional) | Record quality feedback | Historical metrics | Correct draft observations | Delete draft; authorized finalized history stays |

### Workflow and constraints

- Requisition: Draft → Submitted → Approved / Rejected → Ordered; Cancelled only before order.
- Quote: Draft → Recorded → Selected (one valid selected offer per PO in simplified scope). Confirm order terms and supplier eligibility. Price is copied to immutable issued PO line snapshot.
- PO: Draft → Issued → Partially received → Completed; Cancelled only when no receipt or unresolved commitment. M2 derives accepted receipt quantities. Rejected goods do not fulfill the PO.
- Get shortage from approved request + available stock, excluding already ordered quantity. Prevent multiple POs covering the same approved quantity.

### Unique logic: weighted scoring

For comparable quotations, given price P > 0, delivery days D > 0 and quality Q on 0–5:

```
score = 50 * minPrice / P + 30 * minDays / D + 20 * Q / 5
```

Sort descending; tie-break by lower price, then stable supplier ID. The buyer can select another offer with a reason. No AI. Example: A (1,950; 5 days; 4.5/5) ≈ 84.7, B (1,900; 7 days; 4/5) ≈ 78.9, C (1,920; 3 days; 4.8/5) ≈ 98.7. Compute at runtime from valid offers. Quality is a recorded rating, not an inferred prediction.

Measure on-time completed deliveries ÷ completed deliveries × 100; report rejected material quantities by same unit and average delay. Return “no data” when denominator zero.

### Pages, analytics, deliverables

Supplier list/detail/form, requisition list/approval, quotation entry/comparison, PO form/detail/PDF, procurement dashboard, optional RFQ/evaluation. Monthly issued order value in LKR, status pie, delivery performance, sourcing comparisons. Models, controllers, validators, ProcurementService, tests, report export.

## 5. Member 2 — Inventory & Warehouse Management

**Purpose:** store, receive and issue materials safely. Authoritative material catalogue and warehouse balance, distinct from what M3 uses at the site.

| Feature | Create | Read | Update | Delete/cancel and control |
|---|---|---|---|---|
| Material catalogue | Code, name, category, standard unit | Search by category | Edit description/reorder settings | Deactivate referenced records; preserve unit once used |
| Warehouses | Location and officer | Warehouse stock/history | Edit metadata | Deactivate after outstanding stock/actions resolved |
| Goods receipt (GRN) | Against issued PO line: delivered, accepted, rejected | View receipts and accepted-to-date | Edit draft | Cancel drafts only; post accepted quantity once |
| Material issue | Approved request, source warehouse, quantity | Review issue history | Edit before dispatch | Cancel unposted; dispatch reduces stock once |
| Warehouse return receipt | Against M3 dispatched return | Track return and receiving history | Edit draft quantity | Confirm usable quantity once; no duplicate |
| Warehouse transfer (optional) | Source and destination, lines | Track transit | Amend draft; dispatch/receive | Cancel unshipped; destination receives separately |
| Stock adjustment (optional) | Count quantity and reason | Discrepancy history | Authorize correction | Cancel draft; approved reversal/adjustment only |

### Stock accounting and replenishment

Warehouse balance = opening stock + accepted GRNs + accepted returns − dispatched issues ± authorized adjustments (and optional transfers). Every posted movement has unique reference, user, timestamp, material and warehouse. Require quantities positive, valid standard unit, sufficient available stock. Use stock movement and balance update in a MongoDB transaction (replica set/Atlas), conditional balance update and unique idempotency key. For example, 120 delivered / 115 accepted / 5 rejected increases balance by 115 only.

```text
available = onHand - reserved (reserved = 0 in core)
incoming = remaining accepted-to-be-received quantities from confirmed POs
projected = available + incoming
suggested = projected <= reorderLevel ? max(0, targetLevel - projected) : 0
```

Example: 80 available + 20 incoming = 100 projected; reorder 150, target 300; suggest 200. Approval still required. Validate target ≥ reorder ≥ 0 and warn if shortage requests already allocated.

### Pages and reports

Materials, warehouses, balance list, GRN receipt form, issue note, site return receipt, movements, reorder recommendations. Dashboard: low/no stock, warehouse-specific balances, received/issued trend for one material, stock category value (agreed valuation basis only). Export movement and stock reports. InventoryService posting logic and unit/negative/duplicate/concurrency tests.

## 6. Member 3 — Site Material Planning & Utilization Management

**Purpose:** plan, request, receive, consume, waste and return material at site. Engineering estimates are entered by site staff; no BOQ simulator.

| Feature | Create | Read | Update | Delete/cancel and control |
|---|---|---|---|---|
| Projects/sites | Code, name, location, dates, staff | List/details | Metadata/status | Archive completed project; delete only unused draft |
| Material plan | Project, phase label, material, approved target | Plan and remaining requirement | Draft amend, approved revision by manager | Delete unapproved lines |
| Material request | Against plan, qty, due date/priority | Track approval and fulfillment | Draft/approval status | Cancel unprocessed; flag over-plan request |
| Site receipt | Confirm issue and actual accepted qty | Receipt history | Correct draft | Remove draft; each accepted receipt posts once |
| Consumption | Material, date, productive qty/activity | Usage history | Draft correction | Remove draft; confirmation reduces site balance |
| Wastage | Material, qty, reason | Wastage by cause | Draft correction | Remove draft; confirmation reduces balance |
| Return | Material, quantity, warehouse | Return history, transit/receipt status | Draft before dispatch | Cancel unprocessed; dispatch reduces site stock, M2 confirms return |

### Site formulas

```text
siteBalance = acceptedSiteReceipts - productiveConsumption - waste - dispatchedReturns
actualDepletion = productiveConsumption + waste
quantityVariance = actualDepletion - approvedPlan
variancePercent = (quantityVariance / approvedPlan) * 100   if approvedPlan > 0
wasteRate = waste / actualDepletion * 100                   if actualDepletion > 0
```

No plan/zero depletion → show “N/A” percentage, not Infinity. The approved plan is a quantity by material, project and phase; consumption beyond plan is a warning, not proof of waste. Only posted physical events affect site balance. Example: 500 received − 350 productive − 20 waste − 30 returned = 100 remaining. If 500 planned and 550 depletion, +10%. Flag material-specific waste above configured threshold. Before authorizing requests, compare total noncancelled approved/requested quantities with planned amounts, avoid double-counting fulfilled requests.

### Pages and reports

Projects, site plans, requests, receipt confirmation, daily consumption, waste, return, site analytics. Chart planned vs actual by material/project, waste rate, distribution of one material quantity; count requests and fulfillment. Export site utilization report. SiteService, validation and theory/edge-case tests.

## 7. Member 4 — Cost, Invoice & Supplier Payment Management

**Purpose:** maintain material budgets, verify operator-recorded invoice lines, and record external payments. Not a bank/payment gateway or full accounting.

| Feature | Create | Read | Update | Delete/cancel and control |
|---|---|---|---|---|
| Project budget | LKR allocation by project/category | Approved amount and remaining | Draft amend/approve | Delete unapproved draft |
| Supplier invoice | Supplier/invoice no, PO line, qty, agreed price, due date | Search/filter and match result | Correct before approval | Remove draft; duplicate supplier invoice number rejected |
| Mismatch/dispute | Generate discrepancy details | View disputed invoices | Correct/re-run match, resolve | Remove invalid draft, preserve decisions; optional separate lifecycle |
| Payment | Invoice, amount, date, method and reference | Payment history and balance | Correct unposted draft | Cancel draft; posted correction via reversal |
| Material expenses (optional) | Separate transport/handling cost | View by category | Edit pending | Cancel draft; no duplicate with invoice |
| Budget revisions (optional) | Request amount/reason | Revision history | Approve/reject | Cancel draft; update authorized budget only |

### Three-way matching

Compare supplier identity, PO line material and order quantity, accepted GRN quantity, invoiced unit price and invoice quantity. Calculate approved previous billed quantities (exclude current invoice):

```
remainingBillable = min(orderedQty, sum(acceptedGRNs)) - sum(otherApprovedInvoiceQty)
valid = supplierMatches && materialMatches && priceMatches &&
        invoiceQty > 0 && invoiceQty <= remainingBillable
```

For partial multiple invoices, check again inside the approval transaction to prevent concurrent overbilling. A mismatch blocks approval, not just a warning; correct source invoice before rerun. Example PO 300 bags, 290 accepted, 300 billed at LKR 1,920 → 10 disputed bags = LKR 19,200. Corrected invoice 290 × 1,920 = LKR 556,800. Payment 300,000 leaves LKR 256,800.

### Cost, budget and payment controls

Use integer cents or carefully implemented Decimal128 for money; round according to one agreed rule (demo uses whole LKR values). Outstanding = approved invoice amount − sum(confirmed payments); reject payments exceeding current outstanding, duplicate transaction references, zero/negative values. Aging: not due; 1–30, 31–60, 61+ days overdue, group unpaid balances. Remaining budget = approved budget − amounts of approved material invoices − approved separate expenses (if implemented). Payments reduce liabilities, not costs again. Optional commitments = open approved PO not already recognized, never count same quantity twice. Display projected overrun warnings before PO issue per approved client policy.

### Pages and reports

Project budgets, invoice entry, match result, disputed list, payment entry, payables aging, finance dashboard. Budget vs recognized costs by project; approved/paid/outstanding, invoice status pie. Export invoice verification and budget/payment summaries. FinanceService, money helpers and duplicate/partial/race condition tests.

## 8. System architecture and repository

Build a modular monolith, not microservices. React renders role-based views and calls Express API. Express authenticates and authorizes, validates, delegates to services, stores through Mongoose. Shared IDs/data source; service owns writes. Keep controllers small. Each member works on their backend module and matching frontend folder.

```text
constructflow/
  README.md
  docs/ (this plan, security standards, diagrams, test matrix)
  client/
    src/
      app/ (router, layout, providers)
      shared/ (forms, buttons, tables, charts, API client)
      modules/{procurement,inventory,site,finance}/
        pages/ components/ api/ hooks/ tests/
  server/
    src/
      app.js         (Express, middleware, route registration)
      server.js      (connect database, listen, graceful shutdown)
      config/        (validated environment settings)
      common/
        auth/ middleware/ errors/ validation/ audit/
      modules/
        procurement/{models,routes,controllers,services,validators,repositories}/
        inventory/{models,routes,controllers,services,validators,repositories}/
        site/{models,routes,controllers,services,validators,repositories}/
        finance/{models,routes,controllers,services,validators,repositories}/
      tests/         (integration and unit tests, fixtures)
      seeds/         (fictitious data only)
  .env.example       (names only, no secrets)
  .gitignore
```

Recommended tools: React + React Router, Express, MongoDB/Mongoose, a schema validation library (e.g., Zod), Recharts, PDFKit/jsPDF, Jest/Vitest or Node test, Supertest, Postman, GitHub. Choose compatible maintained versions as a team. Environment: Node LTS, MongoDB replica set/Atlas for transactions, dev and staging databases separate. No Python/ML dependency.

## 9. Database source of truth and relationships

All collections retain ObjectId _id, createdAt/updatedAt, createdBy/updatedBy where appropriate, version for concurrent draft update, status enum. Use unique document numbers (server-generated) for display and unique indexes for business keys. Quantities always in material's immutable standard unit. Money in cents. Embed line arrays in parent document when fetched/posted together; use stable line IDs.

| Owner | Collection | Key fields and references |
|---|---|---|
| M1 | suppliers | code unique, name, contact, material categories, qualityRating [0..5], active |
| M1 | purchaseRequisitions | projectId, sourceSiteRequestId, shortage lines materialId/qty, requester, approver/status |
| M1 | quotations | requisitionId, supplierId, lines qty/unitPriceCents, deliveryDays, rating snapshot, status |
| M1 | purchaseOrders | reqId, quoteId, supplierId, projectId, lineIds/materialId/qty/priceCents, promisedDate/status |
| M2 | materials | unique code, name, category, unit, active |
| M2 | warehouses | unique code, name, location, assignedUserIds, active |
| M2 | stockBalances | unique warehouseId+materialId, onHand, reorder, target, version |
| M2 | goodsReceipts | poId, PO lineId, warehouseId, delivered/accepted/rejected, postedAt |
| M2 | materialIssues | siteRequestId, projectId, warehouseId, materialId, qty, dispatch status |
| M2 | warehouseReturnReceipts | returnId, warehouseId, acceptedQty, postedAt |
| M2 | stockMovements | unique event key, source reference, warehouseId/materialId, signed quantity, actor, time |
| M3 | projects | unique project code, name/location, assigned staff, dates/status |
| M3 | materialPlans | projectId, phase label, materialId, plannedQty, wasteThreshold, approved status/version |
| M3 | siteRequests | projectId, planId, materialId, requestedQty, approvedQty, priority, requiredDate/status |
| M3 | siteReceipts | issueId unique in single-receipt core (or line receipt IDs for partial), acceptedQty |
| M3 | consumptionRecords | projectId, phase, materialId, qty, date, activity/status |
| M3 | wastageRecords | projectId, materialId, qty, date, reason/status |
| M3 | materialReturns | projectId, materialId, warehouseId, qty, dispatched/received status |
| M4 | budgets | projectId, optional category, approvedAmountCents/status |
| M4 | supplierInvoices | unique supplierId+invoiceNo; poId, lines PO lineId/qty/price, dueDate, match/status |
| M4 | supplierPayments | invoiceId, amountCents, date, method, unique reference/status |
| Shared | users, roles, auditLogs, notifications | password hash, assignments, permissions; audit actor/action/record/result/time; no password or token in logs |

Optional collections: rfqs, supplierEvaluations, stockTransfers, stockAdjustments, invoiceDiscrepancies, materialExpenses and budgetRevisions. Derived totals are queried from posted records or maintained transactionally; do not maintain unrelated copies. Intentional historical snapshots (e.g. PO price) are allowed.

## 10. API and integration contracts

Prefix /api/v1. Return {data, meta?} on success; {error:{code,message,fieldErrors?,requestId}} on failures, with no stack. POST create, GET read/list, PATCH update draft, DELETE only unused draft, explicit POST actions to submit/approve/dispatch/post/reverse. Use server-side permission and scope checks for EVERY route. Pagination/filter allowlist. Query and payload schemas documented through a shared OpenAPI or agreed contract.

| Module | Core resource paths | Commands and handoff |
|---|---|---|
| Procurement | /suppliers, /requisitions, /quotations, /purchase-orders | POST requisitions/:id/approve, POST quotations/:id/select, POST purchase-orders/:id/issue; GET PO line detail and receipt totals |
| Inventory | /materials, /warehouses, /stock-balances, /goods-receipts, /material-issues, /warehouse-return-receipts, /stock-movements | POST goods-receipts/:id/post; POST material-issues/:id/dispatch; GET inventory availability; POST returns/:id/receive |
| Site | /projects, /material-plans, /site-requests, /site-receipts, /consumption, /wastage, /material-returns | approve requests; confirm receipt/usage/wastage; dispatch return; GET approved request/available site quantity |
| Finance | /budgets, /supplier-invoices, /supplier-payments | approve budget; POST invoices/:id/match; POST invoices/:id/approve; POST payments/:id/post; GET project balance/payables |
| Shared | /auth/login, /auth/logout, /auth/me, /users, /notifications, /audit | Account management permissions; separate approval authorization |

Contract example: one approved siteRequest record {id,projectId,planId,materialId,approvedQty,requiredDate,status}; issue links requestId, warehouseId and dispatchedQty. GRN links purchaseOrderId and poLineId, acceptedQty and warehouseId; finance uses linked lines from owning services, not client-entered stock totals. APIs may call owner services internally within modular monolith; owners write their collections.

## 11. Security, OOP and exception handling (mandatory)

The companion **ConstructFlow_Security_OOP_Error_Handling.docx** is the security implementation standard. Production target: authenticated users, hashed passwords (Argon2id preferred), server-managed session or securely configured token lifecycle, role and resource authorization, separation of duties, validated inputs, secure upload handling, parameterized/allowlisted Mongo queries, CSRF protection when using cookies, HTTPS, restricted origins, rate limits, audit logs, backup/restore, no exposed secrets.

OOP is a meaningful backend design choice, not a requirement to use classes everywhere. Every module implements an encapsulated service class, repositories/interfaces when helpful, constructor dependency injection, typed application errors and reusable common services. React uses functional components/hooks. Avoid artificial inheritance; polymorphism can be taught with report exporters or repositories. All controllers handle errors through an async wrapper/next(error), centralized middleware converts known errors to status codes; unexpected failures log safely and show generic messages. Transactions must abort on errors. Never return a successful response before commit.

Example class responsibilities:
- ProcurementService: compareOffers(), createRequisition(), issuePurchaseOrder()
- InventoryService: postGoodsReceipt(), dispatchIssue(), receiveReturn(), calculateReplenishment()
- SiteService: approveMaterialRequest(), confirmReceipt(), recordUsage(), computeVariance()
- FinanceService: matchInvoice(), approveInvoice(), recordPayment(), budgetSummary()
- PermissionService, AuditService, ValidationError, ConflictError, NotFoundError, ForbiddenError shared.

## 12. UI design system

**Visual theme: industrial construction operations.** Deep charcoal/slate #172630, amber #EAB34B accent, off-white #F5F4EF, muted steel #5C6D75; positive teal #167A70, warning amber and danger #B64542. Use clear sans-serif in application, consistent spacing, borders and large numbers. Keep text and action labels legible. Dashboard sidebar grouped into four modules, top context (project, role, connection), cards for critical data, meaningful charts and searchable tables; forms with labels and inline errors. Color never the sole status cue. Provide keyboard focus, readable text, no excessive badges. Show units (LKR, bags, kg, units), use meaningful empty/loading/error states and confirm destructive action.

Prototype contains an original industrial-style UI and functioning integrated sample workflows, not a finished React application.

## 13. Testing and acceptance

Per member: unit test advanced formula, positive CRUD, negative validation, unauthorized access, boundary/zero case, status transition and integration handoff. Use test fixtures and dedicated database; automate critical workflows.

| Scenario | Pass condition |
|---|---|
| Invalid price or supplier disabled | Quote/PO creation denied |
| User changes record ID or role in request | Server checks permission and resource assignment; denied |
| Partial GRN / rejected goods | Only accepted quantity changes inventory and PO outstanding |
| Duplicate or concurrent GRN post | Exactly one movement; no extra stock |
| Two issues exceed same balance | One rejected or quantities safely allocated; no negative balance |
| Over-plan request | Warning and manager approval policy |
| Site use plus waste exceeds stock | Deny without partial updates |
| Duplicate site receipt/return | No duplicated site or warehouse balances |
| Invoice quantity/price wrong | Mismatch, approval held |
| Previously invoiced quantity | Prevent exceeding accepted PO line amount |
| Partial payment and overpayment | Outstanding accurate; invalid excess rejected |
| Budget expense + payment | No double-counting |
| Unauthorized attachment/export | Deny; log audit and enforce scope |
| Restore test | Backup restores expected records; no test data mixed with real data |

Final demo: reset synthetic dataset; process an approved site request, shortage/quotes/PO, GRN, issue/receipt, consumption/return, match and payment. Verify balances at each stage; show an invalid action blocked; each member shows their own model/controller/service and chart query.

## 14. Development plan and integration checkpoints

| Weeks | Work |
|---|---|
| 1–2 | Client interview, rubric, process validation, scope freeze, diagrams, Git setup |
| 2–3 | Common auth/layout/design, model/route/status contract, seed data, module branches |
| 3–5 | All four CRUD groups in parallel, individual frontend/backend/API unit tests |
| 5–7 | Integrated procurement & receiving; site issue/receipt; finance matching mock → actual data |
| 7–9 | Algorithms, transactions, payment, returns, negative/security tests |
| 9–10 | Dashboards, exports, responsive UI, complete minimum scope |
| 10–11 | End-to-end testing, race/idempotency checks, authorization regression, staging |
| 11–12 | Fix only; finalize individual evidence, requirements, demo, viva and report |

Git strategy: main protected; develop integration branch if desired; feature/{member}-{task}; pull requests reviewed by another member; small commits; never commit .env or real customer data. Agree interface contracts before separate development. Optional features only after core meets acceptance. Suggested effort 8–12 hours per student weekly; actual schedule depends on skill and rubric.

### Definition of done per feature

- [ ] Requirements, role and status transitions clear
- [ ] Frontend form/table states and accessible labels
- [ ] Validated API and model
- [ ] Object-oriented service and centralized error handling
- [ ] Server-side authorization and audit for mutations
- [ ] No invalid/duplicate posting or negative balances
- [ ] Unit, API, integration and security test evidence
- [ ] Dashboard/report derives from real persisted data
- [ ] README/API contract and viva explanation updated

## 15. Viva and commercial next steps

For each feature explain why company needs it, inputs, algorithm, owner and DB, API flow, validations and exception scenario. Demonstrate independent development in Git and tests. Explain ERP-inspired integrated system, not full ERP. No AI training, OCR or datasets required. This is not a verified SLIIT rubric. Validate with lecturer.

Commercial path: complete academic MVP, interview contractors, refine approval policies and stock processes, strengthen auth/security/backup performance/recovery, obtain team and university IP agreement, deploy in a pilot with support. Do not use direct commercial deployment of the prototype. Pricing/demand need local validation; no promise of market fit.

## 16. Prototype instructions and limits

- Open the standalone HTML in a modern desktop browser. Uses an embedded mock service layer and browser storage (if available); all data fictitious. Select each module, try forms, status actions, search and export; switch **demo role** (not production authentication). Reset restores seed.
- For real local HTTP demonstration, extract the companion backend ZIP and run `node server.js` from its folder; open `http://127.0.0.1:4173`. It serves the same interface using an HTTP JSON API with a local JSON file and the same rule engine. Run `node test.js` for business-logic tests; no npm packages needed for this demo.
- Single-process, single-user teaching demo; role selector is only simulation. No real passwords, MongoDB, TLS, secure sessions, production RBAC, transaction isolation, attachment storage or audit-hardening in demo. Do not host it publicly or enter real business data. The full MERN implementation must use the security document and plan.
- The prototype demonstrates selected core workflows using single-line documents and simpler direct posting; it does not implement every proposed optional CRUD, full approval separation, partial site receipt, supplier PDF, or production reporting. The MD specification remains the source of truth for final scope.

## 17. Open decisions

Confirm project title and name with supervisor, rubric (AI compulsory or not), team skills, approved user roles, actual material units, handling of partial issues/returns, cost recognition and budget policy, hosting and client feedback. Resolve before schema freeze.
