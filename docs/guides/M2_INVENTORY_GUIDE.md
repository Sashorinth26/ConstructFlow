# M2 Inventory guide

**Owner:** Member 2 (name not assigned yet)
**State on 2026-12-26:** materials (M2.1) and the warehouse records of M2.2 are Implemented (pull request 10). Stock balances, levels, movements and opening stock are Implemented (pull request 12). Every other inventory feature is PLANNED.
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

Inventory means stock. Your component knows **how much material is in each warehouse, and where every bag went**.

**Story:** A lorry brings 120 bags. Your component checks them, adds only the good ones to stock, sends material to the site, and follows any bag that goes missing on the way.

```mermaid
flowchart LR
  A[Purchase order] --> B[Goods receipt] --> C[Warehouse stock]
  C --> D[Material issue] --> E[On the way] --> F[Site]
  E --> G[Missing: discrepancy]
  F --> H[Return receipt] --> C
  C --> I[Transfer or count]
```

| Part | Names |
|---|---|
| Your folders | `server/src/modules/inventory/`, `client/src/modules/inventory/`, `shared/src/inventory/` |
| Your collections | `materials`, `warehouses`, `stockBalances`, `reservations`, `stockMovements`, `goodsReceipts`, `materialIssues`, `warehouseTransfers`, `stockAdjustments`, `returnReceipts`, `transitDiscrepancies` |
| Your action services | `MaterialActions`, `WarehouseActions`, `GoodsReceiptActions`, `MaterialIssueActions`, `WarehouseTransferActions`, `StockAdjustmentActions`, `ReturnReceiptActions`, `TransitDiscrepancyActions` |
| Your record services | `MaterialRecords`, `StockRecords`, `TransitRecords`, `InventoryApprovals` |
| Your calculations | `replenishment.js`, `stockRules.js` |
| Your difficult queries | `StockBalanceRepository`, `StockMovementRepository` |
| Your shared work for the team | The quantity helper, document numbers, demo data, the local database setup, and PDF and CSV exports |

### 1.1 Your database on your laptop (step F2)

**State:** Implemented (pull request 3). Tested by hand on **one** Windows laptop. The other members' laptops have not been tried.

**Words**

- **Docker** runs a program in a closed box on your computer, so everyone gets the same program and version.
- An **image** is the ready-made package to start from. Ours is `mongo:8.0.40`.
- A **container** is the running box. Ours is `constructflow-mongo-1`.
- A **volume** is the storage that keeps the data when the container is removed. Ours are `constructflow_mongo-data` and `constructflow_mongo-config`.
- A **replica set** is MongoDB's mode for keeping copies of the data. We have only one copy, but transactions work only in this mode.
- A **transaction** is a group of changes that are all saved, or none.

**First time**

1. Install Docker Desktop, open it and wait until it says it is running.
2. Open a terminal in the project folder (in VS Code: Terminal, New Terminal).
3. Start the database. The first start downloads about 320 MB and can take more than 10 minutes on a slow connection.

```bash
docker compose up -d --wait
```

`-d` lets it run in the background. `--wait` returns only when the database is ready and says `Healthy`.

**Every day** (all in the project folder)

| What you want | Command |
|---|---|
| Start | `docker compose up -d --wait` |
| See if it is running | `docker compose ps` |
| Stop. The data is kept | `docker compose down` |
| Read its messages when something is wrong | `docker compose logs mongo` |

After restarting the computer, open Docker Desktop and run the start command again.

**Careful:** `docker compose down -v` also **deletes the data**. Do not use any `docker ... prune` command: it can delete things of your other projects.

**Common problems**

| Message | Meaning | What to do |
|---|---|---|
| `failed to connect to the docker API` or similar | Docker Desktop is not running | Open it and wait |
| `port is already allocated` | Another program uses port 27017, perhaps a MongoDB installed on Windows | Stop that program, then start again |

**The address** for the server is in `.env.example`: `mongodb://127.0.0.1:27017/constructflow?replicaSet=rs0`. The server reads it from your `.env` file (step F3, M4 guide, section 1.1).

**Safety.** This database is **for development only**. It has no password, so `docker-compose.yml` opens it on `127.0.0.1`, which means this computer only. Any program on your computer can read it, so never put real company data in it. The demo database (MongoDB Atlas) **needs a login**, and its address must never be saved in Git.

**What was tested by hand** (under a separate temporary name, removed afterwards)

| Test | Result |
|---|---|
| First start, start again while running, start after removing the container | `Healthy` each time |
| Committed transaction | Both records saved. Nobody else saw them before the commit |
| Cancelled transaction | Nothing saved |
| Same check from inside the container | Replica set `rs0`, one primary member |
| Restart, and remove and create the container | The data was still there |
| A temporary database without a replica set | Refused: `Transaction numbers are only allowed on a replica set member or mongos` |
| The port through the computer's Wi-Fi and virtual network addresses | Connection refused. Not tried from a second device |

There is no automatic test for this yet.

**How the file works:** `docker-compose.yml` starts `mongod` with `--replSet rs0`. Its **health check**, a small command Docker repeats every 5 seconds, sets up the replica set the first time and reports healthy only when the database accepts writes.

### 1.2 Quantities (step F6)

**State:** Implemented (pull request 5) and tested. Tests: `shared/tests/quantity.test.js`, 49 tests. Also loaded once by hand in Microsoft Edge.

A quantity is kept as a whole number of **thousandths** (1.5 m³ is 1500) and travels as text (`"1.500"`).

| Unit | Most decimals (D71) |
|---|---|
| `BAG`, `NOS` (pieces) | 0 |
| `KG`, `M`, `M2`, `M3`, `L` | 3 |

A material may allow fewer decimals than its unit, never more.

| What | Code |
|---|---|
| Read typed text. Refuses numbers that are not text, words, negatives, zero, too many decimals and more than 1,000,000 (D72) | `Quantity.parse`, `shared/src/quantity.js:52` |
| Read a saved number | `fromThousandths`, `shared/src/quantity.js:73` |
| Only the same unit, never below zero | `add`, `shared/src/quantity.js:105`; `subtract`, `shared/src/quantity.js:111`; `compare`, `shared/src/quantity.js:117` |
| Show as text | `toText`, `shared/src/quantity.js:123` |

```js
const accepted = Quantity.parse('1.5', { unit: 'M3', field: 'lines.0.accepted' });
accepted.thousandths; // 1500
Quantity.parse('1.5', { unit: 'BAG' }); // refused: BAG must be a whole number.
```

A field that may be zero, such as "rejected", must say `allowZero: true`. A refused value throws `InputError` (`shared/src/inputError.js`), and the server answers 422 with the field name. Trailing zeros are accepted: `"5.000"` bags is 5 bags.

### 1.3 Document numbers (step F11)

**State:** Implemented (pull request 7) and Tested. Tests: `server/tests/numbering/numbers.test.js`, 7. No business record uses it yet.

Every document gets a number people can say, such as `PO-2026-0001`: prefix, year, running number. The prefixes are in `shared/src/documentNumbers.js` (D77). The year is the year in **Sri Lanka**, so numbering restarts at midnight there (18:30 UTC).

`NumberService.next(type)` (`server/src/common/numbering/NumberService.js:36`) does one thing:

1. It asks the database to **read and raise the counter in one step** (`counters`, one per prefix and year). Two requests can never get the same number, because no one can come between reading and raising.
2. It adds zeros up to four digits.

```js
const number = await numbers.next('purchaseOrders'); // BEFORE the transaction
await transactions.run(async (session) => { /* save the order with this number */ });
```

**Why before the transaction?** Inside, every user would wait for the same counter. So it refuses to run inside one. **Gaps are allowed:** a cancelled action has used up its number.

### 1.4 Your service contracts (step F15)

**State:** Implemented (pull request 9) and Tested. Tests: `server/tests/contracts/`.

