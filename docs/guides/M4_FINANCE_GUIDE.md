# M4 Finance guide

**Owner:** Member 4 (name not assigned yet)
**State on 2026-12-26:** the value of opening stock and the stock value report are Implemented (pull request 12, section 1.6). Project budgets (M4.1, without overrides) are Implemented (pull request 13). The other five finance feature groups are PLANNED. Your shared parts for server start (F3), transactions (F5) and money (F7) are Implemented, see sections 1.1 to 1.3.
Read `MASTER_SYSTEM_GUIDE.md` first. It explains words such as API, transaction and scope.

## How to read this guide

| State | Meaning |
|---|---|
| Planned | Approved or proposed design. The code may not exist |
| Implemented | The code is in `main`. File paths and method names here are checked against it |
| Tested | Automatic tests pass. The test files are named here |

File paths marked "planned" come from the design. They become facts only when "Implemented" says Yes.

**Contents:** 1 Your component, 2 One button click, 3 Difficult logic, 4 Features, 5 Working with other components, 6 Demonstration, 7 Exercises, 8 Viva questions, 9 Who did what

## 1. Your component in simple words

Your component controls money. It answers **how much a project costs, whether a bill is correct, and how much is still unpaid**.

**Story:** The supplier sends a bill for 121 bags, but only 120 were accepted. Your component blocks it. After correction it is approved, and LKR 100,000 of 230,400 is paid.

```mermaid
flowchart LR
  A[Budget] --> B[Budget check] --> C[Order or request]
  D[Stock events] --> E[Costing] --> F[Project cost]
  G[Invoice] --> H[Three-way match] --> I[Approval] --> J[Payment]
  I --> K[Delivery charge expense] --> F
```

| Part | Names |
|---|---|
| Your folders | `server/src/modules/finance/`, `client/src/modules/finance/`, `shared/src/finance/` |
| Your collections | `budgets`, `budgetRevisions`, `invoices`, `invoiceDisputes`, `payments`, `materialExpenses`, `materialCostBalances`, `costEntries` |
| Your action services | `BudgetActions`, `InvoiceActions`, `InvoiceDisputeActions`, `PaymentActions`, `MaterialExpenseActions`, `BudgetRevisionActions` |
| Your record services | `CostingService`, `BudgetRecords`, `ExpenseRecords`, `FinanceApprovals` |
| Your calculations | `threeWayMatch.js`, `averageCost.js`, `commitments.js`, `aging.js` |
| Your difficult queries | `CostEntryRepository`, `InvoiceRepository` |
| Your shared work for the team | The transaction helper, repeated-request protection, money helper, server start, connection of services and test database |

### 1.1 Server start (step F3)

**State:** Implemented and Tested. Merged in pull request 4. Tests: `server/tests/unit/env.test.js` (18) and `server/tests/start/start.test.js` (8; the two signal tests are skipped on Windows).

**What happens when the server starts**

| Step | Code | If it fails |
|---|---|---|
| 1. Read the settings | `readEnv`, `server/src/config/env.js:34` | Stops and names every missing or wrong setting, never its value |
| 2. Connect | `connect`, `server/src/startServer.js:34` | "Cannot connect to the database" |
| 3. Try a transaction | `assertTransactions`, `server/src/startServer.js:17` | "The database does not support transactions" (T-A01) |
| 4. Listen | `listen`, `server/src/startServer.js:43` | "The port ... is already used" |

`startServer` (`server/src/startServer.js:59`) runs steps 2 to 4 and gives back `stop`. `main` in `server/src/server.js:7` calls it, and on Ctrl+C or `SIGTERM` (a request to stop) finishes the running requests, closes the database and ends. After 10 seconds it ends anyway.

**Why try a real transaction?** Only the database knows if it can do one. A database that is not a replica set refuses even a transaction that only reads.

**Settings** (names in `.env.example`): `NODE_ENV`, `PORT`, `MONGODB_URI`. In development and test the server listens on `127.0.0.1`, so only this computer can reach it. In production it listens on `0.0.0.0`, all network addresses, because it runs in a container (D50).

**Test database.** `startTestDatabase` (`server/tests/setup/testDatabase.js:31`) starts a container named `constructflow-test-...` with its data in memory, on a free port, and removes it afterwards. The tests never use the development database. If a test run is killed, such a container can stay behind: remove it by its exact name.

### 1.2 Transactions (step F5)

**State:** Implemented (pull request 5) and tested. Tests: `server/tests/transactions/TransactionRunner.test.js`, 11 tests. No business code uses it yet.

A **transaction** is a group of database changes that are all saved, or none. A **session** is the label that ties each database call to that group.

```js
const result = await transactions.run(async (session) => {
  // pass `session` to every database call, one after the other
});
```

| Rule | Code |
|---|---|
| `run` opens the transaction, commits, and always closes the session | `server/src/common/transactions/TransactionRunner.js:38` |
| An error in your work cancels everything | `server/src/common/transactions/TransactionRunner.js:74` |
| Only a **temporary conflict** repeats the work, at most 5 times, then 409 `TRY_AGAIN` (D73) | `server/src/common/transactions/TransactionRunner.js:54` |
| A lost answer to a commit repeats only the commit | `server/src/common/transactions/TransactionRunner.js:83` |
| A `run` inside a `run` is refused | `server/src/common/transactions/TransactionRunner.js:41` |

**Because the work may run twice**, never send an email, write a file or change a variable outside it. **A call without `session` is not part of the transaction** and stays saved even when everything else is cancelled. The helper cannot detect that; review and tests must.

### 1.3 Money (step F7)

**State:** Implemented (pull request 5) and tested. Tests: `shared/tests/money.test.js`, 31 tests.

Money is kept as whole **cents** and travels as text (`"1920.00"`). Computers cannot store many decimal numbers exactly, so no decimals are used. **BigInt**, JavaScript's whole-number type without a size limit, does the multiplying.

| What | Code |
|---|---|
| Read typed text, refuse bad values | `Money.parse`, `shared/src/money.js:35`; `parseUnitPrice`, `shared/src/money.js:49` |
| Price x quantity, half up to a cent | `times`, `shared/src/money.js:93` |
| A share, for average cost or accepted and lost | `portion`, `shared/src/money.js:120` |
| Partial receipt or invoice: round the running total | `valueStillToAdd`, `shared/src/money.js:139` |
| A price less a discount (added for M1.4 quotations) | `lessPercent`, `shared/src/money.js:102` |

