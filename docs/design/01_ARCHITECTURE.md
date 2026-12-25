# System architecture

**Status: APPROVED by the user, 2026-12-25 (D43 to D50, with conditions in `DECISIONS.md`).** Folder details are in `10_REPOSITORY_STRUCTURE.md`, which wins if the two differ.
The diagrams as ready pictures: `architecture_diagrams.html` (open in a browser).
Assumptions are marked (A1), (A2) and listed in section 14.

## 1. Options and recommendations

### D43 Architectural pattern

| Option | Advantages | Disadvantages |
|---|---|---|
| Simple layered app, no modules | Fastest start | Four members edit the same files. Ownership is unclear in the viva |
| **Modular monolith** | Clear ownership, one transaction across modules, one thing to run | Needs discipline: modules must not touch each other's data |
| Microservices | Fully separate parts | No simple shared transaction, four deployments, network failures. A receipt that changes stock, order and cost becomes very hard |

**Recommended: modular monolith.** Safe saving across modules is your most important rule, and only a single server keeps it simple.

### D44 Database

| Option | Advantages | Disadvantages |
|---|---|---|
| **MongoDB, one database** | Your chosen MERN stack. Lines fit naturally inside a document. Supports transactions | No foreign keys, so services must check every reference |
| PostgreSQL | Foreign keys and strong rules for money and stock | Leaves MERN. New tools for the team |
| One database per module | Strong separation | Same problems as microservices |

**Recommended: MongoDB, one database.** To be honest, a relational database also suits this kind of data very well, and an examiner may ask about it. Your answer: the team knows MERN, and we cover the weakness with transactions, unique indexes, reference checks and the reconciliation check.

### D45 Repository

| Option | Advantages | Disadvantages |
|---|---|---|
| **One repository** | One pull request can change API and screen together. One history as evidence | Needs folder ownership |
| Separate frontend and backend repositories | Clear split | Every feature needs two matching pull requests |
| One repository per member | Looks individual | Integration happens late, which you asked to avoid |

**Recommended: one repository** with `client/`, `server/` and a small `shared/`. The shared folder holds only status names, permission names, validation schemas and the quantity and money helpers, so both sides follow one version.

### D46 Frontend

| Option | Advantages | Disadvantages |
|---|---|---|
| **React single-page app with Vite** | Simple, fits MERN, no search-engine needs behind a login | First load is slightly slower |
| Next.js | Server rendering, built-in routing | Two servers' worth of ideas. No benefit for an internal system |

For server data, **TanStack Query** is recommended over Redux: most state here is data from the API, not local state. Forms use React Hook Form with the shared Zod schemas. Charts use Recharts.

### D47 Communication between modules

| Option | Advantages | Disadvantages |
|---|---|---|
| **Direct service calls** | Same transaction, easy to follow and test | Modules must agree contracts |
| HTTP calls between modules | Looks separate | No shared transaction, slower |
| Events or message queue | Loose connection | Stock and cost can disagree for a while. Harder to explain |

**Recommended: direct service calls** through agreed contracts.

### D48 Git workflow

| Option | Advantages | Disadvantages |
|---|---|---|
| **One `main` with short feature branches** | Simple, integrates early | `main` must always work |
| GitFlow (`main`, `develop`, `release`) | Suits planned releases | Too many branches for four people |
| One long branch per member | Independent | Very hard to merge at the end |

### D49 Testing tools

| Option | Advantages | Disadvantages |
|---|---|---|
| **Vitest, Supertest, real MongoDB in Docker, a few Playwright tests** | One test tool for both sides. Real transactions | Docker must be running |
| Jest instead of Vitest | Very well known | Extra setup with Vite and modern modules |
| In-memory or fake database only | Fast | Cannot prove simultaneous users properly |

### D50 Deployment

| Option | Advantages | Disadvantages |
|---|---|---|
| **One container serves website and API, with MongoDB Atlas** | One address, so secure cookies work simply | Website and API are released together |
| Website and API on two hosts | Scales separately | Cookie and cross-site settings are harder and riskier |
| Laptop only | No internet needed | No public link |

**Recommended: one container**, plus a tested laptop copy as backup for the viva. Choose the host in Phase 1 after checking current free plans (A1).

## 2. System overview

**Figure 1. Containers**

