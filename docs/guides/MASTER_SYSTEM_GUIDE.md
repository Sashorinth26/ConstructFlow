# ConstructFlow master system guide

**For:** all four members, also with little programming knowledge.
**State on 2026-12-26:** the foundation (F1 to F16, IC1), the users page, materials and warehouses are Implemented. Projects, sites and phases are Implemented (pull request 11). **Closing a site is only partly checked** (F058 to F062). Suppliers, opening stock, stock levels and the stock value report are Implemented (pull request 12). Project budgets (without overrides) are Implemented (pull request 13). Purchase requisitions (M1.2, pull request 15) are Implemented; requests for quotation (M1.3, pull request 16) are Implemented; supplier quotations and comparison (M1.4) are built on `m1/quotations`, not merged. There are no orders, receiving or payment features. Sections change to "Implemented" and "Tested" as the code is built.
**Owned by:** the whole team. Each change needs one more member's approval. **For now** one person develops (D69): that person reviews each pull request, and automatic checks replace the second approval.

**Contents:** 1 Purpose, 2 Components, 3 Technology, 4 Architecture, 5 Folders, 6 Website and server, 7 Database, 8 Business workflow, 9 Connections between components, 10 Shared services, 11 Login and permissions, 12 OOP, 13 Errors, 14 Transactions, 15 GitHub, 16 Install and run, 17 Testing, 18 Demonstration, 19 Viva, 20 Word list, 21 Progress board

## 1. The problem we solve

On many construction projects, material is managed with phone calls, paper and spreadsheets. So:

- Sites run out of cement, or order the same material twice.
- Nobody knows why a supplier was chosen.
- The supplier bills 121 bags, but 120 arrived.
- Material is lost between warehouse and site.
- Overspending is discovered too late.

**ConstructFlow follows every bag from the site's request to the final payment.** One company, several projects, sites and warehouses, currency LKR. It is not an accounting, payroll or tender system, and uses no AI.

## 2. The four components

| Component | Question it answers | Owner | Guide |
|---|---|---|---|
| Procurement | What do we buy, from whom, at what price? | M1 | `M1_PROCUREMENT_GUIDE.md` |
| Inventory | What is in the warehouse, and what is on the way? | M2 | `M2_INVENTORY_GUIDE.md` |
| Site planning | What does the site need, use and waste? | M3 | `M3_SITE_PLANNING_GUIDE.md` |
| Finance | What does it cost, and what do we still owe? | M4 | `M4_FINANCE_GUIDE.md` |

Together they have 26 CRUD groups. **CRUD** means Create, Read, Update, Delete.

| Component | CRUD groups |
|---|---|
| M1 Procurement | Suppliers, Requisitions, RFQs, Quotations, Purchase orders, Supplier evaluations |
| M2 Inventory | Materials, Warehouses and stock levels, Goods receipts, Material issues, Warehouse transfers, Stock adjustments, Return receipts |
| M3 Site | Projects and sites, Material plans, Site requests, Site receipts, Consumption, Waste, Site returns |
| M4 Finance | Budgets and overrides, Invoices, Invoice disputes, Payments, Material expenses, Budget revisions |

## 3. Technology, in simple words

**MERN** = MongoDB, Express, React, Node.js.

| Technology | Simple meaning | Why we use it |
|---|---|---|
| **React** | Builds the screens from small parts | One button or table can be reused everywhere |
| **Vite** | Starts and packages the website | Fast while developing |
| **Tailwind CSS** | Ready style names, for example for spacing and colour | One consistent look |
| **React Router** | Connects an address to a screen | `/invoices` opens the invoice list |
| **TanStack Query** | Fetches data and keeps it fresh | Loading and error states in one way |
| **React Hook Form** | Manages forms | Less code for large forms |
| **Recharts** | Draws charts | Dashboards |
| **Node.js** | Runs JavaScript on the server | The same language on both sides |
| **Express** | Receives requests and sends answers | Small and well known |
| **Zod** | Describes which input is allowed | The same rules in browser and server |
| **MongoDB** | Stores the data as documents | An order and its lines are stored together |
| **Mongoose** | Describes the shape of the documents | Limits and links in one place |
| **Docker** | Runs the same database on every laptop | No "it works only on my computer" |
| **Vitest, Supertest, Playwright** | Test functions, API and full screens | Proof that rules work |

## 4. Architecture

**Modular monolith** means: *one* application that we start and deploy once, with *four* clearly separated modules inside. Like one house with four rooms. Each room has an owner, and you use the door.

| Choice | Why not? |
|---|---|
| Everything mixed together | Nobody knows who owns what, and one change breaks others |
| Four separate servers (microservices) | Safe changes across servers are very difficult, and too much for four students |
| **Modular monolith** | Clear ownership, and one transaction can protect all four modules |

```mermaid
flowchart TD
  U[User in browser] --> R[React website]
  R -->|HTTPS request| E[Express: login, permission, input checks]
  E --> C[Controller]
  C --> A[Action service: opens the transaction]
  A --> S1[M1 record services]
  A --> S2[M2 record services]
  A --> S3[M3 record services]
  A --> S4[M4 record services]
  S1 --> DB[(MongoDB)]
  S2 --> DB
  S3 --> DB
  S4 --> DB
```

| Layer | Compared to a hospital | Job |
|---|---|---|
| Route | The door | Connects an address to its checks |
| Validation | The form at the entrance | Refuses wrong input |
| Controller | The receptionist | Passes the request on |
| Action service | The doctor who decides | Runs one business action |
| Record service | The pharmacist who guards the medicine | Protects one module's data |
| Domain | The calculator | Only calculates |
| Repository, model | The archive | Finds and stores records |

All details: `design/01_ARCHITECTURE.md`.

### 4.1 Module borders, checked by lint (step F1)

**State:** Implemented and Tested. Merged in pull request 1. Code checked at commit `6ac7542`.

**Lint** means a tool that reads code without running it and reports broken rules. **ESLint** turns each file into a tree of its parts, and our two rules look at certain parts.

| File | Function (line) | What it does |
|---|---|---|
| `scripts/lint-rules/module-borders.js` | `normalize` (17) | Makes Windows and Linux paths look the same |
| | `resolveImport` (27) | Works out which file an import points to |
| | `findBorderProblem` (42) | Decides whether that import is allowed |
| | `create` (110) | Calls the check for `import`, `export ... from`, `import()` and `require` |
| `scripts/lint-rules/data-borders.js` | `create` (56) | Reports database side roads in `server/src/modules/` |
| `scripts/lint-rules/static-string.js` | `staticString` (3) | Reads a text that is known without running the code |
| `eslint.config.js` | | Switches both rules on. `noInlineConfig` makes comments such as `eslint-disable` useless |

**Connections between modules.** These are the import rules (D67):

- A module imports another module only through its `index.js`, and `index.js` passes on only its own `records/`.
- `app.js` may import `routes/`. The containers may import `actions/`, `records/`, `reports/`, `repositories/` and `index.js`. Tests in `server/tests/` may import what they test.
- Website modules never import each other. `server/` and `client/` never import each other. `shared/` imports neither.

**The database rule (D66).** Module code may not use `populate`, `$lookup`, `$unionWith`, `$graphLookup`, `$merge`, `$out`, a model looked up by name, or the database driver.

A short part of the real code, in `findBorderProblem`:

```js
// The server and the website share code only through shared/.
const sides = [topFolder(importer, root), topFolder(resolved, root)];
if (sides.includes('server') && sides.includes('client')) return 'otherSide';
```

**Security.** A module cannot skip another module's rules by reading its data directly. **OOP:** this protects encapsulation, which means data is changed only through its owner's methods. **Errors:** a broken border is a lint error, so `npm run lint` ends with a failure and the message says what to do.

**What the rules cannot find.** Review must cover these:

- a name or path built while the program runs
- `populate` done by a helper outside the modules
- `require` under another name

### 4.2 Collection owners, shared helpers, contracts and IC1