**Why the running total?** 8 deliveries of 0.125 at LKR 100.03: rounding each gives 100.00, rounding the total gives 100.03. **Limits (D72):** unit price up to LKR 10,000,000.00, any amount up to LKR 1,000,000,000,000.00.

**Tests of the plan:** T-N01, T-N02, T-N03, T-N04 and T-N06 are checked for the calculation, T-N05 mainly by `Quantity`. **Still to do in the costing module:** saving the value already recorded on each line, stock balances and the average, cost events that cannot be counted twice, the count surplus price, and the same tests through real receipts and invoices.

### 1.4 Repeat protection (step F12)

**State:** Implemented (pull request 7) and Tested with a test record. Tests: `server/tests/transactions/idempotency.test.js`, 17.

**Problem:** a user clicks "Pay" twice, or the network drops and the website sends the request again. The payment must happen once.

**Idea:** the website makes a random key for one action and sends it in the header `Idempotency-Key`. The server remembers the key and its answer. **Idempotent** means: doing it again changes nothing.

1. A route says `key: true`. `idempotencyKey` (`server/src/common/transactions/idempotencyKey.js:9`) refuses a missing or odd key with 422 (D78) and notes the user, the address and a **hash** (fingerprint) of the data.
2. The action service calls `repeats.run` **instead of** `transactions.run` (`server/src/common/transactions/IdempotencyService.js:75`).
3. Inside one transaction (`#once`, line 107): if the key is not saved, claim it, do the work, save the answer.
4. If it is saved, `#replay` (line 137) first reads the user again and asks the action's **access check** (D115). Only then the saved answer, or `KEY_REUSED` when the data differs, leaves the server.

```js
// route:   { method: 'post', path: '/payments/:id/post', key: true, ... }
// handler: answer(req, res, await paymentActions.post(req.valid.params.id, req.repeat));
// service:
const access = (who) => this.#scope.requireWarehouse(who, warehouseId);
await access(actor);
return this.#repeats.run(repeat, { access }, async (session) => { /* check status, post, audit */ return data; });
```

| Situation | Result |
|---|---|
| Same key, same data | First answer again, one effect (T-D01) |
| Same key, other data | 409 `KEY_REUSED` (T-D02) |
| Both at the same moment | The second waits. A unique index in the database is the last guard |
| The action fails | Nothing is saved, so a new try works |
| Same key after the role or place was taken away | 403 or 404, no saved data, nothing changes |
| Same key after the record moved on | First answer again: status is not checked |
| After 24 hours | The key is forgotten; status checks still protect |

**Rules for your actions:** check the status **inside** the work, or a repeat is refused before it can get the saved answer. Give an access check that asks only about access; without one `repeats.run` fails. Never answer with a password, token, cost or price: the service stops the action. A route with a key that does not use `repeats.run` answers 500, so a test notices. With two server processes a slow action could answer the second with `TRY_AGAIN`; we run one (D50).

### 1.5 Your service contracts (step F15)

**State:** Implemented (pull request 9) and Tested. Tests: `server/tests/contracts/`.

A **fake** is a small stand-in for a service that is not written yet. It keeps its data in memory. A **contract test** states what the service must do: the fake passes it now, and your real service must pass the same tests later. Fakes are deleted at IC2.

Your fakes are `FakeCostingService.js` and `FakeBudgetRecords.js` in `server/tests/fakes/finance/`. Above each method a comment says what it takes, gives back and refuses. The field names are in `design/05_API_CONTRACT.md`, section 5, and were accepted (D82).

Opening stock is the only costing event that carries a price, `unitCostCents` (D83). The reconciliation check is due at IC2 (D81), so every module already gives its check figures.

**Your models** must name their collection, one of your own list in `scripts/lint-rules/collections.js` (F037).

### 1.6 Stock value of opening stock

**State:** Implemented (pull request 12) and Tested. Tests: `server/tests/api/stock.test.js`, `server/tests/contracts/opening.contract.test.js`.

**Who owns what.** Inventory owns the **quantity** (how many bags). Finance owns the **value** (what they cost). Inventory hands the typed unit cost to `CostingService.record` inside its transaction and keeps no copy. A value is stored in whole cents, rounded once from the whole quantity: 0.33 m3 at 100.05 is 33.02.

**Who sees it.** Only roles with `finance.cost.read` (project manager, finance officer, finance manager, auditor), in the report. The warehouse manager who typed the cost does not see it again (D103).

> **Example:** 80 bags at LKR 1,900.00: value 152,000.00. It is warehouse value, not yet a project cost.

| Step | Code | What happens |
|---|---|---|
| Cost of an opening stock | `record`, `server/src/modules/finance/records/CostingService.js:48` | Refuses any other price; writes one cost entry and the value balance |
| Its reversal | `reverse`, `server/src/modules/finance/records/CostingService.js:278` | Takes exactly the original value back |
| For the report | `getStockValues`, `server/src/modules/finance/records/CostingService.js:400` | Quantity and value of warehouse stock |
| The report | `run`, `server/src/modules/finance/reports/StockValueReport.js:20` | Average price and total, only the places the user may see |
| The address | `financeReportRoutes`, `server/src/modules/finance/routes/report.routes.js:8` | Needs `finance.cost.read` |
| The page | `StockValuePage`, `client/src/modules/finance/pages/StockValuePage.jsx:20` | Only shows what the server calculated |

**Built with M2.3 (on `m2/goods-receipts`):** costing of goods receipts and their reversal. `record` reads the order price from M1 itself and rounds the running total, so partial receipts end at the value of the whole (design/08, section 9). `reverse` takes the original value back, or the current average once material left the warehouse, and keeps the difference.

**Sending to a site** (M2.4): `#send`, `server/src/modules/finance/records/CostingService.js` line 91, moves the value from the warehouse to "in transit" at the average cost; `#comeBack` (line 220) returns exactly that value on reversal. It is not yet a project cost.

**Confirmed at the site and missing goods** (M3.4, on `m3/site-receipts`, not merged):

- `#arrive`, `server/src/modules/finance/records/CostingService.js` line 129, splits the value in transit: the missing part is calculated first and stays; the accepted part takes the rest, so the two always add up. Only the accepted part becomes project cost, here and nowhere else.
- `#settle` (line 151) moves missing goods to a **company loss** (no project), or back to the warehouse at the same value.
- `#backToTransit` (line 183) reverses a site receipt or a loss with exactly its value. When use and waste are built, reversing a site receipt must follow the average-cost rule of goods receipts.
- `getProjectFigures` counts site receipts less reversed ones.