```mermaid
flowchart LR
  SITE["Site and project staff"]
  STORE["Storekeeper and<br/>warehouse manager"]
  PROC["Procurement staff"]
  FIN["Finance staff"]
  ADM["Administrator"]
  subgraph CF["ConstructFlow"]
    WEB["<b>Web app</b><br/>[React, Tailwind]<br/>Screens for each role"]
    API["<b>API server</b><br/>[Node.js, Express]<br/>Login, rules, transactions"]
    DB[("<b>Database</b><br/>[MongoDB replica set]<br/>All records and sessions")]
    FILES[("<b>Private file storage</b><br/>[Stage C]<br/>Quotations and invoices")]
  end
  SITE & STORE & PROC & FIN & ADM -->|"Uses [HTTPS]"| WEB
  WEB -->|"Calls /api/v1 [JSON, HTTPS]"| API
  API -->|"Reads and writes [Mongoose]"| DB
  API -->|"Saves and reads files"| FILES
```

## 3. Module boundaries

The four modules need each other. For example, a goods receipt (M2) changes the order total (M1) and cost (M4), while finance (M4) reads orders (M1) and requests (M3). If every module simply called every other module, they would form a circle that cannot be built or tested separately.

**The solution: two kinds of service.**

| Kind | Job | May call |
|---|---|---|
| **Action service** | Performs the business actions of one CRUD group from start to finish, for example create, post and reverse a goods receipt. Opens the transaction | Record services of any module |
| **Record service** | Protects one module's own data, for example "stock" or "order totals" | Its own collections, and only the record services listed below it |

An action service never calls another action service. A record service never calls an action service. So calls only go **down**, never in a circle.

**Figure 2. Allowed calls**

```mermaid
flowchart TB
  subgraph A["Action services: open the transaction"]
    direction LR
    A1["<b>M1</b><br/>Requisition, Quotation,<br/>PurchaseOrder"]
    A2["<b>M2</b><br/>GoodsReceipt, Issue,<br/>Transfer, ReturnReceipt"]
    A3["<b>M3</b><br/>SiteRequest, SiteReceipt,<br/>Consumption, SiteReturn"]
    A4["<b>M4</b><br/>Invoice, Payment,<br/>BudgetApproval"]
  end
  subgraph R["Record services: protect their own data"]
    direction TB
    BUD["<b>M4</b> BudgetRecords"]
    COST["<b>M4</b> CostingService"]
    subgraph R0["No calls to other modules"]
      direction LR
      PO["<b>M1</b><br/>OrderRecords"]
      ST["<b>M2</b><br/>StockRecords,<br/>TransitRecords"]
      RQ["<b>M3</b><br/>RequestRecords"]
      SS["<b>M3</b><br/>SiteStockRecords"]
    end
    BUD --> COST
    BUD --> RQ
    BUD --> PO
    COST --> PO
  end
  subgraph S["Shared services"]
    TX["Transactions, audit,<br/>document numbers,<br/>quantity, money"]
  end
  A -->|"any action may call<br/>any record service"| R
  R --> S
```

`BudgetRecords` also reads unbilled delivery charges from `OrderRecords`. The line is left out to keep the figure clear.

## 4. Data ownership

Only the owner writes to a collection. Others ask the owner's record service.

| Owner | Collections |
|---|---|
| M1 Procurement (6) | suppliers, requisitions, rfqs, quotations, purchaseOrders, supplierEvaluations |
| M2 Inventory (11) | materials, warehouses, stockBalances, reservations, stockMovements, goodsReceipts, materialIssues, warehouseTransfers, stockAdjustments, returnReceipts, transitDiscrepancies |
| M3 Site (9) | projects, sites, materialPlans, siteRequests, siteReceipts, consumptions, wastes, siteReturns, siteBalances |
| M4 Finance (8) | budgets, budgetRevisions, invoices, invoiceDisputes, payments, materialExpenses, materialCostBalances, costEntries |
| Shared (6) | users, sessions, auditLogs (M1). attachments (M1, Stage C). counters (M2). idempotencyKeys (M4) |

Reports may **read** several modules through read-only report queries. They never write.

## 5. Database design

- **Embed** lines, phases and approval details in their document, because they are read and saved together.
- **Reference** everything that lives alone: supplier, material, project, order.
- **Copy** names, units and prices onto the document line, so old documents never change.
- A **reversal** is a record in the same collection, with `reversesId`. A unique index allows one reversal for each record.
- Quantities are whole thousandths. Money is whole cents. Every record has a `version` number to detect two people editing.

Important unique indexes:

| Collection | Unique key |
|---|---|
| stockBalances | warehouse + material |
| siteBalances | site + material |
| materialCostBalances | location + material |
| costEntries, stockMovements | source type + document + line + event |
| invoices | supplier + cleaned invoice number |
| payments | method + reference |
| materialExpenses | invoice, for delivery charges |
| idempotencyKeys | user + action + key |