**State:** Implemented (pull request 9) and Tested.

| Part | Where | What it gives |
|---|---|---|
| Collection owners (F037) | `scripts/lint-rules/collections.js` | A module model may name only its own module's collections |
| `crudRoutes` (F14) | `server/src/common/http/crudRoutes.js` | The door of simple records: login, permission, scope, input |
| `statusChange` (F14) | `server/src/common/auth/statusChange.js` | Status, other person, reason, submitted copy, audit |
| Fakes and contract tests (F15) | `server/tests/fakes/`, `server/tests/contracts/` | 35 service methods that IC2 needs. `server/src` may not import them (T-A04) |
| Guide check (F16) | `scripts/docs-check.js` | Files, methods, lines and addresses in the guides must exist |
| Checkpoint IC1 | `server/tests/flows/ic1.test.js` | One request changes a test record of each of four modules in one transaction |

**IC1 proves the foundation, not the modules.** No module has business code yet, so test record services stand for them.

## 5. Folders

```text
constructflow/
  client/     what the user sees (React)
  server/     rules and database access (Express)
  shared/     rules used by both: allowed input, status names, permission names
  docs/       design, decisions, guides
  e2e/        tests that click through the real website
```

| You want to... | Open |
|---|---|
| change a screen | `client/src/modules/<module>/pages/` |
| change which input is allowed | `shared/src/<module>/schemas.js` |
| change a business action | `server/src/modules/<module>/actions/` |
| change a rule that protects data | `server/src/modules/<module>/records/` |
| change a calculation | `server/src/modules/<module>/domain/` |
| change a database field | `server/src/modules/<module>/models/` |

`<module>` is `procurement`, `inventory`, `site` or `finance`. Complete tree and owners: `design/10_REPOSITORY_STRUCTURE.md`.

## 6. How website and server talk

They speak **REST over HTTP**. The website sends a request, the server sends an answer in JSON.

| Method | Meaning | Example |
|---|---|---|
| GET | Read | `GET /api/v1/invoices` |
| POST | Create, or run an action | `POST /api/v1/invoices/:id/approve` |
| PATCH | Change some fields | `PATCH /api/v1/invoices/:id` |
| DELETE | Delete an unused draft | `DELETE /api/v1/invoices/:id` |

| Answer code | Meaning |
|---|---|
| 200, 201 | Done, created |
| 401 | Not logged in |
| 403 | Logged in, but not allowed |
| 404 | Not found, or not yours to see |
| 409 | A business rule refuses it, for example not enough stock |
| 422 | Input is wrong |
| 500 | Unexpected error |

**In development** (step F13) the browser opens one address, `http://localhost:5173`. The website's development program (Vite) serves the pages and passes every `/api` request on to the server on port 3000 (`client/vite.config.js`). The cookie and origin rules are not weakened for this: Chrome and Edge accept a Secure cookie on `localhost` (F044, tested).

The website never talks to the database. The server never trusts the website: it checks everything again and calculates prices, totals and statuses itself. All addresses: `design/05_API_CONTRACT.md`.

## 7. Database

A **collection** is like a table, a **document** is one record, and a **link** is the ID of another record. There are 40 collections. Pictures: open `design/database_erd.html` in a browser.

### M1 Procurement

| Collection | What it keeps |
|---|---|
| `suppliers` | Companies we buy from |
| `requisitions` | Approved wish to buy |
| `rfqs` | Price request sent to suppliers |
| `quotations` | Prices offered by a supplier |
| `purchaseOrders` | Official orders |
| `supplierEvaluations` | Marks given after an order |

### M2 Inventory

| Collection | What it keeps |
|---|---|
| `materials` | Cement, steel, sand and so on |
| `warehouses` | Storage places |
| `stockBalances` | How much is in each warehouse now |
| `reservations` | Stock promised to a site request |
| `stockMovements` | History of every stock change |
| `goodsReceipts` | Deliveries from suppliers (GRN) |
| `materialIssues` | Material sent to sites |
| `warehouseTransfers` | Material moved between warehouses |
| `stockAdjustments` | Differences found by counting |
| `returnReceipts` | Material received back from sites |
| `transitDiscrepancies` | Material missing on the way |

### M3 Site

| Collection | What it keeps |
|---|---|
| `projects` | Construction projects |
| `sites` | Places inside a project, with phases |
| `materialPlans` | Planned quantities |
| `siteRequests` | What a site asks for |
| `siteReceipts` | What really arrived at a site |
| `consumptions` | Material used in work |
| `wastes` | Material wasted |
| `siteReturns` | Material sent back |
| `siteBalances` | How much is at each site now |

### M4 Finance

| Collection | What it keeps |
|---|---|
| `budgets` | Money approved for a project |
| `budgetRevisions` | Changes to a budget |
| `invoices` | Supplier bills |
| `invoiceDisputes` | Problems with a bill |
| `payments` | Payments recorded |
| `materialExpenses` | Delivery and other costs |
| `materialCostBalances` | Value of stock in each place |
| `costEntries` | History of every value change |

### Shared

| Collection | What it keeps |
|---|---|
| `users` | Accounts, roles and assignments |
| `sessions` | Who is logged in |
| `auditLogs` | Who did what |
| `counters` | Next document number |
| `idempotencyKeys` | Stops the same request working twice |
| `attachments` | Uploaded files (Stage C) |

**How they connect, in one line:**
project, site, plan, site request, requisition, RFQ, quotation, purchase order, goods receipt, material issue, site receipt, use or waste or return. The invoice points to the purchase order. The payment points to the invoice.

**Lines inside documents.** An order for cement and steel is one document with two lines. Every line keeps the ID of the line it came from, so we can follow one material through all documents.

**Balance and history.** Stock is kept twice on purpose: `stockBalances` answers fast, `stockMovements` explains every change. A reconciliation check proves that they agree.

## 8. The complete workflow, with numbers

```mermaid
flowchart TD
  A[1 M3: site asks for 200 bags] --> B[2 M4: is there enough budget?]
  B --> C[3 M2: 80 bags reserved, 120 short]
  C --> D[4 M1: requisition, RFQ, best supplier, order for 120]
  D --> E[5 M2: 120 bags accepted into stock]
  E --> F[6 M2: 200 bags sent to the site]
  F --> G[7 M3: site confirms 200]
  G --> H[8 M3: 185 used, 5 wasted, 10 returned]
  D --> I[9 M4: bill checked and approved]
  I --> J[10 M4: payment]
```

| Step | Result | Money (LKR) |
|---|---|---|
| Opening stock | 80 bags at 1,900 | 152,000 |
| Order and receipt | 120 bags at 1,920 | 230,400 |
| Average price | 200 bags | 382,400 / 200 = 1,912 |
| Site receives 200 | Project is charged | 382,400 |
| Used | 185 bags | 353,720 |
| Wasted | 5 bags | 9,560 |
| Returned | 10 bags | 19,120 goes back |
| **Net project cost** | | **363,280** |
| Bill approved | 120 bags | 230,400 owed |
| Paid 100,000 | | **130,400 still owed** |

**Remember three different figures.** *Cost* is what the project used up. *Invoice* is what the supplier asks for. *Payment* is what was paid. They are different numbers at different times.

**When something goes wrong:** missing deliveries stay "on the way" until the finance manager decides. Wrong records are reversed with a linked record, never edited or deleted.

## 9. Every connection between components

The component that starts an action opens the transaction. Each owner checks and changes only its own data.
All connections are **planned**. Full method descriptions: `design/05_API_CONTRACT.md`, section 5.

### I1 Approve a site request

**Built so far** (pull request 14): all of this connection, tested with the real services in `server/tests/api/siteRequests.test.js`. `BudgetRecords` asks `CostingService.getProjectFigures` and `RequestRecords.getCommitted`. A repeated approval is answered only after permission and places are checked again (D115).