**Not built:** costing of use, waste, transfers, returns and counts (F064).

## 2. What happens when you click a button

Example: the user presses **"Approve invoice"**. *(Planned journey. Real code and line numbers are added after implementation.)*

| Step | Where | What happens |
|---|---|---|
| 1 | React page | The button asks for confirmation, then calls `invoiceApi.js` |
| 2 | `invoiceApi.js` | Sends `POST /api/v1/invoices/:id/approve` with the security token and a key that stops repeats |
| 3 | Middleware | Checks: logged in? Token correct? Permission? Input valid? |
| 4 | Controller | Reads the input and the user, then calls `InvoiceActions.approve` |
| 5 | Action service | Checks assignment, status and "different person". Opens one transaction |
| 6 | Inside the transaction | Compares order, accepted goods and bill again. Asks `OrderRecords.addBilled` of M1. Records the delivery charge. Changes the status to APPROVED |
| 7 | Models | Mongoose saves the changes in MongoDB |
| 8 | Audit log | "Who did what" is saved in the same transaction |
| 9 | Commit | Everything becomes permanent together. On any error, nothing is saved |
| 10 | Back to React | The answer arrives. The list refreshes and the debt is now visible |

## 3. Difficult logic, step by step

These parts are special to you. Study them first.

### 3.1 Weighted average cost

The same cement was bought at two prices. What is one bag worth?

| Event | Quantity | Value (LKR) | Average |
|---|---|---|---|
| Opening stock 80 x 1,900 | 80 | 152,000 | 1,900 |
| Receipt 120 x 1,920 | 200 | 382,400 | **1,912** |
| 200 received by the site | 0 left | 0 | |

At the site: 185 used = 353,720. 5 wasted = 9,560. 10 returned = 19,120.
**Net project cost = 382,400 - 19,120 = 363,280.** Check: 353,720 + 9,560 = 363,280.

### 3.2 Three-way matching

Three documents must agree: the order, the accepted goods and the bill.

| Check | Order | Accepted | Bill 1 | Bill 2 |
|---|---|---|---|---|
| Quantity | 120 | 120 | 121: **blocked** | 120: correct |
| Unit price | 1,920 | | 1,920 | 1,920 |
| Result | | | `MATCH_FAILED` | 230,400 approved |

The check runs again inside the approval transaction, because another bill may have been approved in between.

### 3.3 Money figures that must not be mixed

| Figure | Changes when | Example |
|---|---|---|
| Project material cost | The site receives or returns material | 363,280 |
| Invoice total | A supplier bill is approved | 230,400 |
| Unpaid balance | An invoice is approved or paid | 130,400 |
| Payment | Money was paid | 100,000 |

Cost and invoice differ because 80 bags came from old stock and 10 were returned. **A payment never adds project cost.**

### 3.4 Payables aging

Days overdue = today - due date. Groups: not due, 1-30, 31-60, 61 or more.

Due 25 January, today 10 February: 16 days, so the balance is in the 1-30 group.

## 4. Features

Every feature has the same headings, so you can find answers quickly. API answers follow the common shape in `design/05_API_CONTRACT.md`.

### M4.1 Budgets and overrides

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Budgets: yes (pull request 13). Overrides: no | Budgets: yes | - |

- **Problem:** Managers discover overspending after the money is gone.
- **Why we need it:** The budget must be checked before buying.
- **How to use it:** Choose the project. Enter an amount for each category. Submit. The finance manager approves.

**Rules and calculations.** available = budget - net material cost - expenses - commitments. Over budget is blocked until the finance manager approves an override with a reason (D17). Without an approved budget, nothing can be approved or ordered for the project (D64). Refill orders use no project budget.

**What exists now:** one budget per project that is not cancelled (D108). The server adds up the total; an explicit 0 is kept and an empty category is left out; submit needs more than 0 (D109). Not for a completed project (D110). Whoever created, edited or submitted it cannot approve it. An approved budget cannot be changed. **Committed, Used and Available** (D118, on `m3/plans-requests`, not merged): for an approved budget, from `getPosition`, sent only to roles with `finance.cost.read`. Committed is the undelivered quantity of approved site requests times the expected price. Approving a request runs `checkAndHold`. Overrides and revisions do not exist (F067); unbilled delivery charges come with purchase orders (F070).

| Step | Code | What happens |
|---|---|---|
| The figures | `getPosition`, `server/src/modules/finance/records/BudgetRecords.js:45` | Total less cost, commitments and delivery charges |
| The check | `checkAndHold`, `server/src/modules/finance/records/BudgetRecords.js:60` | Writes `checkNumber` first, so two approvals cannot use the same money |
| Expected price | `getExpectedPrice`, `server/src/modules/finance/records/CostingService.js:351` | Latest purchase price, else opening stock cost (D119) |
| Project cost | `getProjectFigures`, `server/src/modules/finance/records/CostingService.js:374` | Cost of site receipts, less reversed ones |