### ERD

Five views, because 40 collections in one picture would be unreadable. Names are the same in every view. Fields and data types follow in `04_DATA_MODEL.md` after approval.

**Figure 3. Request and purchasing**

```mermaid
erDiagram
  PROJECT ||--|{ SITE : has
  SITE ||--o{ MATERIAL_PLAN : plans
  SITE ||--o{ SITE_REQUEST : makes
  MATERIAL_PLAN ||--o{ SITE_REQUEST : supports
  SITE_REQUEST |o--o{ REQUISITION : causes
  WAREHOUSE ||--o{ REQUISITION : "delivery to"
  REQUISITION ||--o{ RFQ : "sent as"
  RFQ ||--o{ QUOTATION : receives
  SUPPLIER ||--o{ QUOTATION : offers
  QUOTATION ||--o| PURCHASE_ORDER : becomes
  SUPPLIER ||--o{ PURCHASE_ORDER : supplies
  SUPPLIER ||--o{ SUPPLIER_EVALUATION : "rated by"
```

A requisition without a site request is a warehouse refill.

**Figure 4. Warehouse stock**

```mermaid
erDiagram
  SITE_REQUEST ||--o{ RESERVATION : reserves
  MATERIAL ||--o{ STOCK_BALANCE : "counted in"
  STOCK_BALANCE ||--o{ RESERVATION : "promised by"
  STOCK_BALANCE ||--o{ STOCK_MOVEMENT : "changed by"
  WAREHOUSE ||--o{ STOCK_BALANCE : holds
  PURCHASE_ORDER ||--o{ GOODS_RECEIPT : "delivered by"
  WAREHOUSE ||--o{ GOODS_RECEIPT : receives
  WAREHOUSE ||--o{ WAREHOUSE_TRANSFER : sends
  STOCK_BALANCE ||--o{ STOCK_ADJUSTMENT : "counted by"
  WAREHOUSE_TRANSFER |o--o{ TRANSIT_DISCREPANCY : "may have"
```

**Figure 5. Site use**

```mermaid
erDiagram
  SITE_REQUEST ||--o{ MATERIAL_ISSUE : "supplied by"
  WAREHOUSE ||--o{ MATERIAL_ISSUE : dispatches
  MATERIAL_ISSUE ||--o| SITE_RECEIPT : "confirmed by"
  MATERIAL_ISSUE |o--o{ TRANSIT_DISCREPANCY : "may have"
  SITE ||--o{ SITE_BALANCE : holds
  MATERIAL ||--o{ SITE_BALANCE : "counted in"
  SITE ||--o{ SITE_RETURN : returns
  SITE_RETURN ||--o| RETURN_RECEIPT : "received by"
  SITE ||--o{ MATERIAL_PLAN : plans
  MATERIAL_PLAN ||--o{ CONSUMPTION : "used against"
  MATERIAL_PLAN ||--o{ WASTE : "wasted against"
```

`CONSUMPTION` and `WASTE` point to a line of the material plan (D31), and through it to the site. An issue has one **active** site receipt: a reversed one may be entered again.

**Figure 6. Invoices and payments**

```mermaid
erDiagram
  SUPPLIER ||--o{ INVOICE : sends
  PURCHASE_ORDER ||--o{ INVOICE : "billed by"
  INVOICE ||--o{ INVOICE_DISPUTE : "questioned by"
  INVOICE ||--o{ PAYMENT : "paid by"
  INVOICE |o--o| MATERIAL_EXPENSE : "delivery charge"
```

**Figure 7. Budget and cost**

```mermaid
erDiagram
  PROJECT ||--o| BUDGET : "limited by"
  BUDGET ||--o{ BUDGET_REVISION : "changed by"
  PROJECT |o--o{ MATERIAL_EXPENSE : pays
  PROJECT |o--o{ COST_ENTRY : "charged by"
  MATERIAL_COST_BALANCE ||--o{ COST_ENTRY : "changed by"
  MATERIAL ||--o{ MATERIAL_COST_BALANCE : "valued in"
```

## 6. Folder structure

The approved idea: one repository with `client/`, `server/` and `shared/`, and the same four module names on both sides. The complete trees, file owners and purposes are in `10_REPOSITORY_STRUCTURE.md`.

## 7. Request path and shared middleware

**Figure 8. What happens to every request**