```mermaid
sequenceDiagram
  participant A as SiteRequestActions (M3)
  participant CostingService as CostingService (M4)
  participant BudgetRecords as BudgetRecords (M4)
  participant StockRecords as StockRecords (M2)
  Note over A: open transaction
  A->>CostingService: getExpectedPrice
  CostingService-->>A: result
  A->>BudgetRecords: checkAndHold
  BudgetRecords-->>A: result
  A->>StockRecords: reserve
  StockRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M3, `SiteRequestActions.approve` |
| Who owns the requested data? | M4, M2 |
| Which methods are called? | `CostingService.getExpectedPrice` (M4), `BudgetRecords.checkAndHold` (M4), `StockRecords.reserve` (M2) |
| What is passed? | Project, materials, quantities, extra cost |
| What comes back? | Expected price, available budget, quantity really reserved |
| Which records change? | siteRequests, budgets, stockBalances, reservations |
| Which checks run? | Login, permission. Project scope, other person, inside plan, inside budget |
| What if it fails? | Request stays SUBMITTED. Nothing is reserved |

### I2 Create a requisition from a shortage

```mermaid
sequenceDiagram
  participant A as RequisitionActions (M1)
  participant RequestRecords as RequestRecords (M3)
  Note over A: open transaction
  A->>RequestRecords: getLine
  RequestRecords-->>A: result
  A->>RequestRecords: addRequisitioned
  RequestRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M1, `RequisitionActions.submit` |
| Who owns the requested data? | M3 |
| Which methods are called? | `RequestRecords.getLine` (M3), `RequestRecords.addRequisitioned` (M3) |
| What is passed? | Request line and quantity |
| What comes back? | Open shortage |
| Which records change? | requisitions, siteRequests |
| Which checks run? | Login, permission. Request is approved, quantity <= shortage |
| What if it fails? | Requisition stays a draft |

**Built so far** (pull request 15): all of this connection, with the real services, tested in `server/tests/api/requisitions.test.js`. The warehouse of a site requisition is the supply warehouse of the request (D122).

**Requests for quotation (M1.3, pull request 16)** use no new connection method and change no other module's data. Sending one asks `ProjectRecords.lockActiveSite`, `StockRecords.lockWarehouse` and `MaterialRecords.requireActive` again, inside its transaction. Each change also writes a counter on the requisition, so it cannot pass a cancellation or the closing of the site request (`endClaims` writes the same record).

**Supplier quotations (M1.4, pull request 17)** add no connection method either. Selecting asks `ProjectRecords.lockActiveSite`, `StockRecords.lockWarehouse` and `MaterialRecords.requireActive` inside its transaction. Two shared parts changed: `Money.lessPercent` (M4 guide, 1.3) calculates a discount, and `AuditRedactor` now also removes quotation prices and the typed reason from audit entries for a reader without `procurement.quotation.read` (`server/src/modules/procurement/reports/quotationAuditRule.js`).

**Releasing requisition lines (D153, on `m1/purchase-orders`)** uses no new connection method: it calls `RequestRecords.removeRequisitioned` for what a released line still claims, in the same transaction.

### I3 Issue a purchase order

```mermaid
sequenceDiagram
  participant A as OrderActions (M1)
  participant BudgetRecords as BudgetRecords (M4)
  participant RequestRecords as RequestRecords (M3)
  Note over A: open transaction
  A->>RequestRecords: getCommitted, with the order prices
  RequestRecords-->>A: result
  A->>BudgetRecords: checkAndHold
  BudgetRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M1, `OrderActions.issue` |
| Who owns the requested data? | M4, M3 |
| Which methods are called? | `RequestRecords.getCommitted` (M3), `BudgetRecords.checkAndHold` (M4) |
| What is passed? | Project, order prices of the ordered quantity, extra cost |
| What comes back? | Available budget |
| Which records change? | purchaseOrders, requisitions, budgets |
| Which checks run? | Login, permission. Order is approved, supplier is active, inside budget |
| What if it fails? | Order stays APPROVED |

### I4 Post a goods receipt

```mermaid
sequenceDiagram
  participant A as GoodsReceiptActions (M2)
  participant OrderRecords as OrderRecords (M1)
  participant RequestRecords as RequestRecords (M3)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>OrderRecords: lockForReceipt, addAccepted
  OrderRecords-->>A: result
  A->>RequestRecords: removeRequisitioned
  RequestRecords-->>A: result
  A->>RequestRecords: addReserved
  RequestRecords-->>A: result
  A->>CostingService: record
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| State | Built (pull request 19) |
| Who starts it? | M2, `GoodsReceiptActions.post` |
| Who owns the requested data? | M1, M3, M4 |
| Which methods are called? | `OrderRecords.lockForReceipt`, `addAccepted` (M1), `RequestRecords.getLine` (M3), `RequestRecords.removeRequisitioned` (M3), `RequestRecords.addReserved` (M3), `CostingService.record` (M4) |
| What is passed? | Order line and accepted quantity. To M3: exactly the `released` quantity that M1 gave back. Cost event |
| What comes back? | New accepted total, `released`, open request quantity, cost entry ID |
| Which records change? | goodsReceipts, purchaseOrders, requisitions, siteRequests, stockBalances, stockMovements, reservations, materialCostBalances, costEntries |
| Which checks run? | Login, permission. Warehouse scope, other person, accepted <= outstanding on the order. If `released` is 0, M3 is not changed and all goods become free stock (D58) |
| What if it fails? | Stock, order, allocation and value all stay as before |

### I5 Reverse a goods receipt