> **Example:** Budget 1,000,000. Net cost 363,280. No commitments or expenses: available = 636,720.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Budgets | `/budgets` | List + side form |
| Budget details (revisions and overrides not built) | `/budgets/:id` | Details + approval |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/budgets` | - | - |
| Details | `GET /api/v1/budgets/:id` | - | - |
| Create draft | `POST /api/v1/budgets` | projectId, categories[category, amount] | - |
| Edit draft | `PATCH /api/v1/budgets/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/budgets/:id` | version | - |
| Submit (DRAFT to SUBMITTED) | `POST /api/v1/budgets/:id/submit` | version | - |
| Approve (SUBMITTED to APPROVED) | `POST /api/v1/budgets/:id/approve` | version | - |
| Reject (SUBMITTED to DRAFT) | `POST /api/v1/budgets/:id/reject` | version, reason | - |
| Cancel (DRAFT to CANCELLED) | `POST /api/v1/budgets/:id/cancel` | version, reason | - |
| Budget position, overrides (**not built**) | No address yet | - | - |

**If it is rejected.** The record becomes a draft again and shows "Returned" with the person, time and reason. Correct it and submit again, or cancel it with a reason. It can never be deleted, because it was already submitted. The history keeps a copy of every submission.

**Example request:** `POST /api/v1/budgets`

```json
{ "projectId": "...", "categories": [{ "category": "CEMENT_CONCRETE", "amount": "600000.00" }, { "category": "STEEL", "amount": "400000.00" }] }
```

**Answer:** `{ "data": { "id": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/finance/pages/` | The screens above |
| Calls to the server | `client/src/modules/finance/api/budgetApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/finance/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/finance/routes/budget.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/finance/actions/BudgetActions.js` | Class `BudgetActions`. Runs each action in one transaction |
| Model | `server/src/modules/finance/models/budget.model.js` | Shape of the record in MongoDB |

**Database**

`budgets`: money approved for a project. Must be unique or fast to find: project (active).

| Field | Type |
|---|---|
| `projectId` | link to projects |
| `categories` | list of category and amount |
| `totalCents` | money, calculated |
| `status` | status |
| `open` | no once cancelled |
| `createdBy`, `editedBy`, `submittedBy` | who may not approve |

**Security**

| Permission | Who has it |
|---|---|
| `finance.budget.read` | Procurement manager, Project manager, Finance officer, Finance manager, Owner / auditor |
| `finance.budget.prepare` | Finance officer |
| `finance.budget.approve` | Finance manager. Not the person who did the previous step |
| `finance.override.request` | Procurement manager, Project manager |
| `finance.override.decide` | Finance manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `BUDGET_EXCEEDED` | Not enough budget |
| `SAME_PERSON` | You cannot approve your own work |

**OOP.** **Abstraction:** other modules ask `BudgetRecords` for the approved budget without knowing how it is stored. Later they will ask "is there enough?" with one method.

**Other modules**

- It calls: `ProjectRecords.get` and `lockOpenProject`, `AuditService.write`. Later: `RequestRecords.getCommitted`, `OrderRecords.getUnbilledDelivery`.
- It is called by: M3 uses `requireApprovedBudget`, `checkAndHold` and `getPosition` when a site request is approved. M1 will use them for purchase orders.
- With purchase orders (M1.5, on `m1/purchase-orders`): M1 calls `checkAndHold` when a project order is issued (cancel and close short need no budget call: the position is calculated anew each time). `getPosition` counts the unbilled delivery charge and prices what is on order at the order price (`OrderRecords.getOrderedPrices`). The `BUDGET_EXCEEDED` message holds no amount; each caller adds the shortfall only for a reader with `finance.cost.read`.

**Transaction.** Approval and audit together. If one part fails, everything is cancelled. Two approvals at the same moment conflict in the database: one is repeated, finds the status changed, and gets `WRONG_STATUS`.

**Test it alone.** Create two budgets for one project at the same moment: one is refused.

**Show it in the viva.** Submit, return with a reason, edit, submit, approve. Then show that the person who prepared it has no Approve button.

**Code walkthrough**

**State:** Implemented (pull request 13) and Tested. Tests: `server/tests/api/budgets.test.js`, `server/tests/contracts/budget.contract.test.js`, `client/src/tests/budgets.test.jsx`, `e2e/budgets.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The list | `BudgetListPage`, `client/src/modules/finance/pages/BudgetListPage.jsx:27` | Shared `RecordListPage`; a row opens the budget |
| One budget | `BudgetDetailPage`, `client/src/modules/finance/pages/BudgetDetailPage.jsx:32` | Shows the steps this user may try; asks before each |
| The amounts | `BudgetForm`, `client/src/modules/finance/components/BudgetForm.jsx:19` | One box for each category |
| The addresses | `budgetRoutes`, `server/src/modules/finance/routes/budget.routes.js:18` | `crudRoutes` plus submit, approve, reject, cancel |
| Total | `amounts`, `server/src/modules/finance/actions/BudgetActions.js:18` | The server adds up with `Money` |
| Create | `create`, `server/src/modules/finance/actions/BudgetActions.js:146` | Project not completed; one per project |
| Edit | `update`, `server/src/modules/finance/actions/BudgetActions.js:173` | Draft only, old version refused, editor remembered |
| Delete | `remove`, `server/src/modules/finance/actions/BudgetActions.js:205` | Only if never submitted |
| Status steps | `changeStatus`, `server/src/modules/finance/actions/BudgetActions.js:231` | Uses the shared `statusChange` |
| For other modules | `requireApprovedBudget`, `server/src/modules/finance/records/BudgetRecords.js:33` | Reads only |

**Who sees committed, used and available (D121).** Holding `finance.cost.read` is not enough: the role that gives it must also cover the project. Example: a procurement manager who is project manager of project B reads the budget of project A (their first role allows that) but its three figures show "Not shown". `BudgetActions` asks `ScopeService.allows` for this. **Viva:** the *scope* is the list of places a role is assigned to; the permission and the scope must come from the same role.

**Changed after you opened it (D112).** Every step sends the version on the screen. Example: a manager returns a budget, the officer changes it and submits again, and a second manager still looks at the old amounts. Their Approve gets `OLD_VERSION`, the page loads the new amounts and asks them to check again.

**Amounts in the audit log (D113).** The administrator sees who did what, but no amounts. The history on the budget page names the changed fields only.

| Step | Code | What happens |
|---|---|---|
| Which entries hold amounts | `budgetAuditRule`, `server/src/modules/finance/reports/budgetAuditRule.js:3` | Permission `finance.budget.read`; place: the project of the budget |
| Project of an older entry | `projectOf`, `server/src/modules/finance/records/BudgetRecords.js:24` | Reads only |

### M4.2 Invoices

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Suppliers sometimes bill for goods that never arrived.
- **Why we need it:** The company should pay only for what was ordered and accepted.
- **How to use it:** Enter the supplier bill. Press "Submit" to run matching. The finance manager approves.

**Rules and calculations.** remaining = accepted - already billed. Supplier, order line, price and quantity must all match. Checked again at approval. Invoice numbers are compared without spaces or symbols (F012).

> **Example:** Order 300, accepted 290, billed 300 at 1,920: 10 disputed = LKR 19,200. Correct bill: 290 x 1,920 = 556,800.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Invoices | `/invoices` | List |
| Invoice form | `/invoices/new` | Multi-line form |
| Invoice details and matching | `/invoices/:id` | Matching + approval |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/invoices` | - | - |
| Details | `GET /api/v1/invoices/:id` | - | - |
| Create draft | `POST /api/v1/invoices` | supplierId, supplierInvoiceNumber, purchaseOrderId, dates, deliveryCharge, lines[orderLineId, quantity, unitPrice] | - |
| Edit. A matched or mismatched invoice becomes DRAFT and its match result is cleared | `PATCH /api/v1/invoices/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/invoices/:id` | version | - |
| Submit (DRAFT, MISMATCH to MATCHED or MISMATCH) | `POST /api/v1/invoices/:id/submit` | - | Yes |
| Cancel (DRAFT, MATCHED, MISMATCH to CANCELLED) | `POST /api/v1/invoices/:id/cancel` | reason | - |
| Approve (MATCHED to APPROVED) | `POST /api/v1/invoices/:id/approve` | - | Yes |
| Void (APPROVED to VOID) | `POST /api/v1/invoices/:id/void` | reason | Yes |

**Example request:** `POST /api/v1/invoices`

```json
{ "supplierId": "...", "supplierInvoiceNumber": "LBS-2026-088", "purchaseOrderId": "...", "invoiceDate": "2026-12-26",
  "dueDate": "2027-01-25", "deliveryCharge": "0.00", "lines": [{ "orderLineId": "...", "quantity": "120", "unitPrice": "1920.00" }] }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/finance/pages/` | The screens above |
| Calls to the server | `client/src/modules/finance/api/invoiceApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/finance/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/finance/routes/invoice.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/finance/controllers/invoice.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/finance/actions/InvoiceActions.js` | Class `InvoiceActions`. Runs each action in one transaction |
| Model | `server/src/modules/finance/models/invoice.model.js` | Shape of the record in MongoDB |

**Database**

`invoices`: supplier bills. Must be unique or fast to find: supplier + clean number (active); due date + status.

| Field | Type |
|---|---|
| `number` | text, unique |
| `supplierId` | link to suppliers |
| `purchaseOrderId` | link to purchaseOrders |
| `projectId` | link to (optional) projects |
| `supplierInvoiceNumber` | text |
| `cleanInvoiceNumber` | text, calculated |
| `invoiceDate`, `dueDate` | date |
| `deliveryChargeCents` | money |
| `totalCents` | money, calculated |
| `paidCents` | money, calculated |
| `matchResult` | result of each check |
| `status` | status |
| `lines` | 1 to 20 material lines: orderLineId; materialId (link to materials) and a copy of its code, name and unit; quantity; unitPriceCents; amountCents, calculated; matchResult |

**Security**

| Permission | Who has it |
|---|---|
| `finance.invoice.read` | Procurement manager, Finance officer, Finance manager, Owner / auditor |
| `finance.invoice.record` | Finance officer |
| `finance.invoice.approve` | Finance manager. Not the person who did the previous step |
| `finance.invoice.void` | Finance manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `MATCH_FAILED` | Order, goods and bill do not agree |
| `EXCEEDS_ACCEPTED` | More than the accepted goods |
| `DUPLICATE_NUMBER` | This number or record already exists |
| `DISPUTE_OPEN` | The invoice has an open dispute |

**OOP.** **Single responsibility:** `threeWayMatch.js` only compares and never saves.

**Other modules**

- It calls: `OrderRecords.getLine`, `OrderRecords.addBilled`, `OrderRecords.addBilledDelivery`.
- It is called by: None.

**Transaction.** Invoice, order totals, delivery expense and audit together. If one part fails, everything is cancelled.

**Test it alone.** Unit test `threeWayMatch.js` with 121 and 120 billed, 120 accepted.

**Show it in the viva.** Try 121 bags: blocked. Correct to 120: approved.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M4.3 Invoice disputes

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Bill problems are discussed by phone and forgotten.
- **Why we need it:** A disputed bill must not be paid by accident.
- **How to use it:** Open the invoice. Press "Open dispute". Describe the problem. The finance manager resolves it.

**Rules and calculations.** An open dispute blocks approval. Resolving needs a result and a note.

> **Example:** Billed 300, accepted 290: dispute for 10 bags, LKR 19,200.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Invoice details and matching | `/invoices/:id` | Matching + approval |
| Invoice disputes | `/invoice-disputes` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| See invoice disputes | `GET /api/v1/invoice-disputes` | - | - |
| Details | `GET /api/v1/invoice-disputes/:id` | - | - |
| Create invoice disputes (opens the dispute) | `POST /api/v1/invoice-disputes` | invoiceId, reasonCode, description | - |
| Edit invoice disputes (while open) | `PATCH /api/v1/invoice-disputes/:id` | description, version | - |
| Resolve (OPEN to RESOLVED) | `POST /api/v1/invoice-disputes/:id/resolve` | result, note | - |
| Cancel (OPEN to CANCELLED) | `POST /api/v1/invoice-disputes/:id/cancel` | reason | - |

**Example request:** `POST /api/v1/invoice-disputes`

```json
{ "invoiceId": "...", "reasonCode": "QUANTITY", "description": "10 bags were not delivered" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/finance/pages/` | The screens above |
| Calls to the server | `client/src/modules/finance/api/invoiceDisputeApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/finance/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/finance/routes/invoiceDispute.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/finance/controllers/invoiceDispute.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/finance/actions/InvoiceDisputeActions.js` | Class `InvoiceDisputeActions`. Runs each action in one transaction |
| Model | `server/src/modules/finance/models/invoiceDispute.model.js` | Shape of the record in MongoDB |

**Database**

`invoiceDisputes`: problems with a bill. Must be unique or fast to find: number; invoice + status.

| Field | Type |
|---|---|
| `number` | text, unique |
| `invoiceId` | link to invoices |
| `reasonCode` | fixed list |
| `description` | text |
| `resolution` | result, note, by, time |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `finance.invoice.read` | Procurement manager, Finance officer, Finance manager, Owner / auditor |
| `finance.dispute.manage` | Finance officer |
| `finance.dispute.resolve` | Finance manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `DISPUTE_OPEN` | The invoice has an open dispute |
| `SAME_PERSON` | You cannot approve your own work |

**OOP.** **Encapsulation:** only the dispute action can resolve a dispute.

**Other modules**

- It calls: None outside M4.
- It is called by: None.

**Transaction.** Dispute and audit together. If one part fails, everything is cancelled.

**Test it alone.** Open a dispute, then try to approve the invoice: refused.

**Show it in the viva.** Open, resolve, then approve.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M4.4 Payments

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Bills are paid twice or too much.
- **Why we need it:** Every payment must reduce the correct debt once.
- **How to use it:** Open an approved invoice. Enter amount, date, method and reference. The finance manager posts.

**Rules and calculations.** Amount cannot pass the unpaid balance. Reference is unique for each method. No future dates. The system records payments. It does not move money.

> **Example:** Invoice 230,400. Pay 100,000: unpaid = 130,400. A second payment of 130,401 is refused.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Payments | `/payments` | List + side form |
| Payables aging | `/payables` | Report |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/payments` | - | - |
| Details | `GET /api/v1/payments/:id` | - | - |
| Create draft | `POST /api/v1/payments` | invoiceId, amount, paidDate, method, reference | - |
| Edit draft | `PATCH /api/v1/payments/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/payments/:id` | version | - |
| Post (DRAFT to POSTED) | `POST /api/v1/payments/:id/post` | - | Yes |
| Reverse (POSTED to REVERSED) | `POST /api/v1/payments/:id/reverse` | reason | Yes |

**Example request:** `POST /api/v1/payments`

```json
{ "invoiceId": "...", "amount": "100000.00", "paidDate": "2026-12-28", "method": "BANK_TRANSFER", "reference": "TEST-0001" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/finance/pages/` | The screens above |
| Calls to the server | `client/src/modules/finance/api/paymentApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/finance/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/finance/routes/payment.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/finance/controllers/payment.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/finance/actions/PaymentActions.js` | Class `PaymentActions`. Runs each action in one transaction |
| Model | `server/src/modules/finance/models/payment.model.js` | Shape of the record in MongoDB |

**Database**

`payments`: payments recorded. Must be unique or fast to find: method + clean reference (active); invoice.

| Field | Type |
|---|---|
| `number` | text, unique |
| `invoiceId` | link to invoices |
| `amountCents` | money |
| `paidDate` | date |
| `method` | fixed list |
| `reference` | text |
| `cleanReference` | text, calculated |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `finance.payment.read` | Finance officer, Finance manager, Owner / auditor |
| `finance.payment.prepare` | Finance officer |
| `finance.payment.post` | Finance manager. Not the person who did the previous step |
| `finance.payment.reverse` | Finance manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `EXCEEDS_BALANCE` | More than the unpaid amount |
| `DUPLICATE_NUMBER` | This number or record already exists |
| `SAME_PERSON` | You cannot approve your own work |

**OOP.** **Encapsulation:** the paid amount cannot be edited. It changes only through a posted payment.

**Other modules**

- It calls: None outside M4.
- It is called by: None.

**Transaction.** Payment, invoice balance and audit together. If one part fails, everything is cancelled.

**Test it alone.** Post two payments of 80,000 together on 130,400: one must fail.

**Show it in the viva.** Pay 100,000 and show 130,400 unpaid.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M4.5 Material expenses

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Transport and unloading costs are not included in project cost.
- **Why we need it:** The real cost is more than the material price.
- **How to use it:** Choose project and type. Enter amount and date. Submit. The finance manager approves.

**Rules and calculations.** A supplier's delivery charge comes only from the approved invoice, never typed here (D42). It belongs to the project of the order, also when the site request was closed and the goods became company stock (D63). Expenses are not part of the average material price.

> **Example:** Net material cost 363,280 + hired lorry 12,000 = project total 375,280.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Material expenses | `/material-expenses` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/material-expenses` | - | - |
| Details | `GET /api/v1/material-expenses/:id` | - | - |
| Create draft | `POST /api/v1/material-expenses` | projectId, type, amount, expenseDate, description | - |
| Edit draft | `PATCH /api/v1/material-expenses/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/material-expenses/:id` | version | - |
| Submit (DRAFT to SUBMITTED) | `POST /api/v1/material-expenses/:id/submit` | - | - |
| Approve (SUBMITTED to APPROVED) | `POST /api/v1/material-expenses/:id/approve` | - | Yes |
| Reject (SUBMITTED to DRAFT) | `POST /api/v1/material-expenses/:id/reject` | reason | - |
| Reverse (APPROVED to REVERSED) | `POST /api/v1/material-expenses/:id/reverse` | reason | Yes |
| Cancel (DRAFT to CANCELLED) | `POST /api/v1/material-expenses/:id/cancel` | reason | - |

**If it is rejected.** The record becomes a draft again and shows "Returned" with the person, time and reason. Correct it and submit again, or cancel it with a reason. It can never be deleted, because it was already submitted. The history keeps a copy of every submission.

**Example request:** `POST /api/v1/material-expenses`

```json
{ "projectId": "...", "type": "TRANSPORT", "amount": "12000.00", "expenseDate": "2026-12-26", "description": "Hired lorry to Site A" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/finance/pages/` | The screens above |
| Calls to the server | `client/src/modules/finance/api/materialExpenseApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/finance/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/finance/routes/materialExpense.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/finance/controllers/materialExpense.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/finance/actions/MaterialExpenseActions.js` | Class `MaterialExpenseActions`. Runs each action in one transaction |
| Model | `server/src/modules/finance/models/materialExpense.model.js` | Shape of the record in MongoDB |

**Database**

`materialExpenses`: delivery and other costs. Must be unique or fast to find: invoice, for delivery charges (active); project.

| Field | Type |
|---|---|
| `number` | text, unique |
| `type` | DELIVERY_CHARGE or other |
| `projectId` | link to (optional) projects |
| `invoiceId` | link to (optional) invoices |
| `amountCents` | money |
| `expenseDate` | date |
| `description` | text |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `finance.expense.read` | Project manager, Finance officer, Finance manager, Owner / auditor |
| `finance.expense.record` | Finance officer |
| `finance.expense.approve` | Finance manager. Not the person who did the previous step |
| `finance.expense.reverse` | Finance manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `SAME_PERSON` | You cannot approve your own work |
| `INVALID_INPUT` | A field is missing or wrong |

**OOP.** **Reuse:** the same expense records serve typed expenses and delivery charges.

**Other modules**

- It calls: `ProjectRecords.requireActiveProject`.
- It is called by: None.

**Transaction.** Expense and audit together. If one part fails, everything is cancelled.

**Test it alone.** Try to enter a purchase order delivery charge by hand: refused.

**Show it in the viva.** Add an expense and show the project total.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M4.6 Budget revisions

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Projects change, but the old budget is simply overwritten.
- **Why we need it:** Every change needs a reason, an approver and history.
- **How to use it:** Open the budget. Press "Request revision". Enter new amounts and a reason. The finance manager approves.

**Rules and calculations.** Only one waiting revision for each budget. The old budget stays valid until approval. The new total can never be below cost + expenses + commitments (D64).

> **Example:** 1,000,000 revised to 1,200,000. With 363,280 used, available rises from 636,720 to 836,720.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Budget details, revisions and overrides | `/budgets/:id` | Details + approval |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/budget-revisions` | - | - |
| Details | `GET /api/v1/budget-revisions/:id` | - | - |
| Create draft | `POST /api/v1/budget-revisions` | budgetId, categories, reason | - |
| Edit draft | `PATCH /api/v1/budget-revisions/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/budget-revisions/:id` | version | - |
| Submit (DRAFT to SUBMITTED) | `POST /api/v1/budget-revisions/:id/submit` | - | - |
| Approve (SUBMITTED to APPROVED) | `POST /api/v1/budget-revisions/:id/approve` | - | Yes |
| Reject (SUBMITTED to DRAFT) | `POST /api/v1/budget-revisions/:id/reject` | reason | - |
| Cancel (DRAFT to CANCELLED) | `POST /api/v1/budget-revisions/:id/cancel` | reason | - |

**If it is rejected.** The record becomes a draft again and shows "Returned" with the person, time and reason. Correct it and submit again, or cancel it with a reason. It can never be deleted, because it was already submitted. The history keeps a copy of every submission.

**Example request:** `POST /api/v1/budget-revisions`

```json
{ "budgetId": "...", "categories": [{ "category": "CEMENT", "amount": "800000.00" }, { "category": "STEEL", "amount": "400000.00" }], "reason": "Extra floor approved" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/finance/pages/` | The screens above |
| Calls to the server | `client/src/modules/finance/api/budgetRevisionApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/finance/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/finance/routes/budgetRevision.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/finance/controllers/budgetRevision.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/finance/actions/BudgetRevisionActions.js` | Class `BudgetRevisionActions`. Runs each action in one transaction |
| Model | `server/src/modules/finance/models/budgetRevision.model.js` | Shape of the record in MongoDB |

**Database**

`budgetRevisions`: changes to a budget. Must be unique or fast to find: number; one waiting per budget.

| Field | Type |
|---|---|
| `number` | text, unique |
| `budgetId` | link to budgets |
| `categories` | list of category and amount |
| `totalCents` | money, calculated |
| `reason` | text |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `finance.budget.read` | Procurement manager, Project manager, Finance officer, Finance manager, Owner / auditor |
| `finance.budget.prepare` | Finance officer |
| `finance.budget.approve` | Finance manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `SAME_PERSON` | You cannot approve your own work |
| `WRONG_STATUS` | This step is not possible in the current status |

**OOP.** **Encapsulation:** a budget changes only through an approved revision.

**Other modules**

- It calls: None outside M4.
- It is called by: None.

**Transaction.** Revision, budget and audit together. If one part fails, everything is cancelled.

**Test it alone.** Request two revisions: the second is refused.

**Show it in the viva.** Show available money before and after approval.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

## 5. Working with other components

Full details of each connection are in `MASTER_SYSTEM_GUIDE.md`, section 9.

### You start it and call others

| ID | Action | You call | If it fails |
|---|---|---|---|
| I11 | Approve an invoice | `OrderRecords.getLine` (M1), `OrderRecords.addBilled` (M1), `OrderRecords.addBilledDelivery` (M1) | Invoice stays MATCHED. No debt is created |
| I12 | Void an invoice | `OrderRecords.removeBilled` (M1), `OrderRecords.removeBilledDelivery` (M1) | Invoice stays APPROVED |
| I13 | Show the budget position | `RequestRecords.getCommitted` (M3), `OrderRecords.getUnbilledDelivery` (M1) | An error is shown, no partial figure |
| I15 | Check a material before using it | `MaterialRecords.requireActive` (M2), `MaterialRecords.get` (M2) | The form shows which line is wrong |
| I21 | Check a warehouse or project before using it | `StockRecords.requireActiveWarehouse` (M2), `ProjectRecords.requireActiveProject` (M3) | The form shows which field is wrong |
| I23 | Run the reconciliation check | `OrderRecords.getCheckFigures` (M1), `RequisitionRecords.getCheckFigures` (M1), `StockRecords.getCheckFigures` (M2), `TransitRecords.getCheckFigures` (M2), `RequestRecords.getCheckFigures` (M3), `SiteStockRecords.getCheckFigures` (M3) | An error is shown, no partial result |

### Others start it and call you

| ID | Action | Started by | Your method that runs |
|---|---|---|---|
| I1 | Approve a site request | M3 | `CostingService.getExpectedPrice`, `BudgetRecords.checkAndHold` |
| I3 | Issue a purchase order | M1 | `BudgetRecords.checkAndHold` |
| I4 | Post a goods receipt | M2 | `CostingService.record` |
| I5 | Reverse a goods receipt | M2 | `CostingService.reverse` |
| I6 | Dispatch material to a site | M2 | `CostingService.record` |
| I7 | Confirm a delivery at the site | M3 | `CostingService.record` |
| I8 | Decide about missing material | M2 | `CostingService.record` |
| I9 | Record use or waste | M3 | `CostingService.record` |
| I10 | Return material to the warehouse | M3, then M2 | `CostingService.record` |
| I16 | Transfer, count or post opening stock | M2 | `CostingService.record` |
| I20 | Reverse a dispatch, delivery, transfer, use, return or decision | M2 and M3 | `CostingService.reverse` |
| I24 | List what waits for my approval | M1 | `FinanceApprovals.getWaitingApprovals` |

When another component calls you, **your** record service checks **your** rules and changes **your** data, using their open transaction. If you refuse, their whole action is cancelled.

## 6. Demonstration, about 5 minutes

*Possible only after implementation. Practise with the demo data.*

1. Say in one sentence what your component does.
2. Try 121 bags: blocked. Correct to 120: approved.
3. Pay 100,000 and show 130,400 unpaid.
4. Show the budget position before and after an order.
5. Show one blocked action and explain which rule stopped it.
6. Open the code of "Approve invoice" and follow it from button to database.

## 7. Exercises

Try first, then open the answer.

### Calculations

<details><summary>100 bags at 1,000 and 100 at 1,200. Average?</summary>

220,000 / 200 = 1,100

</details>

<details><summary>Then 50 bags go to a site. Value that moves?</summary>

50 x 1,100 = 55,000

</details>

<details><summary>Accepted 290, billed 200 before. Largest new bill?</summary>

90

</details>

<details><summary>Invoice 556,800, paid 300,000. Unpaid?</summary>

256,800

</details>

<details><summary>Budget 500,000, cost 320,000, expenses 10,000, commitments 90,000. Available?</summary>

80,000

</details>

<details><summary>Due 1 March, today 5 April. Which group?</summary>

35 days: 31-60

</details>

### API and database

<details><summary>Which collection does invoices use, and which other collections does it point to?</summary>

`invoices`. It points to: `suppliers`, `purchaseOrders`, `projects`, `materials`.

</details>

<details><summary>What does `POST /api/v1/invoices/:id/approve` do, and which permission does it need?</summary>

It runs `InvoiceActions.approve`. Permission: `finance.invoice.approve`.

</details>

<details><summary>Which HTTP code do you get for wrong input, missing permission, a record that is not yours, and a broken business rule?</summary>

422, 403, 404 and 409.

</details>

<details><summary>Why does editing send a `version`?</summary>

If somebody else saved first, the version is old and the server answers 409, so their change is not lost.

</details>

### Debugging

For each problem say: what could cause it, and where would you look?

<details><summary>Project cost doubles after approving an invoice.</summary>

The invoice may add only its delivery charge. Material cost comes from the site receipt.

Look in: `InvoiceActions.js`, `CostingService.js`. *(planned file names)*

</details>

<details><summary>The average is slightly wrong after many movements.</summary>

Value must be moved from the running total, not calculated from a rounded unit price.

Look in: `averageCost.js`. *(planned file names)*

</details>

<details><summary>The same invoice is saved as "LBS-088" and "LBS 088".</summary>

The clean number and its unique index must be used.

Look in: `invoice.model.js`. *(planned file names)*

</details>

<details><summary>Stock changed although costing failed.</summary>

The same `session` was not passed to every call.

Look in: The calling action service, `TransactionRunner`. *(planned file names)*

</details>

### Find it in the code

*Available after implementation. The owner adds the correct file and line, then the others try it.*

1. Where does `InvoiceActions.approve` open its transaction?
2. Where is "not the same person" checked?
3. Which line sends the success record to the audit log?
4. Where are services given to `InvoiceDisputeActions` through the constructor?
5. Which test proves that a rollback leaves nothing behind?
6. Change one limit in `threeWayMatch.js`. Which test fails, and why? Then undo it.

## 8. Viva questions

### Your component

<details><summary>What is three-way matching?</summary>

Comparing the order, the accepted goods and the bill. All must agree before approval.

</details>

<details><summary>Why is a payment not a project cost?</summary>

The cost was recorded when the site received the material. A payment only reduces the debt.

</details>

<details><summary>Why use a weighted average?</summary>

Bags bought at different prices are mixed in the store. The average gives one fair price and is simple to explain.

</details>

<details><summary>Why store money as whole cents?</summary>

Computers store some decimals inexactly. Whole numbers are exact.

</details>

<details><summary>What if two people pay the same invoice together?</summary>

The balance is checked inside the transaction. Only payments that fit are saved.

</details>

<details><summary>Who pays for lost material?</summary>

The company, as a separate loss. The project pays only for what it received.

</details>

<details><summary>What happens when the budget is exceeded?</summary>

The action is blocked until a finance manager approves an override with a reason.

</details>

<details><summary>Does the system send money?</summary>

No. It records payments that were made outside the system.

</details>

### Security, OOP and errors

<details><summary>What is OOP, and where do you use it?</summary>

Organising code into classes that keep data and rules together. We use encapsulation (record services), dependency injection (constructors), inheritance (error classes) and polymorphism (PDF and CSV exporters).

</details>

<details><summary>What is the difference between authentication and authorization?</summary>

Authentication asks who you are (login). Authorization asks what you may do (permission and scope).

</details>

<details><summary>What is a transaction?</summary>

A group of changes that all succeed or all fail.

</details>

<details><summary>How are errors handled?</summary>

Services throw a typed error. One central handler turns it into a clear answer. Unexpected errors show only a request ID.

</details>

<details><summary>Why validate on the server when the form already checks?</summary>

Anybody can send a request without our form. The browser check is only for convenience.

</details>

<details><summary>How are passwords stored?</summary>

Only as an Argon2id hash. Nobody can read the original password.

</details>

<details><summary>Why does a record outside my scope return 404?</summary>

A 403 would confirm that the record exists.

</details>

<details><summary>What is a fake service?</summary>

A small stand-in used only in development and tests. The real service must pass the same tests.

</details>

## 9. Who did what

Filled only from real work. Write the truth, also when a teammate or an AI tool helped. Check it with the Git history.

| Date | Feature | Developer | Pull request | Help received (person or AI tool) | Can explain it alone? |
|---|---|---|---|---|---|
| 2026-12-25 | F3: settings check and server start | Sashorinth Nimalanathan (directed) | 4 | Claude Code wrote the code and tests | Not checked yet |
| 2026-12-25 | F5: transaction helper. F7: money helper | Sashorinth Nimalanathan (directed) | 5 | Claude Code wrote the code and tests | Not checked yet |
| 2026-12-25 | F12: repeat protection (1.4) | Owned by M4. Sashorinth Nimalanathan directed; Claude Code wrote the code and tests | 7 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F15: finance fakes and contract tests (1.5) | Owned by M4. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 9 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | Value of opening stock and the stock value report (1.6) | Owned by M4. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 12 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | M4.1 project budgets | Owned by M4. Sashorinth Nimalanathan directed and decided (D108 to D111); Claude Code wrote the code and tests | Not merged yet | Claude Code: code, tests and this text | Not checked yet |

## 10. Changes to this guide

| Date | Change |
|---|---|
| 2026-12-25 | First version, from the design. Everything is planned |
| 2026-12-25 | Added section 1.1 about step F3 |
| 2026-12-25 | Added sections 1.2 and 1.3 about steps F5 and F7. F3 marked Implemented |
| 2026-12-25 | Added section 1.4 about step F12 |
| 2026-12-26 | Added section 1.5 about step F15 |
| 2026-12-26 | Added section 1.6 |
| 2026-12-26 | M4.1 budgets |
| 2026-12-26 | Every step sends the version (D112); budget amounts in the audit log only for who may see the budget (D113) |
| 2026-12-29 | Costing of goods receipts and reversals, with M2.3 |
| 2026-12-29 | Costing of goods sent to a site and its reversal, with M2.4 (on `m2/material-issues`) |
| 2026-12-30 | Costing of site receipts, losses, returned found goods and their reversals (M3.4, on `m3/site-receipts`) |