```mermaid
flowchart LR
  R(["Request"]) --> M1["Request ID,<br/>security headers,<br/>size limit"]
  M1 --> M2["Session,<br/>CSRF"]
  M2 --> M3["Permission"]
  M3 --> M4["Zod<br/>validation"]
  M4 --> C["Controller"]
  C --> S["Service:<br/>scope and<br/>business rules"]
  S --> D[("MongoDB")]
  M2 & M3 & M4 & S -.->|"typed error"| E["Central error<br/>handler"]
  E --> X(["Safe message +<br/>request ID"])
```

Project, site and warehouse scope is checked in the service, because the record must be loaded first to know where it belongs.

| Shared part | Builder (D20) |
|---|---|
| Login, sessions, permissions, scope check, audit log, uploads | M1 |
| Quantity helper, document numbers, seed data, exports | M2 |
| Layout, UI components, error handling | M3 |
| Transaction helper, repeated-request protection, money helper | M4 |

## 8. Example across all layers

**Figure 9. Posting a goods receipt**

```mermaid
sequenceDiagram
  autonumber
  actor W as Warehouse manager
  participant G as GoodsReceiptActions (M2)
  participant T as Transaction helper
  participant O as OrderRecords (M1)
  participant Q as RequestRecords (M3)
  participant S as StockRecords (M2)
  participant C as CostingService (M4)
  participant A as AuditService
  W->>G: post receipt (idempotency key)
  G->>T: run(work)
  activate T
  T->>G: start work with session
  G->>O: addAccepted(line, quantity)
  Note over O: accepted <= ordered
  O-->>G: accepted, released
  G->>Q: removeRequisitioned(line, released)
  G->>S: receive quantity, reserve released
  G->>Q: addReserved(line, released)
  G->>C: record(goods receipt event)
  C->>O: getLine(line)
  O-->>C: net price
  G->>A: write entry
  alt every step succeeds
    T-->>G: commit
    G-->>W: receipt posted
  else any step fails
    T-->>G: cancel everything
    G-->>W: clear error, nothing saved
  end
  deactivate T
```

If the site request is still open, exactly the released quantity is reserved for it. If it was closed, `released` is 0 and the goods become free stock (D58).

## 9. OOP design

| Idea | Where it is used, and why |
|---|---|
| **Encapsulation** | `StockRecords` is the only way to change stock. Nobody can skip the "not below zero" rule |
| **Abstraction** | `CostingService.record(event)` hides averages and rounding from M2 and M3 |
| **Dependency injection** | Services receive what they need in the constructor. `container.js` connects them. Tests can pass a fake |
| **Inheritance** | Only for errors: `AppError` with `ValidationError`, `ForbiddenError`, `NotFoundError`, `ConflictError` |
| **Polymorphism** | `PdfExporter` and `CsvExporter` have the same `export()` method. Real and fake services share one contract |
| **Single responsibility** | One action service for each CRUD group, not one huge service for the module |

**Figure 10. Main classes**

```mermaid
classDiagram
  class GoodsReceiptActions {
    -transactions
    -orderRecords
    -stockRecords
    -costing
    -audit
    +createDraft(input, user)
    +post(id, user)
    +reverse(id, reason, user)
  }
  class OrderRecords {
    +addAccepted(lineId, quantity, session)
    +addBilled(lineId, quantity, session)
    +getLine(lineId, session)
  }
  class StockRecords {
    +receive(event, session)
    +reserve(event, session)
    +dispatch(event, session)
  }
  class CostingService {
    +record(event, session)
    +reverse(entryId, session)
  }
  class TransactionRunner {
    +run(work)
  }
  class AuditService {
    +write(entry, session)
  }
  GoodsReceiptActions --> OrderRecords
  GoodsReceiptActions --> StockRecords
  GoodsReceiptActions --> CostingService
  GoodsReceiptActions --> TransactionRunner
  GoodsReceiptActions --> AuditService
  CostingService --> OrderRecords
```

React uses functions and hooks, not classes. OOP belongs in the backend.

## 10. API and contracts

**Two kinds of contract:**

1. **Web API:** between screens and server.
2. **Service contracts:** between modules inside the server.

Web API rules:

- Address: `/api/v1/purchase-orders`. Plural names with dashes.
- `GET` list and details, `POST` create, `PATCH` edit a draft, `DELETE` unused drafts only.
- Business actions have their own address: `POST /goods-receipts/:id/post`, `/purchase-orders/:id/issue`, `/invoices/:id/approve`, `/payments/:id/reverse`.
- Success: `{ data, meta }`. Failure: `{ error: { code, message, fieldErrors, requestId } }`.
- 422 bad input, 401 not logged in, 403 not allowed, 404 not found, 409 conflicts with the current state.
- Actions that change stock, reservations, cost, debt or payments need an `Idempotency-Key`. Five approvals that change only a status are protected by the status check instead (D55 S8). Edits send the `version` they read.