A **fake** is a small stand-in for a service that is not written yet. It keeps its data in memory. A **contract test** states what the service must do: the fake passes it now, and your real service must pass the same tests later. Fakes are deleted at IC2.

Your fakes are `FakeMaterialRecords.js`, `FakeStockRecords.js` and `FakeTransitRecords.js` in `server/tests/fakes/inventory/`. Above each method a comment says what it takes, gives back and refuses. The field names are in `design/05_API_CONTRACT.md`, section 5, and were accepted (D82).

Reservation is per request line: `dispatch` uses the reservation of its line first and never the stock reserved for others.

**Your models** must name their collection, one of your own list in `scripts/lint-rules/collections.js` (F037).

## 2. What happens when you click a button

Example: the user presses **"Post receipt"**. *(Built on `m2/goods-receipts`. The walkthrough with real files and line numbers is in section 4, M2.3.)*

| Step | Where | What happens |
|---|---|---|
| 1 | React page | The button asks for confirmation, then calls `receiptApi.js` |
| 2 | `receiptApi.js` | Sends `POST /api/v1/goods-receipts/:id/post` with the security token and a key that stops repeats |
| 3 | Middleware | Checks: logged in? Token correct? Permission? Input valid? |
| 4 | Route handler | Reads the input, the user and the repeat key, then calls `GoodsReceiptActions.post` |
| 5 | Action service | Checks assignment, status and "different person". Opens one transaction |
| 6 | Inside the transaction | Asks `OrderRecords.lockForReceipt` and `addAccepted` of M1. Adds stock with `StockRecords.receive`. Asks `CostingService.record` of M4. Reserves the goods for an open site request. Changes the status to POSTED |
| 7 | Models | Mongoose saves the changes in MongoDB |
| 8 | Audit log | "Who did what" is saved in the same transaction |
| 9 | Commit | Everything becomes permanent together. On any error, nothing is saved |
| 10 | Back to React | The answer arrives. The list refreshes and the stock is now higher |

## 3. Difficult logic, step by step

These parts are special to you. Study them first.

### 3.1 On hand, reserved and available

`available = on hand - reserved`

| Event | On hand | Reserved | Available |
|---|---|---|---|
| Opening stock | 80 | 0 | 80 |
| Site request approved, 80 reserved | 80 | 80 | 0 |
| 120 bags accepted and reserved for the same request | 200 | 200 | 0 |
| 200 bags dispatched | 0 | 0 | 0 |

Reserved bags are still in the building, but they are promised to somebody.

### 3.2 Missing deliveries

| Event | In warehouse | On the way | At site | Company loss |
|---|---|---|---|---|
| Start | 200 | 0 | 0 | 0 |
| 100 dispatched | 100 | 100 | 0 | 0 |
| Site confirms 95 | 100 | 5 | 95 | 0 |
| Finance manager authorizes the loss | 100 | 0 | 95 | 5 |
| Replacement of 5 sent and confirmed | 95 | 0 | 100 | 5 |

The four numbers always add up to 200. No bag appears or disappears.

### 3.3 Two people, one last bag

10 bags are available. Two storekeepers send 8 at the same moment. The database changes stock only *if enough is available at that moment*. The first change leaves 2. The second finds only 2, so it is refused with `INSUFFICIENT_STOCK`. Without this check, stock would become -6.

### 3.4 Replenishment

`projected = available + incoming refill`. If projected is not above the reorder level, suggest `target - projected`.

On hand 200, reserved 120, incoming 20, reorder level 150, target 300: available = 80, projected = 100, suggestion = **200**.

## 4. Features

Every feature has the same headings, so you can find answers quickly. API answers follow the common shape in `design/05_API_CONTRACT.md`.

### M2.1 Materials

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes | Yes | pull request 10 |

- **Problem:** The same material has different names and units in different places.
- **Why we need it:** Quantities can be compared only when the unit is fixed.
- **How to use it:** Open Materials. Press "Add material". Choose category, unit and decimals. Save.

**Rules and calculations.** Unit and decimals are locked after the first use (D14). A used material is deactivated, never deleted. Inactive blocks only new work. Existing orders, deliveries and corrections can be finished (D61).