```mermaid
sequenceDiagram
  participant A as GoodsReceiptActions (M2)
  participant OrderRecords as OrderRecords (M1)
  participant RequestRecords as RequestRecords (M3)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>OrderRecords: removeAccepted
  OrderRecords-->>A: result
  A->>RequestRecords: removeReserved
  RequestRecords-->>A: result
  A->>RequestRecords: addRequisitioned
  RequestRecords-->>A: result
  A->>CostingService: reverse
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M2, `GoodsReceiptActions.reverse` |
| Who owns the requested data? | M1, M3, M4 |
| Which methods are called? | `OrderRecords.removeAccepted` (M1), `RequestRecords.removeReserved` (M3), `RequestRecords.addRequisitioned` (M3), `CostingService.reverse` (M4) |
| What is passed? | Order line, quantity, the `releasedQuantity` saved on the receipt. To M3: exactly the `restored` quantity |
| What comes back? | New accepted total, `restored`, reversing cost entry |
| Which records change? | Same as I4 |
| Which checks run? | Login, permission. Not billed, other person, reason. The goods must still be there: in the reservation of the request, or in free stock if the request is closed (D58) or the goods were already sent (D158) |
| What if it fails? | Refused with `HAS_DEPENDENT_RECORDS` |

### I6 Dispatch material to a site

```mermaid
sequenceDiagram
  participant A as IssueActions (M2)
  participant RequestRecords as RequestRecords (M3)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>RequestRecords: removeReserved, addDispatched
  RequestRecords-->>A: result
  A->>CostingService: record
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| State | Built and merged (pull request 20) |
| Who starts it? | M2, `IssueActions.dispatch` |
| Who owns the requested data? | M3, M4 (stock is M2's own) |
| Which methods are called? | `ProjectRecords.lockActiveSite`, `RequestRecords.getLine`, `removeReserved`, `addDispatched` (M3), `StockRecords.dispatch` (M2), `CostingService.record` (M4) |
| What is passed? | Request line, warehouse, material, quantity. To M4: from the warehouse to in transit |
| What comes back? | New stock balance and how much of the reservation was used; cost entry ID |
| Which records change? | materialIssues, siteRequests, stockBalances, stockMovements, reservations, materialCostBalances, costEntries |
| Which checks run? | Login, permission, warehouse scope, other person, project not on hold, no more than reserved |
| What if it fails? | Nothing is saved |

### I7 Confirm a delivery at the site

```mermaid
sequenceDiagram
  participant A as SiteReceiptActions (M3)
  participant TransitRecords as TransitRecords (M2)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>TransitRecords: confirmIssue
  TransitRecords-->>A: result
  Note over A: request line and site stock (M3)
  A->>CostingService: record
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| State | Built on `m3/site-receipts`, not merged |
| Who starts it? | M3, `SiteReceiptActions.create` |
| Who owns the requested data? | M2, M4 |
| Which methods are called? | `TransitRecords.getIssue` and `confirmIssue` (M2), `RequestRecords.addReceived`, `SiteStockRecords.receive` (M3), `CostingService.record` (M4) |
| What is passed? | Issue lines with accepted and missing, cost event |
| What comes back? | Discrepancies created, cost entry ID |
| Which records change? | siteReceipts, materialIssues, transitDiscrepancies, siteBalances, siteRequests, materialCostBalances, costEntries |
| Which checks run? | Login, permission, project, site and warehouse scope, issue is dispatched, date (D161), accepted + missing = dispatched, site not closed |
| What if it fails? | Material stays in transit. The project is not charged |

### I8 Decide about missing material

```mermaid
sequenceDiagram
  participant A as DiscrepancyActions (M2)
  participant RequestRecords as RequestRecords (M3)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>RequestRecords: addLost
  RequestRecords-->>A: result
  A->>RequestRecords: addBroughtBack
  RequestRecords-->>A: result
  A->>CostingService: record
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| State | Built on `m3/site-receipts`, not merged |
| Who starts it? | M2, `DiscrepancyActions.decide` |
| Who owns the requested data? | M3, M4 |
| Which methods are called? | `ProjectRecords.lockOpenSite` (M3); a loss: `RequestRecords.addLost` (M3); a return: `addBroughtBack` and `addReserved` (M3), `StockRecords.receive` and `reserve` (M2); both: `CostingService.record` (M4) |
| What is passed? | Request line, quantity, cost event |
| What comes back? | Open request quantity, cost entry ID |
| Which records change? | transitDiscrepancies, siteRequests, stockBalances if found, costEntries |
| Which checks run? | Login, permission, scope. Finance manager who did not dispatch, receive or find the goods; note; site not closed |
| What if it fails? | Discrepancy stays open |

### I9 Record use or waste

```mermaid
sequenceDiagram
  participant A as ConsumptionActions (M3)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>CostingService: record
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M3, `ConsumptionActions.post`, `WasteActions.post` |
| Who owns the requested data? | M4 |
| Which methods are called? | `CostingService.record` (M4) |
| What is passed? | Site, project, material, quantity |
| What comes back? | Cost entry ID |
| Which records change? | consumptions or wastes, siteBalances, materialCostBalances, costEntries |
| Which checks run? | Login, permission. Site scope, enough at the site, date not in the future |
| What if it fails? | Site balance stays as before |

### I10 Return material to the warehouse

```mermaid
sequenceDiagram
  participant A as SiteReturnActions (M3)
  participant CostingService as CostingService (M4)
  participant SiteReturnRecords as SiteReturnRecords (M3)
  Note over A: open transaction
  A->>CostingService: record
  CostingService-->>A: result
  A->>SiteReturnRecords: markReceived
  SiteReturnRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M3, then M2, `SiteReturnActions.dispatch`, `ReturnReceiptActions.post` |
| Who owns the requested data? | M4, M3 |
| Which methods are called? | `CostingService.record` (M4), `SiteReturnRecords.markReceived` (M3) |
| What is passed? | Return, usable, unusable and missing quantity |
| What comes back? | Cost entry ID, return details |
| Which records change? | siteReturns, siteBalances, returnReceipts, stockBalances, stockMovements, costEntries |
| Which checks run? | Login, permission. Scope on both sides, total equals returned quantity |
| What if it fails? | The failed step changes nothing |

### I11 Approve an invoice

```mermaid
sequenceDiagram
  participant A as InvoiceActions (M4)
  participant OrderRecords as OrderRecords (M1)
  Note over A: open transaction
  A->>OrderRecords: getLine
  OrderRecords-->>A: result
  A->>OrderRecords: addBilled
  OrderRecords-->>A: result
  A->>OrderRecords: addBilledDelivery
  OrderRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M4, `InvoiceActions.approve` |
| Who owns the requested data? | M1 |
| Which methods are called? | `OrderRecords.getLine` (M1), `OrderRecords.addBilled` (M1), `OrderRecords.addBilledDelivery` (M1) |
| What is passed? | Order lines, billed quantity, delivery charge |
| What comes back? | Price, accepted and billed totals |
| Which records change? | invoices, purchaseOrders, materialExpenses |
| Which checks run? | Login, permission. Other person, three-way match again, no open dispute. Submitting an invoice runs the same match first and only reads `OrderRecords.getLine` |
| What if it fails? | Invoice stays MATCHED. No debt is created |

### I12 Void an invoice

```mermaid
sequenceDiagram
  participant A as InvoiceActions (M4)
  participant OrderRecords as OrderRecords (M1)
  Note over A: open transaction
  A->>OrderRecords: removeBilled
  OrderRecords-->>A: result
  A->>OrderRecords: removeBilledDelivery
  OrderRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M4, `InvoiceActions.void` |
| Who owns the requested data? | M1 |
| Which methods are called? | `OrderRecords.removeBilled` (M1), `OrderRecords.removeBilledDelivery` (M1) |
| What is passed? | Order lines and quantities |
| What comes back? | New billed totals |
| Which records change? | invoices, purchaseOrders, materialExpenses |
| Which checks run? | Login, permission. No active payment, other person, reason |
| What if it fails? | Invoice stays APPROVED |

### I13 Show the budget position

**Built so far** (pull request 14): cost and commitments. With purchase orders (M1.5, on `m1/purchase-orders`): the unbilled delivery charge counts, and what issued orders still have to deliver for a site request counts at the order price (`OrderRecords.getOrderedPrices`). Goods receipts are not built (F070). The figures go only to roles with `finance.cost.read`.

```mermaid
sequenceDiagram
  participant A as BudgetRecords (M4)
  participant RequestRecords as RequestRecords (M3)
  participant OrderRecords as OrderRecords (M1)
  A->>RequestRecords: getCommitted
  RequestRecords-->>A: result
  A->>OrderRecords: getUnbilledDelivery
  OrderRecords-->>A: result
```

| Question | Answer |
|---|---|
| Who starts it? | M4, `BudgetRecords` |
| Who owns the requested data? | M3, M1 |
| Which methods are called? | `RequestRecords.getCommitted` (M3), `OrderRecords.getUnbilledDelivery` (M1) |
| What is passed? | Project |
| What comes back? | Commitments in cents |
| Which records change? | None. Read only |
| Which checks run? | Login, permission. Project scope |
| What if it fails? | An error is shown, no partial figure |

### I14 Show replenishment suggestions

```mermaid
sequenceDiagram
  participant A as InventoryReports (M2)
  participant OrderRecords as OrderRecords (M1)
  participant RequisitionRecords as RequisitionRecords (M1)
  A->>OrderRecords: getOpenRefill
  OrderRecords-->>A: result
  A->>RequisitionRecords: getUnorderedRefill
  RequisitionRecords-->>A: result
```

| Question | Answer |
|---|---|
| Who starts it? | M2, `InventoryReports` |
| Who owns the requested data? | M1 |
| Which methods are called? | `OrderRecords.getOpenRefill` (M1), `RequisitionRecords.getUnorderedRefill` (M1) |
| What is passed? | Warehouse and material |
| What comes back? | Quantities on the way |
| Which records change? | None. Read only |
| Which checks run? | Login, permission. Warehouse scope |
| What if it fails? | An error is shown, no partial suggestion |

### I15 Check a material before using it

```mermaid
sequenceDiagram
  participant A as Form (M1)
  participant MaterialRecords as MaterialRecords (M2)
  A->>MaterialRecords: requireActive
  MaterialRecords-->>A: result
  A->>MaterialRecords: get
  MaterialRecords-->>A: result
```

| Question | Answer |
|---|---|
| Who starts it? | M1, M3 and M4, Any form that uses materials |
| Who owns the requested data? | M2 |
| Which methods are called? | `MaterialRecords.requireActive` (M2), `MaterialRecords.get` (M2) |
| What is passed? | Material ID |
| What comes back? | Code, name, unit, decimals |
| Which records change? | None. Read only |
| Which checks run? | Login, permission. Material exists. For new work it must also be active (D61) |
| What if it fails? | The form shows which line is wrong |

### I16 Transfer, count or post opening stock

```mermaid
sequenceDiagram
  participant A as WarehouseTransferActions (M2)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>CostingService: record
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M2, `WarehouseTransferActions`, `StockAdjustmentActions`, `WarehouseActions` |
| Who owns the requested data? | M4 |
| Which methods are called? | `CostingService.record` (M4) |
| What is passed? | Locations, material, quantity |
| What comes back? | Cost entry ID |
| Which records change? | stockBalances, stockMovements, materialCostBalances, costEntries |
| Which checks run? | Login, permission. Warehouse scope, enough available stock |
| What if it fails? | Stock stays as before |

### I17 Reject a requisition, or cancel an approved one

```mermaid
sequenceDiagram
  participant A as RequisitionActions (M1)
  participant RequestRecords as RequestRecords (M3)
  Note over A: open transaction
  A->>RequestRecords: removeRequisitioned
  RequestRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M1, `RequisitionActions.reject`, `RequisitionActions.cancel` |
| Who owns the requested data? | M3 |
| Which methods are called? | `RequestRecords.removeRequisitioned` (M3) |
| What is passed? | Request line and the claimed quantity |
| What comes back? | Open shortage, higher again |
| Which records change? | requisitions, siteRequests |
| Which checks run? | Login, permission. Status, reason, nothing ordered yet. To reject: other person. If the request was closed, nothing is released (D58) |
| What if it fails? | Requisition and request stay as before |

**Built so far** (pull request 15): this connection. There are no orders yet, so nothing can be ordered already. A requisition with an open request for quotation cannot be cancelled (D128).

### I18 Close a site request

**Built so far**: release of stock and plan quantity (pull request 14) and `endClaims` (pull request 15). Closing a **site** now refuses while a request of it is unfinished (F059).

```mermaid
sequenceDiagram
  participant A as SiteRequestActions (M3)
  participant RequisitionRecords as RequisitionRecords (M1)
  participant StockRecords as StockRecords (M2)
  Note over A: open transaction
  A->>RequisitionRecords: endClaims
  RequisitionRecords-->>A: result
  A->>StockRecords: release
  StockRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M3, `SiteRequestActions.close` |
| Who owns the requested data? | M1, M2 |
| Which methods are called? | `RequisitionRecords.endClaims` (M1), `StockRecords.release` (M2) |
| What is passed? | Request lines |
| What comes back? | The allocation that ended for each line, new reservation of zero |
| Which records change? | siteRequests, requisitions, reservations, stockBalances, materialPlans |
| Which checks run? | Login, permission. Project scope, status, reason. Issued orders stay open and are not changed (D58) |
| What if it fails? | Request stays open, stock stays reserved, allocation stays active |

### I19 Close an order short

```mermaid
sequenceDiagram
  participant A as PurchaseOrderActions (M1)
  participant RequestRecords as RequestRecords (M3)
  Note over A: open transaction
  A->>RequestRecords: removeRequisitioned
  RequestRecords-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M1, `PurchaseOrderActions.closeShort` |
| Who owns the requested data? | M3 |
| Which methods are called? | `RequestRecords.removeRequisitioned` (M3) |
| What is passed? | Request line and the quantity that never arrived |
| What comes back? | Open shortage, higher again |
| Which records change? | purchaseOrders, requisitions, siteRequests |
| Which checks run? | Login, permission. Procurement manager, status, reason, something is still outstanding. If the request was closed, nothing is released (D58) |
| What if it fails? | Order stays open |

### I20 Reverse a dispatch, delivery, transfer, use, return or decision

```mermaid
sequenceDiagram
  participant A as MaterialIssueActions (M2)
  participant RequestRecords as RequestRecords (M3)
  participant TransitRecords as TransitRecords (M2)
  participant SiteReturnRecords as SiteReturnRecords (M3)
  participant CostingService as CostingService (M4)
  Note over A: open transaction
  A->>RequestRecords: removeDispatched
  RequestRecords-->>A: result
  A->>TransitRecords: undoConfirm
  TransitRecords-->>A: result
  A->>SiteReturnRecords: undoReceived
  SiteReturnRecords-->>A: result
  A->>RequestRecords: removeLost
  RequestRecords-->>A: result
  A->>RequestRecords: removeBroughtBack
  RequestRecords-->>A: result
  A->>CostingService: reverse
  CostingService-->>A: result
  Note over A: write audit log, commit
```

| Question | Answer |
|---|---|
| Who starts it? | M2 and M3, `MaterialIssueActions.reverse`, `SiteReceiptActions.reverse`, `ConsumptionActions.reverse`, `WasteActions.reverse`, `SiteReturnActions.reverse`, `ReturnReceiptActions.reverse`, `WarehouseTransferActions.reverse`, `DiscrepancyActions.reverse`. Built so far: the material issue, the site receipt and an authorized loss |
| Who owns the requested data? | M2, M3, M4 |
| Which methods are called? | `RequestRecords.removeDispatched` (M3), `TransitRecords.undoConfirm` (M2), `SiteReturnRecords.undoReceived` (M3), `RequestRecords.removeLost` (M3), `RequestRecords.removeBroughtBack` (M3), `CostingService.reverse` (M4) |
| What is passed? | The original record and its quantities. Each action calls only the methods it needs, and always `CostingService.reverse` |
| What comes back? | New open quantity, reversing cost entry ID |
| Which records change? | The same records as the original action |
| Which checks run? | Login, permission. Other person, reason, not reversed before, no later record depends on it. Refused when the site is closed (D58), unless it is open for correction (D59) |
| What if it fails? | Everything stays as it was before the reversal |

### I21 Check a warehouse or project before using it

```mermaid
sequenceDiagram
  participant A as Form (M1)
  participant StockRecords as StockRecords (M2)
  participant ProjectRecords as ProjectRecords (M3)
  A->>StockRecords: requireActiveWarehouse
  StockRecords-->>A: result
  A->>ProjectRecords: requireActiveProject
  ProjectRecords-->>A: result
```

| Question | Answer |
|---|---|
| Who starts it? | M1, M3 and M4, Any form that names a warehouse or project |
| Who owns the requested data? | M2, M3 |
| Which methods are called? | `StockRecords.requireActiveWarehouse` (M2), `ProjectRecords.requireActiveProject` (M3) |
| What is passed? | Warehouse or project ID |
| What comes back? | Code and name |
| Which records change? | None. Read only |
| Which checks run? | Login, permission. User scope first, then: exists. For new work it must also be active and not on hold (D61, D62) |
| What if it fails? | The form shows which field is wrong |

### I22 Show supplier performance

```mermaid
sequenceDiagram
  participant A as ProcurementReports (M1)
  participant StockRecords as StockRecords (M2)
  A->>StockRecords: getReceiptFacts
  StockRecords-->>A: result
```

| Question | Answer |
|---|---|
| Who starts it? | M1, `ProcurementReports` |
| Who owns the requested data? | M2 |
| Which methods are called? | `StockRecords.getReceiptFacts` (M2) |
| What is passed? | IDs of the completed orders of this supplier |
| What comes back? | Received dates, accepted and rejected quantity. No prices |
| Which records change? | None. Read only |
| Which checks run? | Login, permission. `procurement.supplier.read` |
| What if it fails? | An error is shown, no partial rate |

### I23 Run the reconciliation check

```mermaid
sequenceDiagram
  participant A as FinanceReports (M4)
  participant OrderRecords as OrderRecords (M1)
  participant RequisitionRecords as RequisitionRecords (M1)
  participant StockRecords as StockRecords (M2)
  participant TransitRecords as TransitRecords (M2)
  participant RequestRecords as RequestRecords (M3)
  participant SiteStockRecords as SiteStockRecords (M3)
  A->>OrderRecords: getCheckFigures
  OrderRecords-->>A: result
  A->>RequisitionRecords: getCheckFigures
  RequisitionRecords-->>A: result
  A->>StockRecords: getCheckFigures
  StockRecords-->>A: result
  A->>TransitRecords: getCheckFigures
  TransitRecords-->>A: result
  A->>RequestRecords: getCheckFigures
  RequestRecords-->>A: result
  A->>SiteStockRecords: getCheckFigures
  SiteStockRecords-->>A: result
```

| Question | Answer |
|---|---|
| Who starts it? | M4, `FinanceReports` |
| Who owns the requested data? | M1, M2, M3 |
| Which methods are called? | `OrderRecords.getCheckFigures` (M1), `RequisitionRecords.getCheckFigures` (M1), `StockRecords.getCheckFigures` (M2), `TransitRecords.getCheckFigures` (M2), `RequestRecords.getCheckFigures` (M3), `SiteStockRecords.getCheckFigures` (M3) |
| What is passed? | Nothing |
| What comes back? | Totals by location, material and line |
| Which records change? | None. Read only |
| Which checks run? | Login, permission. `finance.reconciliation.run` |
| What if it fails? | An error is shown, no partial result |

### I24 List what waits for my approval

```mermaid
sequenceDiagram
  participant A as ApprovalList (M1)
  participant ProcurementApprovals as ProcurementApprovals (M1)
  participant InventoryApprovals as InventoryApprovals (M2)
  participant SiteApprovals as SiteApprovals (M3)
  participant FinanceApprovals as FinanceApprovals (M4)
  A->>ProcurementApprovals: getWaitingApprovals
  ProcurementApprovals-->>A: result
  A->>InventoryApprovals: getWaitingApprovals
  InventoryApprovals-->>A: result
  A->>SiteApprovals: getWaitingApprovals
  SiteApprovals-->>A: result
  A->>FinanceApprovals: getWaitingApprovals
  FinanceApprovals-->>A: result
```

| Question | Answer |
|---|---|
| Who starts it? | M1, `ApprovalList` |
| Who owns the requested data? | M1, M2, M3, M4 |
| Which methods are called? | `ProcurementApprovals.getWaitingApprovals` (M1), `InventoryApprovals.getWaitingApprovals` (M2), `SiteApprovals.getWaitingApprovals` (M3), `FinanceApprovals.getWaitingApprovals` (M4) |
| What is passed? | The logged-in user |
| What comes back? | Type, number, date and link |
| Which records change? | None. Read only |
| Which checks run? | Login, permission. Each owner checks permission, scope and "not prepared by the same person" |
| What if it fails? | An error is shown, no partial list |

## 10. Shared services

| Service | Built by | Simple meaning |
|---|---|---|
| `TransactionRunner` | M4 | "All or nothing" |
| `AuditService` | M1 | Diary: who did what and when |
| `ScopeService` | M1 | Is this project, site or warehouse yours? And does the role that gives a permission cover it (`allows`, D121)? |
| `NumberService` | M2 | Next document number, for example GRN-2026-0007 |
| `Quantity` | M2 | Exact quantities. 1.5 is stored as 1500 thousandths |
| `Money` | M4 | Exact money. LKR 1,920.00 is stored as 192000 cents |
| Error classes and error handler | M3 | One clear answer for every problem |
| PDF and CSV exports | M2 | The same data in two file types |
| Screen components | M3 | Tables, forms, badges, dialogs |

**Why whole numbers?** In JavaScript, `0.1 + 0.2` gives `0.30000000000000004`. With money that is not acceptable.

## 11. Login, roles and permissions

```mermaid
flowchart LR
  A[Request] --> B{Logged in?} -->|yes| C{Permission?} -->|yes| D{Your project, site or warehouse?} -->|yes| E{Different person?} -->|yes| F[Action]
  B -->|no| X1[401]
  C -->|no| X2[403]
  D -->|no| X3[404]
  E -->|no| X4[403]
```

- **Authentication** (who are you?): email and password. The password is stored only as an Argon2id hash. The browser keeps a session cookie that scripts cannot read.
- **Authorization** (what may you do?): role, permission and scope.
- **Separation of duties:** nobody approves their own work, even with two roles.

| Role | Sees |
|---|---|
| Procurement officer, procurement manager | All purchasing |
| Storekeeper, warehouse manager | Assigned warehouses |
| Site engineer | Assigned sites |
| Project manager | Assigned projects and their sites. Enters an estimated price for a material never bought before (D54) |
| Finance officer, finance manager | Finance data of all projects |
| Administrator | Users. Creates projects and warehouses, and assigns people (D53) |
| Owner / auditor | Everything, read only |

Reversing a posted record needs another person, so the company needs at least two warehouse managers and two finance managers (D52).

| Attack | Our protection |
|---|---|
| Guessing passwords | Login limit and temporary lock |
| Another website sends a request in your name (CSRF) | Secret token with every change |
| Script typed into a text field (XSS) | React shows text as text, plus security headers |
| Changing the ID in the address | Scope check, answer 404 |
| Changing the price in the browser | The server uses its own price |
| Clicking "Pay" twice | Key that stops repeats |

**What exists now (steps F10, F8, F9):** Implemented (pull request 6) and Tested. The explanation with file names is in the M1 guide, 1.2 to 1.4. Order on the server (`server/src/app.js`, `createApp`, line 62): request ID, security headers, size limit, session, origin check; then for each route: logged in, CSRF token, temporary password, permission, validation. The route's code calls the scope check, because only it knows the record. A role is limited only for the kinds of place it is assigned to, and every place of a record is checked (D76).

Details: `design/03_PERMISSIONS.md` and `SECURITY_PLAN.md`.

## 12. OOP in this project

| Concept | Simple meaning | Where (planned) |
|---|---|---|
| **Class and object** | A plan, and a thing made from it | `StockRecords` is a class. `container.js` creates one object |
| **Encapsulation** | Data is changed only through safe methods | Stock changes only through `StockRecords` |
| **Abstraction** | Use it without knowing the inside | M2 calls `CostingService.record` and does not know the average formula |
| **Inheritance** | A special kind of something | `ConflictError` is a special `AppError` |
| **Polymorphism** | Same call, different behaviour | `PdfExporter` and `CsvExporter` both have `export()` |
| **Dependency injection** | Helpers are given from outside | Services receive others in the constructor, so tests can use fakes |
| **Single responsibility** | One job for each class | A controller has no business rules |

Not everything is a class. Pure calculations and React components are functions, because they keep no protected data.

## 13. Errors

1. A service finds a problem and throws a typed error, for example `ConflictError` with the code `INSUFFICIENT_STOCK`.
2. The transaction is cancelled.
3. The central error handler creates the answer.
4. The website shows a clear message, next to the field if possible.

| Class | HTTP | Example |
|---|---|---|
| `ValidationError` | 422 | Quantity is empty |
| `ForbiddenError` | 403 | You created this order, so you cannot approve it |
| `NotFoundError` | 404 | Not found, or not yours |
| `ConflictError` | 409 | Only 20 bags are left on this order |
| Anything else | 500 | "Something went wrong..." with "Error reference: ..." (the request ID). No technical details are shown. Only this error shows the ID on screen (D80) |

**What exists now (step F4):** Implemented and Tested (pull request 4). The handler also uses 400 (broken JSON), 413 (body over 100 kB), 401 and 429. Every answer has `code`, `message`, `fieldErrors` and `requestId`. Details: M3 guide, section 1.1.

## 14. Transactions, atomicity and two users at once

- **Transaction:** a group of changes treated as one.
- **Atomicity:** all of them happen, or none.
- **Rollback:** cancelling a started group.
- **Concurrency:** several people work at the same moment.
- **Consistency:** the rules are true before and after.

**Example.** Posting a goods receipt changes the order, the stock and the value. If the value fails, the other two are cancelled as well. Otherwise we would have stock without a value. The failed attempt is written to the audit log *separately*, so there is still evidence.

| Problem | Protection |
|---|---|
| Two people send the last bag | Stock changes only if enough is available at that moment |
| Two people edit one record | The `version` number. The second gets 409 |
| Same button pressed twice | Status check inside the transaction. Actions that change stock, cost, debt or payments also need an `Idempotency-Key`. No second effect and no second audit entry |
| Two orders use the last budget | Every check changes the budget's `checkNumber`, so the database notices the conflict and repeats one |

MongoDB supports transactions only as a **replica set**. That is why the server refuses to start with any other database.

**What exists now (steps F5 to F7):** Implemented (pull request 5) and tested. `TransactionRunner.run` (M4 guide, 1.2) is the one way to run a transaction. `Quantity` (M2 guide, 1.2) and `Money` (M4 guide, 1.3) are the only places that calculate quantities and money, in whole thousandths and cents, on the server and in the browser.

**Steps F11 and F12:** Implemented (pull request 7) and Tested. Document numbers (M2 guide, 1.3) are taken before a transaction. Repeat protection (M4 guide, 1.4) saves the `Idempotency-Key` in the same transaction as the effect.

## 15. GitHub workflow

```mermaid
flowchart LR
  A[Update main] --> B[Own branch m2/goods-receipt] --> C[Code, tests, guide] --> D[Pull request] --> E[Automatic checks] --> F[Review by the owner<br/>for now: the one developer, D69] --> G[Merge]
```

- `main` always works. Nobody pushes to it directly.
- **Branch:** your own copy to work in. **Commit:** a saved step. **Pull request:** "please check my work".
- Everyone uses their own GitHub account, so contributions are visible.
- A pull request is not finished without its tests **and its guide update**.

### Automatic checks and reviews (step F1)

**State:** Implemented, merged in pull request 1. Both jobs of `checks.yml` passed on `main`. The files have no automatic test of their own. **CI** means checks that GitHub runs on its own computer for each pull request.

| File | What it does |
|---|---|
| `.github/workflows/checks.yml` | `npm ci`, lint, tests, build, `npm audit` (fails for high or critical), and a `gitleaks` search for secrets in the whole history. It may only read the code |
| `.github/pull_request_template.md` | Asks about the guide, the tests, who did the work and AI help |
| `.github/CODEOWNERS` | Who reviews which folder. One account for now (D69) |
| `.claude/settings.json` | Stops Claude Code from reading `.env` files (not `.env.example`) and from editing `docs/reference/` |
| `.claude/rules/` | One short rule file for each module owner |

`main` is protected on GitHub: changes only through a pull request, both checks must pass, no force push and no deletion, also for the administrator. No approval is required while one person develops (D69).

### Secret scan before each push

**State:** Implemented (pull request 2).

A **pre-push hook** is a script that Git runs on your laptop before it uploads. `.githooks/pre-push` runs `gitleaks` over the whole history. If it finds a possible secret, or if `gitleaks` is missing, nothing is uploaded.

Switch it on once on each laptop, in the project folder:

```bash
winget install --id Gitleaks.Gitleaks --exact --version 8.30.1
git config core.hooksPath .githooks
```

Then close and reopen VS Code, so that the terminal can find `gitleaks`.

**Tested by hand** on one Windows laptop, in a temporary repository with a made-up key: the push was stopped, also after the file was deleted in a newer commit, and also when `gitleaks` was missing.

**Limits.** It does not find every ordinary password. `git push --no-verify` skips it. The scan on GitHub stays the real guard, but it runs after the upload.

## 16. Install and run

**State:** Implemented (step F16, first version) and tried on **one** Windows laptop. **It will be completed, and tested on a second laptop before the members use it, after the whole system is finished.** There are no business features or demo data yet: you can log in and see your own account.

All commands are for PowerShell, in the project folder.

### 1. Programs you need

| Program | Why | Check |
|---|---|---|
| Node.js 22 (22.13 or newer) or 24 | Runs the server and the website | `node --version` |
| Docker Desktop, started | Runs the database | `docker --version` |
| Git | Only to clone. Not needed with the ZIP | `git --version` |
| Google Chrome and Microsoft Edge | Only for the browser tests | |

### 2. Get the code

Choose one:

- **Clone:** `git clone https://github.com/Sashorinth26/ConstructFlow.git`, then `cd ConstructFlow`.
- **ZIP:** on the GitHub page press **Code**, then **Download ZIP**. Unpack it, and open PowerShell in the unpacked folder (the one that holds `package.json`). A ZIP has no history: you cannot send changes back with it.

### 3. Set up, once

```powershell
npm ci                          # install exactly the listed packages
Copy-Item .env.example .env     # your settings; never commit .env
docker compose up -d --wait     # start your own database
npm run create-admin            # asks name, email and a password twice
```

A copy of `.env.example` works without changes. It holds no password.

### 4. Start

```powershell
npm run dev                     # server and website; Ctrl+C stops both
```

Open `http://localhost:5173`. Write `localhost`, not `127.0.0.1`: the server accepts changes only from the address in `APP_ORIGIN`. Next time only Docker Desktop, `docker compose up -d --wait` and `npm run dev` are needed. `docker compose down` stops the database and keeps the data. The database is for development only: no password, reachable from this computer only.

### 5. Tests

```powershell
npm run lint          # code rules, also the borders between modules
npm run docs:check    # the guides name only things that exist
npm test              # automatic tests; Docker must run
npm run test:e2e      # browser tests; Docker, Chrome and Edge
```

The tests make their own throw-away databases and never touch yours.

### 6. Common problems on Windows

| What you see | What to do |
|---|---|
| "Some records have the same name" | Two materials or two warehouses have one name (D89). The message gives their codes. Rename one with the command below, then `npm run dev` again |
| `npm.ps1 cannot be loaded because running scripts is disabled` | Type `npm.cmd` instead of `npm` |
| `failed to connect to the docker API` or `Cannot connect to the Docker daemon` | Start Docker Desktop and wait until it says it is running |
| `ports are not available` for 27017 | Another MongoDB uses the port. Stop it (Windows "Services", MongoDB) |
| `Cannot connect to the database` | `docker compose up -d --wait` |
| `APP_ORIGIN is missing` or `Wrong settings` | Copy `.env.example` to `.env` again |
| `Port 5173 is already in use`, or the port in PORT is used | Is `npm run dev` still running in another window? Stop it there |
| "This request did not come from the application" | Open the exact address in `APP_ORIGIN` |
| `create-admin` says an administrator already exists | Log in with it. There is only one first administrator |
| `EPERM` or `EBUSY` during `npm ci` | Close `npm run dev` and VS Code, then try again. Do not keep the folder inside OneDrive |
| The browser tests say a browser is not found | Install Google Chrome. Edge comes with Windows |

To rename a record when the server does not start because of equal names, change the code and the new name in this command. It changes the database directly, so no history entry is made: use it only for this.

```powershell
docker exec constructflow-mongo-1 mongosh constructflow --quiet --eval "db.warehouses.updateOne({ code: 'WH-0002' }, { `$set: { name: 'North yard 2' } })"
```

For a material, write `db.materials` instead of `db.warehouses`.

## 17. Testing

| Kind | Checks | Example |
|---|---|---|
| Unit | One calculation | Supplier score is 98.7 |
| Contract | Fake and real service behave the same | `StockRecords` refuses 11 of 10 |
| API | Permission, input, answer | Site engineer cannot approve an invoice: 403 |
| Concurrency | Two at once | Two issues of 8 from 10: one fails |
| Flow | All four modules | Request to payment, final cost 363,280 |
| End to end | Real browser | Log in and post a receipt |

**Browser tests** (step F13): `npm run test:e2e` starts a throw-away database, the server and the website, and uses the Google Chrome and Microsoft Edge already installed. It downloads no browser. They also run on GitHub.

**`npm test` needs Docker Desktop running**, because the server start tests use real throw-away databases. A good test prepares data, does one thing and checks the result. The plan is in `design/07_TEST_PLAN.md`. **Run so far:** more than 700 automatic tests (borders, helpers, contracts, IC1, server and website) and 14 browser tests in Chrome and Edge. On Windows 2 signal tests are skipped. **The business tests so far cover materials, warehouses and users only.**

## 18. Demonstration of the whole system, about 12 minutes

*Possible after IC5. Each member presents their own part.*

| Step | Member | Show |
|---|---|---|
| 1 | M3 | Create and approve a request for 200 bags |
| 2 | M2 | 80 reserved, 120 short |
| 3 | M1 | Compare three suppliers, issue the order |
| 4 | M2 | Post the receipt, send 200 to the site |
| 5 | M3 | Confirm, use 185, waste 5, return 10 |
| 6 | M4 | Bill for 121 is blocked, 120 is approved |
| 7 | M4 | Pay 100,000. Project cost 363,280, unpaid 130,400 |
| 8 | All | One blocked action each: wrong role, not enough stock, own approval, overpayment |

Prepare: fresh demo data, two browsers with different users, a local copy in case the internet fails.

## 19. Viva preparation

Every member must be able to answer these, not only questions about their own component.

<details><summary>What is ConstructFlow in one sentence?</summary>

It follows construction material from the site request to purchase, storage, use and payment, and prevents mistakes at each step.

</details>

<details><summary>What does each component do?</summary>

Procurement buys, inventory stores, site planning uses, and finance pays and calculates cost.

</details>

<details><summary>Why MongoDB and not a table database?</summary>

An order and its lines are naturally one document, and the MERN stack is our module choice. We use transactions where several documents must change together. A relational database would also be a valid choice.

</details>

<details><summary>Why a modular monolith?</summary>

Clear ownership without the difficulty of several servers. One transaction can protect all modules.

</details>

<details><summary>Follow one click from screen to database.</summary>

React, API call, login and permission checks, validation, controller, action service, record services, model, MongoDB, and the answer back.

</details>

<details><summary>What happens when finance fails during a goods receipt?</summary>

Everything is cancelled, including stock. The failed attempt is logged separately.

</details>

<details><summary>How do four people work without waiting?</summary>

We agree the service contracts first and use fakes. Real services must pass the same tests and replace the fakes by week 4.

</details>

<details><summary>What are the limits of your system?</summary>

One company, one currency, no bank transfers, no full accounting. Costs are estimates by weighted average.

</details>

<details><summary>How did you use AI tools?</summary>

Answer honestly and follow the university rules. Show that you can explain and change the code yourself.

</details>

## 20. Word list

| Word | Meaning |
|---|---|
| API | The set of addresses the server offers |
| Middleware | A check that runs before the controller |
| Requisition | Internal wish to buy |
| RFQ | Request for quotation: asking suppliers for prices |
| PO | Purchase order: the official order |
| GRN | Goods received note: what was delivered and accepted |
| Reservation | Stock promised to a request |
| Commitment | Money already promised, but not yet a cost |
| Variance | Difference between plan and reality |
| Idempotent | Doing it twice has the same effect as once |
| Seed data | Prepared example data |

## 21. Progress board

Update this table when a feature changes state. Details are in the member guides.

| Group | Planned | Implemented | Tested |
|---|---|---|---|
| M1.1 Suppliers | Yes | Yes, without performance | Yes, the built part |
| M1.2 Requisitions | Yes | Yes, without ordering | Yes, automated |
| M1.3 RFQs | Yes | Yes (pull request 16) | Yes, automated |
| M1.4 Quotations | Yes | Yes (pull request 17) | Yes, automated |
| M1.5 Purchase orders | Yes | Yes (pull request 18) | Yes, automated |
| M1.6 Supplier evaluations | Yes | No | No |
| M2.1 Materials | Yes | Yes | Yes |
| M2.2 Warehouses and stock levels | Yes | Yes | Yes |
| M2.3 Goods receipts | Yes | Yes (pull request 19) | Yes, automated |
| M2.4 Material issues | Yes | Issues: yes (pull request 20). Missing deliveries: no (on `m3/site-receipts`, not merged) | Issues: yes. Missing deliveries: partly, not every check has run since the last change |
| M2.5 Warehouse transfers | Yes | No | No |
| M2.6 Stock adjustments | Yes | No | No |
| M2.7 Return receipts | Yes | No | No |
| M3.1 Projects and sites | Yes | Yes, except the site-closing checks | Yes, except the site-closing checks |
| M3.2 Material plans | Yes | No | No |
| M3.3 Site requests | Yes | No | No |
| M3.4 Site receipts | Yes | No (on `m3/site-receipts`, not merged) | Partly: not every check has run since the last change (2026-12-30) |
| M3.5 Consumption | Yes | No | No |
| M3.6 Waste | Yes | No | No |
| M3.7 Site returns | Yes | No | No |
| M4.1 Budgets and overrides | Yes | Budgets: yes. Overrides: no | Budgets: yes |
| M4.2 Invoices | Yes | No | No |
| M4.3 Invoice disputes | Yes | No | No |
| M4.4 Payments | Yes | No | No |
| M4.5 Material expenses | Yes | No | No |
| M4.6 Budget revisions | Yes | No | No |

## 22. Changes to this guide

| Date | Change |
|---|---|
| 2026-12-25 | First version, from the design. Everything is planned |
| 2026-12-25 | Steps F5 to F7: transactions, quantities, money (14, 17) |
| 2026-12-25 | Steps F10, F8, F9: audit, login, permission and scope (11, 16, 17) |
| 2026-12-25 | Steps F11, F12: document numbers, repeat protection (14, 17) |
| 2026-12-25 | Steps F2 to F4: database, server start, errors (13, 16, 17) |
| 2026-12-25 | Step F1: module borders (4.1), automatic checks (15), commands (16), first test results (17) |
| 2026-12-26 | Step F13: website, one development address, install and run, browser tests (6, 16, 17) |
| 2026-12-26 | The request ID is shown only for an unexpected error (13, D80) |
| 2026-12-26 | Steps F037, F14 to F16 and checkpoint IC1 (4.2, 16, 17) |
| 2026-12-26 | Materials, warehouses, users page (1, 17, 21) |
| 2026-12-26 | Unique names, and what to do if the start names two equal ones (16) |
| 2026-12-26 | Projects and sites (1, 21) |
| 2026-12-26 | Suppliers, opening stock, stock value (1, 21) |
| 2026-12-26 | Project budgets (1, 21) |
| 2026-12-26 | Two shared security rules (D112, D113), below |

**Two shared security rules.** (1) A submit or a decision sends the version the person was looking at, so nobody approves something that changed meanwhile (D112). (2) The audit log shows amounts only to who may read that record, using the same scope rules as everywhere else (D113).

| Step | Code | What happens |
|---|---|---|
| Version check | `apply`, `server/src/common/auth/statusChange.js:58` | After the status, before "another person" |
| Amounts removed from the answer | `forReader`, `server/src/common/audit/AuditRedactor.js:56` | A module gives a rule: permission, fields to keep, place of the record |
| 2026-12-26 | Repeated requests check access again before a saved answer is given (D115, M4 guide, 1.4) |
| 2026-12-29 | I6 as built (M2.4, on `m2/material-issues`); I5: when reserved goods were already sent, the rest comes from free stock (D158); free stock can be reserved for a request (D159) |
| 2026-12-30 | I7 and I8 as built (M3.4 site receipts and missing deliveries, on `m3/site-receipts`): one transaction across stock, request, site stock and cost; D161 to D166 |
| 2026-12-30 | I8: a reversed loss is found again only if the warehouse had confirmed the goods; a return to stock needs that confirmation (D167) |