Service contracts between modules:

| Record service | Owner | Main operations | Used by |
|---|---|---|---|
| OrderRecords | M1 | add accepted, add billed, get price, close line | M2, M4 |
| StockRecords | M2 | check available, reserve, release, dispatch, receive | M3 |
| TransitRecords | M2 | confirm delivery, open discrepancy, decide | M3, M4 |
| RequestRecords | M3 | add requisitioned, dispatched, lost, brought back. Get open quantity | M1, M2, M4 |
| SiteStockRecords | M3 | receive, use, waste, return | M3 |
| CostingService | M4 | record, reverse, get project cost | M2, M3 |
| BudgetRecords | M4 | check and hold budget, approve override | M1, M3 |

The complete contract, with inputs, results and errors, is `05_API_CONTRACT.md`, section 5. There are no separate contract files (D55 S3). Read-only methods between modules are listed there too (D58).

## 11. Git workflow

1. Take a task. Create a short branch: `m2/goods-receipt-posting`.
2. Build a small complete part: model, service, API, screen, test.
3. Open a pull request within two or three days.
4. Automatic checks run: lint, tests, build, dependency audit, secret scan.
5. One other member reviews. A change to `shared/`, `common/` or a contract also needs the members it affects. While D69 applies, the user reviews it and the required automatic checks replace these approvals.
6. Merge into `main` (squash). Delete the branch.
7. At each integration checkpoint, add a tag: `ic1`, `ic2`.

Nobody pushes directly to `main`. Each member commits with their own account, as evidence of individual work.

## 12. Working independently

| Member | First build | Fakes needed at the start |
|---|---|---|
| M1 | Login, permissions, suppliers, OrderRecords | RequestRecords, BudgetRecords |
| M2 | Quantity helper, materials, StockRecords | OrderRecords, RequestRecords, CostingService |
| M3 | Layout, UI components, projects, sites, RequestRecords | StockRecords, TransitRecords, CostingService, BudgetRecords |
| M4 | Transaction helper, money helper, CostingService | OrderRecords, RequestRecords |

- Each member runs the full system on their own laptop, with their own local database and the same seed data.
- A fake and the real service must pass the **same contract tests**. This is how you know early that the parts will fit.
- The fakes are replaced one by one, and all are gone by IC2 (week 4).

| Test level | Who | When |
|---|---|---|
| Unit: formulas and rules | Owner | Every pull request |
| Contract: fake and real behave the same | Contract owner | Every pull request |
| API: login, role, scope, validation | Owner | Every pull request |
| Flow, simultaneous users, reconciliation | All, one lead per checkpoint | Every pull request from IC1 |
| Browser: a few full flows | All | From IC5 |

The six integration checkpoints are in `BUILD_PHASES.md`.

## 13. Deployment

**Figure 11. Environments**

```mermaid
flowchart LR
  subgraph DEV["Each laptop"]
    direction TB
    D1["Vite and Express"] --> D2[("MongoDB in Docker")]
  end
  subgraph GH["GitHub"]
    direction TB
    G1["Pull request checks<br/>with real MongoDB"] --> G2["main"]
  end
  subgraph DEMO["Online demo"]
    direction TB
    P1["One container:<br/>website + API"] --> P2[("MongoDB Atlas")]
  end
  DEV -->|"push branch"| GH
  GH -->|"deploy after checks pass"| DEMO
```

- Three separate databases: development, automatic tests, demo. Only fictional data.
- Secrets are set on the host, never in Git.
- First deployment at **IC1 (week 2)**, so deployment problems appear early.
- Before the viva: backup and restore test, and a full run on a laptop without internet.

## 14. Assumptions and limits

- **(A1)** Hosting is not chosen. Free plans change, so check them in Phase 1.
- **(A2)** Library versions are not fixed here. Phase 1 uses current stable versions and records them.
- **(A3)** Every member can run Docker Desktop. If a laptop cannot, that member uses a separate Atlas development database.
- **(A4)** The 12-week schedule is provisional.
- One server and one database are enough for one company. Many companies on one system would need new design work.

## 15. Viva questions to prepare

1. Why not microservices?
2. Why MongoDB for stock and money?
3. What happens if costing fails after stock was changed?
4. How do you stop two people using the last 10 bags?
5. How could your module be tested before the others were ready?