> **Example:** Cement: unit bag, 0 decimals, so 1.5 is refused. Sand: unit m³, 3 decimals, so 1.5 is saved as 1500 thousandths.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Materials | `/materials` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/materials` | - | - |
| Details | `GET /api/v1/materials/:id` | - | - |
| Create | `POST /api/v1/materials` | name, category, unit, decimals | - |
| Edit | `PATCH /api/v1/materials/:id` | changed fields, version | - |
| Deactivate (blocks new work only (D61)) | `POST /api/v1/materials/:id/deactivate` | reason | - |
| Activate | `POST /api/v1/materials/:id/activate` | - | - |

**Example request:** `POST /api/v1/materials`

```json
{ "name": "Portland cement 50 kg", "category": "CEMENT_CONCRETE", "unit": "BAG", "decimals": 0 }
```

**Answer:** `{ "data": { "id": "...", "code": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/inventory/pages/` | The screens above |
| Calls to the server | `client/src/modules/inventory/api/inventoryApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/inventory/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/inventory/routes/material.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/common/http/activation.js` | Reads the request and calls one action |
| Action service | `server/src/modules/inventory/actions/MaterialActions.js` | Class `MaterialActions`. Runs each action in one transaction |
| Model | `server/src/modules/inventory/models/material.model.js` | Shape of the record in MongoDB |

**Database**

`materials`: cement, steel, sand and so on. Must be unique or fast to find: code.

| Field | Type |
|---|---|
| `code` | text, unique |
| `name` | text |
| `category` | fixed list |
| `unit` | fixed list |
| `decimals` | 0 to 3 |
| `firstUsedAt` | time, locks unit and decimals |
| `active` | yes/no |

**Security**

| Permission | Who has it |
|---|---|
| `inventory.material.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Finance officer, Finance manager, Owner / auditor |
| `inventory.material.manage` | Warehouse manager |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `INVALID_INPUT` | A field is missing or wrong |
| `DUPLICATE_NUMBER` | This number or record already exists |
| `WRONG_STATUS` | This step is not possible in the current status |

**OOP.** **Encapsulation:** the unit lock is one rule in one place.

**Other modules**

- It calls: None outside M2.
- It is called by: M1 and M3 use `MaterialRecords.requireActive` for new work. M1, M3 and M4 use `MaterialRecords.get` for existing work. Requests for quotation (M1.3, on `m1/rfqs`) also use it when sent.

**Transaction.** One record and its audit entry. If one part fails, everything is cancelled.

**Test it alone.** Enter 1.5 bags: refused. Enter 1.5 m³: accepted.

**Show it in the viva.** Show why the unit field is locked on a used material.

**Code walkthrough**

**State:** Implemented (pull request 10) and Tested. Tests: `server/tests/api/masterData.test.js`, `client/src/tests/pages.test.jsx`, `e2e/pages.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The page | `MaterialListPage`, `client/src/modules/inventory/pages/MaterialListPage.jsx:25` | Gives columns and filters to the shared `RecordListPage` |
| The form | `MaterialForm`, `client/src/modules/inventory/components/MaterialForm.jsx:13` | A new material sends all fields; an edit sends only the changed ones and the version |
| The addresses | `materialRoutes`, `server/src/modules/inventory/routes/material.routes.js:12` | Made by `crudRoutes`: login, permission, input check |
| Create | `create`, `server/src/common/actions/MasterDataActions.js:141` | Takes the code `MAT-0001` first, then saves record and audit entry in one transaction |
| Edit | `update`, `server/src/common/actions/MasterDataActions.js:167` | Refuses an old version with 409 `OLD_VERSION`, so two people cannot overwrite each other |
| Unit rule | `check`, `server/src/modules/inventory/actions/MaterialActions.js:19` | Decimals fit the unit (D71); unit and decimals locked after first use (D14) |
| Other modules | `get`, `server/src/modules/inventory/records/MaterialRecords.js:43` | Passes the same contract tests as its fake |

**The nine categories** are in `shared/src/inventory/categories.js` (D85). **Unique names (D89).** No two materials, and no two warehouses, have the same name. Capital letters and spaces at the start and end do not count, and inactive records count. A material and a warehouse may share a name.

The rule is a **unique index** in the database (`server/src/common/database/uniqueName.js`). An **index** is a sorted list the database keeps; a unique one refuses a second equal value. A **collation** tells it how to compare; ours ignores capital letters. A check written only in the code would not be enough: two people saving at the same moment would both find no other record, and both would save.

When the database refuses, `#explain` in `server/src/common/actions/MasterDataActions.js` finds the record that has the name and puts the message at the **Name** field. A refused **code** is reported as `DUPLICATE_NUMBER`, not as a name. If old data already has two equal names, the server does not start: it names them and changes nothing. Tests: `server/tests/api/uniqueNames.test.js`, `server/tests/start/duplicateNames.test.js`.

An opening stock or a level setting sets `firstUsedAt` through `MaterialRecords.markUsed`, which locks unit and decimals (F055, fixed).

### M2.2 Warehouses and stock levels

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes | Yes | pull requests 10 and 12 |

- **Problem:** Nobody knows how much stock each warehouse really has.
- **Why we need it:** Buying and sending depend on correct stock.
- **How to use it:** The administrator creates the warehouse. The warehouse manager posts opening stock once, and sets reorder and target levels.

**Rules and calculations.** available = on hand - reserved. Opening stock needs a unit cost and is possible once per warehouse and material. A wrong one is reversed by **another** warehouse manager with a reason (D101). The cost goes to finance; no stock page or address shows it to anybody (D103, D105). Suggest = target - projected, if projected <= reorder level. An inactive warehouse accepts no new work, but its existing work can be finished (D61).

> **Example:** On hand 200, reserved 120: available 80. Incoming refill 20: projected 100. Reorder 150, target 300: suggest 200.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Warehouses | `/warehouses` | List + side form |
| Stock balances, opening stock, levels | `/stock` | List + side form |
| Stock movements | `/stock/movements` | List |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/warehouses` | - | - |
| Details | `GET /api/v1/warehouses/:id` | - | - |
| Create | `POST /api/v1/warehouses` | name, address | - |
| Edit | `PATCH /api/v1/warehouses/:id` | changed fields, version | - |
| Deactivate (refused while it holds stock. Blocks new work only (D61)) | `POST /api/v1/warehouses/:id/deactivate` | reason | - |
| Activate | `POST /api/v1/warehouses/:id/activate` | - | - |
| See stock balances (on hand, reserved, available) | `GET /api/v1/stock-balances` | - | - |
| Change stock balances settings | `PUT /api/v1/stock-balances/settings` | warehouseId, materialId, reorderLevel, targetLevel, version | - |
| Reverse a wrong opening stock | `POST /api/v1/opening-stock/:id/reverse` | reason | Yes |
| One balance with its history | `GET /api/v1/stock-balances/:id` | - | - |
| Create opening stock (once per warehouse and material) | `POST /api/v1/opening-stock` | warehouseId, materialId, quantity, unitCost | Yes |
| See stock movements | `GET /api/v1/stock-movements` | - | - |

**Example request:** `POST /api/v1/opening-stock`

```json
{ "warehouseId": "...", "materialId": "...", "quantity": "80", "unitCost": "1900.00" }
```

**Answer:** `{ "data": { "id": "...", "quantity": "80", "onHand": "80" }, "meta": { "requestId": "..." } }` (no cost)

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/inventory/pages/` | The screens above |
| Calls to the server | `client/src/modules/inventory/api/inventoryApi.js`, `stockApi.js` | Sends requests |
| Input rules | `shared/src/inventory/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/inventory/routes/warehouse.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/common/http/activation.js` | Reads the request and calls one action |
| Action service | `server/src/modules/inventory/actions/WarehouseActions.js` | Class `WarehouseActions`. Runs each action in one transaction |
| Model | `server/src/modules/inventory/models/warehouse.model.js` | Shape of the record in MongoDB |

**Database**

`warehouses`: storage places. Must be unique or fast to find: code.

| Field | Type |
|---|---|
| `code` | text, unique |
| `name`, `address` | text |
| `active` | yes/no |

`stockBalances`: how much is in each warehouse now. Must be unique or fast to find: warehouse + material.

| Field | Type |
|---|---|
| `warehouseId` | link to warehouses |
| `materialId` | link to materials |
| `onHandQuantity` | quantity |
| `reservedQuantity` | quantity |
| `reorderLevel` | quantity |
| `targetLevel` | quantity |

`reservations`: stock promised to a site request. Must be unique or fast to find: request line + balance.

| Field | Type |
|---|---|
| `stockBalanceId` | link to stockBalances |
| `siteRequestId` | link to siteRequests |
| `siteRequestLineId` | line |
| `quantity` | quantity |

`stockMovements`: history of every stock change. Must be unique or fast to find: source + line + type + balance; balance + time.

| Field | Type |
|---|---|
| `stockBalanceId` | link to stockBalances |
| `type` | fixed list |
| `signedQuantity` | quantity |
| `quantityAfter` | quantity |
| `sourceType`, `sourceId`, `sourceLineId` | source |
| `occurredAt` | time |

**Security**

| Permission | Who has it |
|---|---|
| `inventory.warehouse.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Finance manager, Administrator, Owner / auditor |
| `inventory.warehouse.manage` | Administrator |
| `inventory.stock.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Project manager, Finance manager, Owner / auditor |
| `inventory.stock.configure` | Warehouse manager |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `DUPLICATE_NUMBER` | This number or record already exists |
| `OLD_VERSION` | Somebody changed the record after you opened it |

**OOP.** **Encapsulation:** nobody can set stock directly. `StockRecords` offers only safe methods.

**Other modules**

- It calls: `CostingService.record` and `reverse`. Later, for replenishment: `OrderRecords.getOpenRefill`, `RequisitionRecords.getUnorderedRefill`.
- It is called by: M3 uses `StockRecords.reserve` and `release` when a site request is approved or closed (pull request 14). `getAvailable` is used by M1: a requisition shows the free stock of its warehouse (D123, pull request 15). Built for M3 too; no other screen uses it yet. M1.3 uses `getWarehouse` and `lockWarehouse` (on `m1/rfqs`).

**Reservations.** A reservation is one record for a request line and a stock balance. Every change also changes the balance, so two approvals at the same moment cannot take the same bags.

| Step | Code | What happens |
|---|---|---|
| Reserve | `reserve`, `server/src/modules/inventory/records/StockRecords.js:53` | Takes only what is free, maybe less than asked, or 0 |
| Give back | `release`, `server/src/modules/inventory/records/StockRecords.js:70` | Never more than the line holds |
| What is free | `getAvailable`, `server/src/modules/inventory/records/StockRecords.js:43` | On hand less reserved |

**Transaction.** Opening stock saves balance, movement and value together. If one part fails, everything is cancelled.

**Test it alone.** Post an opening stock twice: the second is refused. Replenishment suggestions are not built.

**Show it in the viva.** Post an opening stock, show the movement, and show that the stock page has no cost but the finance report does.

#### M2.2 code walkthrough

**Before posting,** the form asks once, for example "Post 1000 BAG of Test Cement at LKR 1,900.00 each to Central store?". The words come from the form only; the server is not asked for a cost. Cancel keeps what was typed. With no active material or warehouse, the form says what is missing and who can fix it.

**Posting an opening stock, in order.** A **transaction** saves all of these, or none:

1. The warehouse and the material are written to, so that a deactivation or an edit at the same moment conflicts.
2. The balance goes up and a movement is written.
3. Finance saves the value (`CostingService.record`).
4. The audit entry is saved, without the cost (D104).

A double click sends the same **Idempotency-Key** (a label of this one attempt), so the second gets the first answer. Two different attempts at the same moment meet a unique index, and one is refused.

**State:** Implemented (pull request 12) and Tested. Tests: `server/tests/api/stock.test.js`, `server/tests/contracts/`, `client/src/tests/stock.test.jsx`, `e2e/stock.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The stock page | `StockPage`, `client/src/modules/inventory/pages/StockPage.jsx:35` | List, filters, panel; one key for each posting |
| The forms | `OpeningForm`, `client/src/modules/inventory/components/StockForms.jsx:71` | Warehouse, material, quantity, unit cost |
| Movements | `StockMovementsPage`, `client/src/modules/inventory/pages/StockMovementsPage.jsx:38` | Every change, newest first |
| The addresses | `stockRoutes`, `server/src/modules/inventory/routes/stock.routes.js:19` | Permission, warehouse scope, input check, key |
| Posting | `postOpening`, `server/src/modules/inventory/actions/StockActions.js:166` | The one transaction |
| The quantity | `receive`, `server/src/modules/inventory/records/StockRecords.js:127` | Balance and movement; the same source counts once |
| Reversal | `reverseOpening`, `server/src/modules/inventory/actions/StockActions.js:237` | Another manager, a reason, quantity and value back |
| Levels | `setLevels`, `server/src/modules/inventory/actions/StockActions.js:271` | Target never below reorder (D106) |
| Warehouse with stock | `beforeDeactivate`, `server/src/modules/inventory/actions/WarehouseActions.js:17` | Refuses the deactivation (F054) |
| Lock of unit | `markUsed`, `server/src/modules/inventory/records/MaterialRecords.js:28` | Unit and decimals are fixed from now on |
| The warehouse list page | `WarehouseListPage`, `client/src/modules/inventory/pages/WarehouseListPage.jsx:19` | List and side panel |
| The warehouse addresses | `warehouseRoutes`, `server/src/modules/inventory/routes/warehouse.routes.js:10` | A storekeeper or warehouse manager sees only their own |

### M2.3 Goods receipts

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes (pull request 19, merged as `57fdd30`) | Yes | 57fdd30 |

- **Problem:** Deliveries are signed without checking, and damaged goods enter stock.
- **Why we need it:** Only good material that was ordered should become stock.
- **How to use it:** The storekeeper opens the order, presses "Receive goods", and enters delivered, accepted and rejected. The warehouse manager checks and posts.

**Rules and calculations.** delivered = accepted + rejected. A rejected quantity needs a reason. Accepted <= open order quantity (D18). Only accepted enters stock. Goods bought for an open request are reserved for it, and lower what is still being bought by the same number, in the same transaction (D57). If the request was closed, they become free stock (D58).

> **Example:** Ordered 120. Delivered 120, accepted 118, rejected 2. Stock rises by 118. Value rises by 118 x 1,920 = 226,560. Two bags are still open.

- The received date is today or earlier, and not before the order was issued (D155).
- One delivery note number for each order, ignoring case and extra spaces, until its receipt is reversed (D156).
- A receipt where everything was rejected can be posted. It changes nothing else (D157).
- Receiving is allowed for a project on hold and for inactive records, because it finishes existing work.
- Reversing gives back exactly what that receipt added, once. It is refused when the goods are billed or the stock is used or held for someone else. If some of the reserved goods were already sent to the site, the rest is taken from free stock, and only what was still reserved is bought again (D158).

**Screens**

| Screen | Address | Type |
|---|---|---|
| Goods receipts | `/goods-receipts` | List |
| Goods receipt form | `/goods-receipts/new` | Multi-line form |
| Goods receipt details | `/goods-receipts/:id` | Details + posting |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/goods-receipts` | - | - |
| Details | `GET /api/v1/goods-receipts/:id` | - | - |
| Create draft | `POST /api/v1/goods-receipts` | purchaseOrderId, deliveryNoteNumber, receivedDate, lines[orderLineId, delivered, accepted, rejected, reason] | - |
| Edit draft | `PATCH /api/v1/goods-receipts/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/goods-receipts/:id` | version | - |
| Post (DRAFT to POSTED) | `POST /api/v1/goods-receipts/:id/post` | version | Yes |
| Reverse (POSTED to REVERSED) | `POST /api/v1/goods-receipts/:id/reverse` | version, reason | Yes |

**Example request:** `POST /api/v1/goods-receipts`

```json
{ "purchaseOrderId": "...", "deliveryNoteNumber": "DN-5521", "receivedDate": "2026-12-25",
  "lines": [{ "orderLineId": "...", "delivered": "120", "accepted": "118", "rejected": "2", "reason": "Torn bags" }] }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/inventory/pages/ReceiptPages.jsx` | List, new and details |
| Form | `client/src/modules/inventory/components/ReceiptForm.jsx` | Delivery note, date and lines |
| Calls to the server | `client/src/modules/inventory/api/receiptApi.js` | Sends requests |
| Input rules | `shared/src/inventory/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/inventory/routes/receipt.routes.js` | Login, permission and validation for each address |
| Line rules | `server/src/modules/inventory/domain/receiptLines.js` | Delivered, accepted, rejected; no database |
| Action service | `server/src/modules/inventory/actions/GoodsReceiptActions.js` | Class `GoodsReceiptActions`. Runs each action in one transaction |
| Model | `server/src/modules/inventory/models/goodsReceipt.model.js` | Shape of the record in MongoDB |

**Database**

`goodsReceipts`: deliveries from suppliers (grn). Must be unique or fast to find: number; order.

| Field | Type |
|---|---|
| `number` | text, unique |
| `purchaseOrderId` | link to purchaseOrders |
| `warehouseId` | link to warehouses |
| `deliveryNoteNumber` | text |
| `receivedDate` | date |
| `status` | status |
| `lines` | 1 to 20 material lines: orderLineId; materialId (link to materials) and a copy of its code, name and unit; deliveredQuantity; acceptedQuantity; releasedQuantity, accepted for the site request (D58); rejectedQuantity; rejectReason |
| `noteKey`, `noteActive` | the delivery note without case and spaces; false once reversed |

**Security**

| Permission | Who has it |
|---|---|
| `inventory.receipt.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Finance officer, Finance manager, Owner / auditor |
| `inventory.receipt.prepare` | Storekeeper |
| `inventory.receipt.post` | Warehouse manager. Not the person who did the previous step |
| `inventory.receipt.reverse` | Warehouse manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `EXCEEDS_ORDER` | More than the order allows |
| `DUPLICATE_NUMBER` | This delivery note is already on a receipt of the order |
| `INSUFFICIENT_STOCK` | The received stock is used or reserved, so it cannot be taken back |
| `WRONG_STATUS` | The order is not open, or the status changed |
| `SAME_PERSON` | You cannot approve your own work |
| `HAS_DEPENDENT_RECORDS` | Later records depend on this one |

**OOP.** **Composition and dependency injection:** `GoodsReceiptActions` is built from the services it needs.

**Other modules**

- Posting calls: `OrderRecords.lockForReceipt` and `addAccepted` (M1), `CostingService.record` (M4), `RequestRecords.getLine`, `removeRequisitioned`, `addReserved` (M3).
- Reversing calls: `RequestRecords.removeReserved`, `addRequisitioned` (M3), `OrderRecords.removeAccepted` (M1), `CostingService.reverse` (M4).
- M1's order page lists the receipts of an order through `GET /api/v1/goods-receipts`.

**Transaction.** Order total, stock, movement, reservation, value and audit are saved together, or none. If one part fails, everything is cancelled.

**Test it.** `server/tests/api/receipts.test.js` (with the real services, needs Docker) and `client/src/tests/receipts.test.jsx`.

**Show it in the viva.** Receive 70 of 120 bags, then show that stock rose by 70 and is reserved for the request, the movement, the order (Partly received) and the site request.

**Code walkthrough: posting**

1. The route gets `POST /goods-receipts/:id/post` and checks login, permission and input (`server/src/modules/inventory/routes/receipt.routes.js`).
2. `post`, `server/src/modules/inventory/actions/GoodsReceiptActions.js` line 294. It runs inside `#decide` (line 263): access check, repeat key, status step (other person, version), then the work, all in one transaction.
3. `lockForReceipt`, `server/src/modules/procurement/records/OrderRecords.js` line 118, checks that the order is open and writes it, so that a cancel at the same moment cannot also pass.
4. `#receive`, `server/src/modules/inventory/actions/GoodsReceiptActions.js` line 306, does one line. A line with nothing accepted stops here.
5. `addAccepted` (`server/src/modules/procurement/records/OrderRecords.js` line 156) raises the accepted total and says how much was `released` for the site request.
6. `receive` (`server/src/modules/inventory/records/StockRecords.js` line 127) adds the stock and writes the movement.
7. `record` (`server/src/modules/finance/records/CostingService.js` line 48) reads the order price itself and writes the value. M2 never sees a price.
8. For a site request: what is being bought goes down, the stock is reserved, the request line goes up, all by the same number.
9. `receiptLines`, `server/src/modules/inventory/domain/receiptLines.js` line 13, holds the rules of the lines of a draft.

**Code walkthrough: reversing.** `#giveBack`, `server/src/modules/inventory/actions/GoodsReceiptActions.js` line 350: release the reservation, take the stock back (`reverseReceipt`, `server/src/modules/inventory/records/StockRecords.js` line 268), lower the accepted total, restore what is being bought, take the value back.

> **Ask yourself:** why does a reversal use the saved `releasedQuantity` and not the accepted quantity? Because the request may have needed less than was accepted, and only what was really reserved may be given back.

### M2.4 Material issues

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Issues: yes (pull request 20). Missing deliveries and replacements: no (on `m3/site-receipts`, not merged) | Partly: not every check has run since the last change (2026-12-30) | branch `m3/site-receipts` |

- **Problem:** Material leaves the warehouse without a record, or never arrives.
- **Why we need it:** The company must know where every bag is.
- **How to use it:** The storekeeper opens an approved request, presses "Send goods" and types the vehicle number and the quantities. A warehouse manager dispatches it. Free stock that arrived later is first reserved by the warehouse manager on the request page. The site engineer then confirms what arrived (M3's guide, M3.4).

**Rules and calculations (built).**

- Only what is **reserved** for the request line can be sent. A draft changes nothing; the dispatch checks again.
- After dispatch the goods are **on the way**: not in the warehouse, not at the site, and not yet a project cost.
- The value leaves the warehouse at the **average cost**. The last units take all that is left, so no cents stay behind.
- Reversing (only before the site confirms) gives back exactly the quantity and value. An open request gets the reservation back; after a closed one the goods are free stock.
- A project on hold gets no new dispatch, except the correct entry after a reversal (D62). The vehicle number is required (D160).
- **Unclaimed shortage** = approved - closed - (sent - lost - brought back) - reserved - being bought. The warehouse manager can reserve at most the smaller of this and the free stock (D159).

> **Example:** 200 needed, 80 reserved, 50 bags arrive and nothing is claimed. The manager reserves 50; only 70 can still be bought. If a requisition for all 120 was already submitted, nothing can be reserved.

**Missing deliveries (built).**

- What the site did not receive stays **in transit** in a missing-delivery record (number `TD-...`).
- The warehouse manager may confirm it as **found**. The finance manager **authorizes the loss** (from Open or Found), or **returns found goods to stock**. Whoever dispatched, received or found them cannot decide.
- A loss is a **company loss**, never a project cost. The request is short again. A second finance manager can reverse it, unless the goods were already replaced, reserved, bought or planned again. The record then returns to what it was before the decision (D167): **Found** only if the warehouse manager had confirmed the goods, otherwise **Open**, and the warehouse manager must confirm before the goods can return to stock.
- The page counts the **days** only while no decision was made.
- Returned goods come back at the value they left with. An open request gets them reserved again; after a closed one they are free stock (D165).
- For a closed request, lost or returned goods are given back to the material plan (F089).
- A **replacement** is a new issue after the decision, with one line, the same material, at most the missing quantity, and only one that counts (D166).
- A confirmed dispatch is not reversed. While something is missing without a decision, the answer is `DISCREPANCY_OPEN`.
- On a project on hold, a correct entry sends no more than the reversed dispatch (D164).

**Screens**

| Screen | Address | Type |
|---|---|---|
| Material issues | `/material-issues` | List |
| Material issue form | `/material-issues/new` | Multi-line form |
| Material issue details | `/material-issues/:id` | Details + dispatch |
| Site request details (stock of its warehouse, reserve) | `/site-requests/:id` | A part of M3's page |
| Missing deliveries | `/transit-discrepancies` | List + decision panel |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/material-issues` | - | - |
| Details | `GET /api/v1/material-issues/:id` | - | - |
| Create draft | `POST /api/v1/material-issues` | siteRequestId, vehicleNumber, correctsId, replacesDiscrepancyId, lines[requestLineId, quantity] | - |
| Edit draft | `PATCH /api/v1/material-issues/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/material-issues/:id` | version | - |
| Dispatch (DRAFT to DISPATCHED) | `POST /api/v1/material-issues/:id/dispatch` | version | Yes |
| Reverse (DISPATCHED to REVERSED) | `POST /api/v1/material-issues/:id/reverse` | version, reason | Yes |
| Stock of one request | `GET /api/v1/reservations/requests/:id` | - | - |
| Reserve free stock | `POST /api/v1/reservations` | siteRequestLineId, quantity, version | Yes |
| See missing deliveries | `GET /api/v1/transit-discrepancies` | - | - |
| Details | `GET /api/v1/transit-discrepancies/:id` | - | - |
| Confirm found (OPEN to FOUND) | `POST /api/v1/transit-discrepancies/:id/confirm-found` | version, note | Yes |
| Decide (OPEN, FOUND to LOSS_AUTHORIZED or RETURNED_TO_STOCK) | `POST /api/v1/transit-discrepancies/:id/decide` | version, decision, note | Yes |
| Reverse (LOSS_AUTHORIZED to FOUND or OPEN) | `POST /api/v1/transit-discrepancies/:id/reverse` | version, reason | Yes |

**Example request:** `POST /api/v1/material-issues`

```json
{ "siteRequestId": "...", "vehicleNumber": "LX-0000", "lines": [{ "requestLineId": "...", "quantity": "100" }] }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/inventory/pages/IssuePages.jsx` | List, new and details |
| Form | `client/src/modules/inventory/components/IssueForm.jsx` | Vehicle number and quantities |
| Calls to the server | `client/src/modules/inventory/api/issueApi.js` | Sends requests |
| Stock of a request (M3's page) | `client/src/modules/site/components/StockForRequest.jsx` | The figures and "Reserve free stock" |
| Input rules | `shared/src/inventory/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/inventory/routes/issue.routes.js` | Login, permission and validation for each address |
| Action services | `server/src/modules/inventory/actions/IssueActions.js`, `ReservationActions.js` | Classes `IssueActions` and `ReservationActions`. Each action is one transaction |
| Model | `server/src/modules/inventory/models/materialIssue.model.js` | Shape of the record in MongoDB |

**Database**

`materialIssues`: material sent to sites. Must be unique or fast to find: number; request; site + status; corrected record (active).

| Field | Type |
|---|---|
| `number` | text, unique |
| `siteRequestId` | link to siteRequests |
| `siteId` | link to sites |
| `projectId` | link to projects |
| `warehouseId` | link to warehouses |
| `vehicleNumber` | text |
| `replacesDiscrepancyId` | link to (optional) transitDiscrepancies |
| `correctsId` | link to (optional) materialIssues |
| `status` | status |
| `lines` | 1 to 20 material lines: requestLineId; materialId (link to materials) and a copy of its code, name and unit; dispatchedQuantity; receivedQuantity; missingQuantity |

`transitDiscrepancies`: material missing on the way. Unique: the number; one active record for each issue line. It holds no cost. Built for material issues; warehouse transfers are not built.

| Field | Type |
|---|---|
| `number` | text, unique |
| `materialIssueId` | link to (optional) materialIssues |
| `sourceLineId` | line |
| `materialId` | link to materials |
| `missingQuantity` | quantity |
| `note` | text: why it is missing |
| `siteReceiptId`, `requestLineId`, `siteId`, `projectId`, `warehouseId` | links |
| `dispatchedBy`, `reportedBy` | links to users |
| `foundBy` | link to (optional) users |
| `decision` | type, by, time, note |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `inventory.issue.read` | Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Owner / auditor |
| `inventory.issue.prepare` | Storekeeper |
| `inventory.issue.dispatch` | Warehouse manager. Not the person who did the previous step |
| `inventory.issue.reverse` | Warehouse manager. Not the person who did the previous step |
| `inventory.stock.reserve` | Warehouse manager |
| `inventory.stock.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Project manager, Finance manager, Owner / auditor |
| `inventory.discrepancy.read` | Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Finance manager, Owner / auditor |
| `inventory.discrepancy.confirmFound` | Warehouse manager |
| `inventory.discrepancy.decide` | Finance manager. Not the person who did the previous step |
| `inventory.discrepancy.reverse` | Finance manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `INSUFFICIENT_STOCK` | Not enough stock |
| `EXCEEDS_REQUEST` | More than the request or plan allows |
| `DISCREPANCY_OPEN` | Missing material is not decided yet |

**OOP.** **Composition and dependency injection:** `IssueActions` is built from the services of the other modules. It never touches their data itself.

**Other modules**

- Dispatch calls: `ProjectRecords.lockActiveSite` (M3), `StockRecords.lockWarehouse` and `dispatch` (M2), `RequestRecords.getLine`, `removeReserved`, `addDispatched` (M3), `CostingService.record` (M4).
- Reverse calls: `RequestRecords.removeDispatched`, `addReserved` (M3), `StockRecords.reverseDispatch` and `reserve` (M2), `CostingService.reverse` (M4).
- Reserving calls: `RequestRecords.getLine`, `addReserved` (M3), `ProjectRecords.lockActiveSite` (M3), `StockRecords.reserve` (M2).
- M3's site receipt calls `TransitRecords.getIssue`, `confirmIssue` and `undoConfirm`.
- A decision calls: `ProjectRecords.lockOpenSite`, `RequestRecords.addLost`, `removeLost` or `addBroughtBack` (M3), `StockRecords.receive` and `reserve` (M2), `CostingService.record` or `reverse` (M4). The class is `DiscrepancyActions`, `server/src/modules/inventory/actions/DiscrepancyActions.js`; the page is `client/src/modules/inventory/pages/DiscrepancyPage.jsx`.

**Transaction.** Stock, reservation, movement, request line, value and audit together. If one part fails, everything is cancelled.

**Test it.** `server/tests/api/issues.test.js`, `server/tests/api/issues.random.test.js` (random mixes with fixed seeds; need Docker) and `client/src/tests/issues.test.jsx`.

**Show it in the viva.** Reserve free stock, send a part, show stock, request and movement; then let another manager reverse it.

**Code walkthrough: dispatch**

1. The route gets `POST /material-issues/:id/dispatch` and checks login, permission and input (`server/src/modules/inventory/routes/issue.routes.js`, line 16).
2. `dispatch`, `server/src/modules/inventory/actions/IssueActions.js` line 387. It runs inside `#decide` (line 355): access check, repeat key, status step (other person, version), then the work, all in one transaction.
3. `#send` (line 340) does one line: the request is open, no more than is reserved.
4. `dispatch`, `server/src/modules/inventory/records/StockRecords.js` line 174, takes the stock and writes the movement.
5. `record` (`server/src/modules/finance/records/CostingService.js` line 48) moves the value from the warehouse to "in transit" (`#send`, line 91).

**Code walkthrough: reversing.** `#bringBack`, `server/src/modules/inventory/actions/IssueActions.js` line 468: `removeDispatched` (`server/src/modules/site/records/RequestRecords.js` line 163), `reverseDispatch` (`server/src/modules/inventory/records/StockRecords.js` line 228), reserve again if the request is open, and take the value back.

**Code walkthrough: reserving.** `reserve`, `server/src/modules/inventory/actions/ReservationActions.js` line 68: the request is open and unchanged, the project is not on hold, then both limits are read inside the transaction.

**Code walkthrough: deciding.** `decide`, `server/src/modules/inventory/actions/DiscrepancyActions.js` line 196, runs `#step` (line 149): repeat key, status, other person, site lock. A loss is `#lose` (line 211); a return to stock is `#takeBack` (line 228).

> **Ask yourself:** why is the shortage read again on the server, although the page already shows it? Because a requisition may have claimed it since the page was opened.

### M2.5 Warehouse transfers

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** One warehouse buys material that another already has.
- **Why we need it:** Moving stock is cheaper than buying.
- **How to use it:** Choose both warehouses, material and quantity. The manager dispatches. The other warehouse receives.

**Rules and calculations.** Only available stock can move. Value moves unchanged. Missing quantity becomes a discrepancy.

> **Example:** 50 sent, 48 received: 2 stay in transit until the decision.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Warehouse transfers | `/warehouse-transfers` | List + side form |
| Transfer details | `/warehouse-transfers/:id` | Details + receive |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/warehouse-transfers` | - | - |
| Details | `GET /api/v1/warehouse-transfers/:id` | - | - |
| Create draft | `POST /api/v1/warehouse-transfers` | fromWarehouseId, toWarehouseId, materialId, quantity, correctsId | - |
| Edit draft | `PATCH /api/v1/warehouse-transfers/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/warehouse-transfers/:id` | version | - |
| Dispatch (DRAFT to DISPATCHED) | `POST /api/v1/warehouse-transfers/:id/dispatch` | - | Yes |
| Receive (DISPATCHED to RECEIVED) | `POST /api/v1/warehouse-transfers/:id/receive` | receivedQuantity, missingQuantity, reason | Yes |
| Reverse (DISPATCHED, RECEIVED to REVERSED or DISPATCHED) | `POST /api/v1/warehouse-transfers/:id/reverse` | reason | Yes |

**Example request:** `POST /api/v1/warehouse-transfers`

```json
{ "fromWarehouseId": "...", "toWarehouseId": "...", "materialId": "...", "quantity": "50" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/inventory/pages/` | The screens above |
| Calls to the server | `client/src/modules/inventory/api/warehouseTransferApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/inventory/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/inventory/routes/warehouseTransfer.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/inventory/controllers/warehouseTransfer.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/inventory/actions/WarehouseTransferActions.js` | Class `WarehouseTransferActions`. Runs each action in one transaction |
| Model | `server/src/modules/inventory/models/warehouseTransfer.model.js` | Shape of the record in MongoDB |

**Database**

`warehouseTransfers`: material moved between warehouses. Must be unique or fast to find: number; corrected record (active); to warehouse + status.

| Field | Type |
|---|---|
| `number` | text, unique |
| `fromWarehouseId` | link to warehouses |
| `toWarehouseId` | link to warehouses |
| `materialId` | link to materials |
| `quantity` | quantity |
| `receivedQuantity` | quantity |
| `missingQuantity` | quantity |
| `correctsId` | link to (optional) warehouseTransfers |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `inventory.transfer.read` | Storekeeper, Warehouse manager, Finance manager, Owner / auditor |
| `inventory.transfer.prepare` | Storekeeper |
| `inventory.transfer.dispatch` | Warehouse manager. Not the person who did the previous step |
| `inventory.transfer.receive` | Warehouse manager |
| `inventory.transfer.reverse` | Warehouse manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `INSUFFICIENT_STOCK` | Not enough stock |
| `WRONG_STATUS` | This step is not possible in the current status |

**OOP.** **Reuse:** the same `StockRecords` methods serve issues, transfers and returns.

**Other modules**

- It calls: `CostingService.record`.
- It is called by: None.

**Transaction.** Each step saves stock, movement and value together. If one part fails, everything is cancelled.

**Test it alone.** Transfer more than available: refused.

**Show it in the viva.** Show stock in both warehouses before, during and after.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M2.6 Stock adjustments

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Physical stock and the system slowly become different.
- **Why we need it:** Decisions need the real quantity.
- **How to use it:** Count the material. Enter the counted quantity and reason. The manager posts.

**Rules and calculations.** Only for count differences, never to correct a goods receipt (D10). Difference is calculated by the server.

> **Example:** System 100, counted 97: difference = -3.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Stock adjustments | `/stock-adjustments` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/stock-adjustments` | - | - |
| Details | `GET /api/v1/stock-adjustments/:id` | - | - |
| Create draft | `POST /api/v1/stock-adjustments` | warehouseId, materialId, countedQuantity, reason | - |
| Edit draft | `PATCH /api/v1/stock-adjustments/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/stock-adjustments/:id` | version | - |
| Post (DRAFT to POSTED) | `POST /api/v1/stock-adjustments/:id/post` | - | Yes |

**Example request:** `POST /api/v1/stock-adjustments`

```json
{ "warehouseId": "...", "materialId": "...", "countedQuantity": "97", "reason": "MONTHLY_COUNT" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/inventory/pages/` | The screens above |
| Calls to the server | `client/src/modules/inventory/api/stockAdjustmentApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/inventory/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/inventory/routes/stockAdjustment.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/inventory/controllers/stockAdjustment.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/inventory/actions/StockAdjustmentActions.js` | Class `StockAdjustmentActions`. Runs each action in one transaction |
| Model | `server/src/modules/inventory/models/stockAdjustment.model.js` | Shape of the record in MongoDB |

**Database**

`stockAdjustments`: differences found by counting. Must be unique or fast to find: number.

| Field | Type |
|---|---|
| `number` | text, unique |
| `stockBalanceId` | link to stockBalances |
| `systemQuantity` | quantity |
| `countedQuantity` | quantity |
| `differenceQuantity` | quantity, calculated |
| `reason` | text |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `inventory.adjustment.read` | Storekeeper, Warehouse manager, Finance manager, Owner / auditor |
| `inventory.adjustment.prepare` | Storekeeper |
| `inventory.adjustment.post` | Warehouse manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `SAME_PERSON` | You cannot approve your own work |
| `OLD_VERSION` | Somebody changed the record after you opened it |
| `INSUFFICIENT_STOCK` | Not enough stock |

**OOP.** **Encapsulation:** the difference is calculated by the service, never accepted from the browser.

**Other modules**

- It calls: `CostingService.record`.
- It is called by: None.

**Transaction.** Balance, movement and value together. If one part fails, everything is cancelled.

**Test it alone.** Count less than the reserved quantity: check that the rule refuses it.

**Show it in the viva.** Post a difference of -3 and show the movement.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M2.7 Return receipts

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Unused material stays at the site and is forgotten.
- **Why we need it:** Good returned material can be used again.
- **How to use it:** Open a dispatched site return. Enter usable, unusable and missing. The manager posts.

**Rules and calculations.** usable + unusable + missing = returned quantity. Only usable enters stock and reduces the project cost (D12, D41).

> **Example:** 10 returned: 8 usable, 2 damaged. Stock rises by 8. The project keeps the cost of 2.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Return receipts | `/return-receipts` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/return-receipts` | - | - |
| Details | `GET /api/v1/return-receipts/:id` | - | - |
| Create draft | `POST /api/v1/return-receipts` | siteReturnId, usable, unusable, missing, reason | - |
| Edit draft | `PATCH /api/v1/return-receipts/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/return-receipts/:id` | version | - |
| Post (DRAFT to POSTED) | `POST /api/v1/return-receipts/:id/post` | - | Yes |
| Reverse (POSTED to REVERSED) | `POST /api/v1/return-receipts/:id/reverse` | reason | Yes |

**Example request:** `POST /api/v1/return-receipts`

```json
{ "siteReturnId": "...", "usable": "8", "unusable": "2", "missing": "0", "reason": "WET_BAGS" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/inventory/pages/` | The screens above |
| Calls to the server | `client/src/modules/inventory/api/returnReceiptApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/inventory/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/inventory/routes/returnReceipt.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/inventory/controllers/returnReceipt.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/inventory/actions/ReturnReceiptActions.js` | Class `ReturnReceiptActions`. Runs each action in one transaction |
| Model | `server/src/modules/inventory/models/returnReceipt.model.js` | Shape of the record in MongoDB |

**Database**

`returnReceipts`: material received back from sites. Must be unique or fast to find: number; site return (active).

| Field | Type |
|---|---|
| `number` | text, unique |
| `siteReturnId` | link to siteReturns |
| `warehouseId` | link to warehouses |
| `usableQuantity` | quantity |
| `unusableQuantity` | quantity |
| `missingQuantity` | quantity |
| `reason` | text |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `inventory.returnReceipt.read` | Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Owner / auditor |
| `inventory.returnReceipt.prepare` | Storekeeper |
| `inventory.returnReceipt.post` | Warehouse manager. Not the person who did the previous step |
| `inventory.returnReceipt.reverse` | Warehouse manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `INVALID_INPUT` | A field is missing or wrong |
| `WRONG_STATUS` | This step is not possible in the current status |

**OOP.** **Dependency injection:** site returns and costing are given to the class, not created inside it.

**Other modules**

- It calls: `SiteReturnRecords.markReceived`, `CostingService.record`.
- It is called by: None.

**Transaction.** Stock, site return, value and audit together. If one part fails, everything is cancelled.

**Test it alone.** Use a fake return of 10. Enter 8 + 1 + 0: refused, because the total is 9.

**Show it in the viva.** Receive 8 good and 2 damaged, then show the project cost.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

## 5. Working with other components

Full details of each connection are in `MASTER_SYSTEM_GUIDE.md`, section 9.

### You start it and call others

| ID | Action | You call | If it fails |
|---|---|---|---|
| I4 | Post a goods receipt | `OrderRecords.addAccepted` (M1), `RequestRecords.removeRequisitioned` (M3), `RequestRecords.addReserved` (M3), `CostingService.record` (M4) | Stock, order, allocation and value all stay as before |
| I5 | Reverse a goods receipt | `OrderRecords.removeAccepted` (M1), `RequestRecords.removeReserved` (M3), `RequestRecords.addRequisitioned` (M3), `CostingService.reverse` (M4) | Refused with `HAS_DEPENDENT_RECORDS` |
| I6 | Dispatch material to a site | `RequestRecords.addDispatched` (M3), `CostingService.record` (M4) | Material stays in the warehouse |
| I8 | Decide about missing material | `RequestRecords.addLost` (M3), `RequestRecords.addBroughtBack` (M3), `CostingService.record` (M4) | Discrepancy stays open |
| I10 | Return material to the warehouse | `CostingService.record` (M4), `SiteReturnRecords.markReceived` (M3) | The failed step changes nothing |
| I14 | Show replenishment suggestions | `OrderRecords.getOpenRefill` (M1), `RequisitionRecords.getUnorderedRefill` (M1) | An error is shown, no partial suggestion |
| I16 | Transfer, count or post opening stock | `CostingService.record` (M4) | Stock stays as before |
| I20 | Reverse a dispatch, delivery, transfer, use, return or decision | `RequestRecords.removeDispatched` (M3), `SiteReturnRecords.undoReceived` (M3), `RequestRecords.removeLost` (M3), `RequestRecords.removeBroughtBack` (M3), `CostingService.reverse` (M4) | Everything stays as it was before the reversal |

### Others start it and call you

| ID | Action | Started by | Your method that runs |
|---|---|---|---|
| I1 | Approve a site request | M3 | `StockRecords.reserve` |
| I7 | Confirm a delivery at the site | M3 | `TransitRecords.confirmIssue` |
| I15 | Check a material before using it | M1, M3 and M4 | `MaterialRecords.requireActive`, `MaterialRecords.get` |
| I18 | Close a site request | M3 | `StockRecords.release` |
| I20 | Reverse a dispatch, delivery, transfer, use, return or decision | M2 and M3 | `TransitRecords.undoConfirm` |
| I21 | Check a warehouse or project before using it | M1, M3 and M4 | `StockRecords.requireActiveWarehouse` |
| I22 | Show supplier performance | M1 | `StockRecords.getReceiptFacts` |
| I23 | Run the reconciliation check | M4 | `StockRecords.getCheckFigures`, `TransitRecords.getCheckFigures` |
| I24 | List what waits for my approval | M1 | `InventoryApprovals.getWaitingApprovals` |

When another component calls you, **your** record service checks **your** rules and changes **your** data, using their open transaction. If you refuse, their whole action is cancelled.

## 6. Demonstration, about 5 minutes

*Possible only after implementation. Practise with the demo data.*

1. Say in one sentence what your component does.
2. Post a receipt, then show stock, movement and order total.
3. Send 100, receive 95, then try a replacement before the decision.
4. Show one blocked action and explain which rule stopped it.
5. Open the code of "Post receipt" and follow it from button to database.

## 7. Exercises

Try first, then open the answer.

### Calculations

<details><summary>On hand 150, reserved 60. Available?</summary>

150 - 60 = 90

</details>

<details><summary>Delivered 100, rejected 7. How many enter stock?</summary>

100 - 7 = 93

</details>

<details><summary>System 240, counted 236. Difference?</summary>

-4

</details>

<details><summary>Available 40, incoming 30, reorder 100, target 250. Suggestion?</summary>

Projected 70, below 100: 250 - 70 = 180

</details>

<details><summary>60 sent, 57 received. How many need a decision?</summary>

3

</details>

<details><summary>Returned 20: usable 15, missing 1. Unusable?</summary>

20 - 15 - 1 = 4

</details>

### API and database

<details><summary>Which collection does goods receipts use, and which other collections does it point to?</summary>

`goodsReceipts`. It points to: `purchaseOrders`, `warehouses`, `materials`.

</details>

<details><summary>What does `POST /api/v1/goods-receipts/:id/post` do, and which permission does it need?</summary>

It runs `GoodsReceiptActions.post`. Permission: `inventory.receipt.post`.

</details>

<details><summary>Which HTTP code do you get for wrong input, missing permission, a record that is not yours, and a broken business rule?</summary>

422, 403, 404 and 409.

</details>

<details><summary>Why does editing send a `version`?</summary>

If somebody else saved first, the version is old and the server answers 409, so their change is not lost.

</details>

### Debugging

For each problem say: what could cause it, and where would you look?

<details><summary>Stock rises twice after one receipt.</summary>

Was the button pressed twice? Check the status check and the `Idempotency-Key`. A movement for the same line must be unique.

Look in: `GoodsReceiptActions.js`, `stockMovement.model.js`. *(planned file names)*

</details>

<details><summary>The balance says 95, but movements add up to 100.</summary>

Something changed the balance without a movement. Search for updates outside `StockRecords`.

Look in: `StockRecords.js`. *(planned file names)*

</details>

<details><summary>A storekeeper sees another warehouse.</summary>

The scope check or the list filter is missing.

Look in: `goodsReceipt.controller.js`, `common/auth`. *(planned file names)*

</details>

<details><summary>1.5 bags are accepted.</summary>

The unit's decimals are not checked on the server.

Look in: `shared/src/quantity.js`. *(planned file names)*

</details>

### Find it in the code

*Available after implementation. The owner adds the correct file and line, then the others try it.*

1. Where does `GoodsReceiptActions.post` open its transaction?
2. Where is "not the same person" checked?
3. Which line sends the success record to the audit log?
4. Where are services given to `GoodsReceiptActions` through the constructor?
5. Which test proves that a rollback leaves nothing behind?
6. Change one limit in `replenishment.js`. Which test fails, and why? Then undo it.

## 8. Viva questions

### Your component

<details><summary>Why does only accepted quantity enter stock?</summary>

Rejected goods belong to the supplier and cannot be used. Counting them would show stock that does not exist.

</details>

<details><summary>What is the difference between on hand and available?</summary>

On hand is in the building. Available is on hand minus what is promised to approved requests.

</details>

<details><summary>Why do you keep movements and a balance?</summary>

The balance is fast to read. Movements explain how it became that number. They must always agree.

</details>

<details><summary>Why not correct a wrong receipt with a stock adjustment?</summary>

The order and the cost would stay wrong. A linked reversal corrects all of them together.

</details>

<details><summary>How do you stop negative stock?</summary>

The change and the check happen in one database step, inside a transaction.

</details>

<details><summary>What happens to material that never arrives?</summary>

It stays in transit until the finance manager decides. Then it is found or becomes a company loss.

</details>

<details><summary>Is replenishment AI?</summary>

No. It is a simple formula using levels that a manager sets.

</details>

<details><summary>Why does your module not calculate costs?</summary>

M4 owns value. You report the quantity event and M4 records its value in the same transaction.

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
| 2026-12-25 | F11: document numbers (1.3) | Owned by M2. Sashorinth Nimalanathan directed; Claude Code wrote the code and tests | 7 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F15: inventory fakes and contract tests (1.4) | Owned by M2. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 9 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | M2.1 materials and the warehouse records of M2.2 | Owned by M2. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 10 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | M2.2 stock, levels, movements and opening stock | Owned by M2. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 12 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-29 | M2.3 goods receipts | Owned by M2. Sashorinth Nimalanathan set the task and decided D155 to D157; Claude Code wrote the code and tests | 19 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-29 | M2.4 material issues and reserving free stock | Owned by M2. Sashorinth Nimalanathan set the task and decided D158 to D160; Claude Code wrote the code and tests | 20 | Claude Code: code, tests and this text | Not checked yet |

## 10. Changes to this guide

| Date | Change |
|---|---|
| 2026-12-25 | First version, from the design. Everything is planned |
| 2026-12-25 | Added section 1.3 about step F11 |
| 2026-12-26 | Added section 1.4 about step F15 |
| 2026-12-26 | M2.1 and M2.2: walkthroughs for the built parts |
| 2026-12-26 | Unique names of materials and warehouses (D89) |
| 2026-12-26 | M2.2: stock and opening stock |
| 2026-12-26 | Opening stock and its reversal give their access check to `repeats.run` (D115); the active material and warehouse are now checked inside the work, so an honest repeat gets its first answer |
| 2026-12-29 | M2.3 goods receipts: as built, with walkthroughs (on `m2/goods-receipts`) |
| 2026-12-29 | M2.4 material issues: as built, with walkthroughs (on `m2/material-issues`) |
| 2026-12-30 | M2.4 missing deliveries and replacements built (on `m3/site-receipts`) |
| 2026-12-30 | A reversed loss returns to the state before the decision (D167); days only while undecided (on `m3/site-receipts`) |
