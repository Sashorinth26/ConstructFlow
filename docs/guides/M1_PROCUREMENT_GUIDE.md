# M1 Procurement guide

**Owner:** M1, a module ownership code. One person, Sashorinth Nimalanathan, develops for now (D69)
**State on 2026-12-29:** suppliers (M1.1) are Implemented (pull request 12), without performance and evaluations. Requisitions (M1.2, pull request 15), requests for quotation (M1.3, pull request 16) and quotations with their comparison (M1.4, pull request 17, merged as `c6dea89`) are Implemented. Purchase orders (M1.5) are built and Tested on `m1/purchase-orders`, not merged. Supplier evaluations are PLANNED. M1's shared work is in sections 1.1 to 1.8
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

Procurement means buying. Your component decides **what to buy, from whom, and at what price**, and keeps the official order.

**Story:** A site needs 200 bags of cement. The warehouse has only 80 free. Your component buys the missing 120: it asks three suppliers for prices, compares them fairly, and issues an official purchase order.

```mermaid
flowchart LR
  A[Approved shortage] --> B[Requisition] --> C[RFQ] --> D[Quotations] --> E[Comparison] --> F[Purchase order] --> G[Supplier evaluation]
  G -. rating .-> E
```

| Part | Names |
|---|---|
| Your folders | `server/src/modules/procurement/`, `client/src/modules/procurement/`, `shared/src/procurement/` |
| Your collections | `suppliers`, `requisitions`, `rfqs`, `quotations`, `purchaseOrders`, `supplierEvaluations` |
| Your action services | `SupplierActions`, `RequisitionActions`, `RfqActions`, `QuotationActions`, `PurchaseOrderActions`, `SupplierEvaluationActions` |
| Your record services | `SupplierRecords`, `RequisitionRecords`, `OrderRecords`, `ProcurementApprovals` |
| Your calculations | `supplierScoring.js`, `supplierPerformance.js` |
| Your difficult queries | `PurchaseOrderRepository` |
| Your shared work for the team | Login, sessions, users, permissions and scope, audit log, security settings, the line items editor and file uploads (Stage C) |

### 1.1 Your first shared work: step F1

F1 prepares the repository before any feature exists. Your part is the guards that keep the four modules apart.

| Part | State | Proof |
|---|---|---|
| Import border (T-A03) | Implemented and Tested | `scripts/lint-rules/tests/module-borders.test.js`, 92 tests |
| Database border (T-S05) | Implemented and Tested | `scripts/lint-rules/tests/data-borders.test.js`, 49 tests |
| `.github/` and `.claude/` files | Implemented | No automatic test. `checks.yml` passed on `main` |
| Secret scan before a push (F036) | Implemented | Tested by hand, see the master guide, section 15. No automatic test |

**What to explain in the viva:** how each rule finds a broken border, and what it cannot find. The master guide, section 4.1, shows the code, the files and the limits.

### 1.2 Audit log (step F10)

**State:** Implemented (pull request 6) and Tested. Tests: `server/tests/auth/audit.test.js`, 17.

The **audit log** is a diary of who did what, when, and with which result. Lines are only added, never changed.

All in `server/src/common/audit/AuditService.js`:

| Method | Line | What it does |
|---|---|---|
| `write(entry, session)` | 87 | Saves a success **inside** the transaction. Without an open transaction it throws. If the action is cancelled, the success line disappears too |
| `writeRefused(entry)` | 96 | Saves a refusal or failure **on its own**, so it stays after a cancelled transaction (T-A05) |
| `refuseChange` | 32, 45 to 50 | Every Mongoose way to change or delete an entry throws |
| `withoutSecrets` | 56 | Removes passwords, tokens and cookies before saving |

A **transaction** is a group of database changes that all happen or none happen. **Limit:** someone with direct database access can still change entries. The security plan lists a hash chain as a later idea.

### 1.3 Users, login and sessions (step F8)

**State:** Implemented (pull request 6) and Tested. The screens are step F13, section 1.5. Tests: `login.test.js`, `users.test.js` and `createAdmin.test.js` in `server/tests/auth/`.

A **hash** is a one-way fingerprint: you can check a password against it, but not read the password back. A **session** is the server's memory that you are logged in. A **cookie** is the small value the browser sends back with every request.

What happens at login (`server/src/common/auth/AuthActions.js`, `login`, line 60):

1. The address limit counts the try (20 wrong in 15 minutes).
2. `#takeAttempt` (line 33) counts the try on the account **in one database step, before** the password is checked. So 15 tries at the same moment still get only 5.
3. The password is checked with Argon2id (`passwords.js`, line 17). An unknown email is checked against a dummy hash and gets the same answer.
4. In one transaction: a new session (`SessionService.js`, `create`, line 47) and the audit entry.
5. The browser gets the cookie (HttpOnly, Secure, SameSite=Strict). Only a hash of its token is saved.

On each later request `load` (line 69) reads the session and the user again. It ends the session after 30 minutes without activity, after 8 hours, or when the user is inactive.

**CSRF** means another website making your browser send a request. Two locks: the request must come from our own address (`security/origin.js`), and must carry the CSRF token that only our pages can read. Login has no token, because there is no session yet; the origin check protects it.

**Temporary password:** made by the server, returned once, saved only as a hash. Until it is changed, only change-password, me and logout work.

**Users and D60** (`UserActions.js`): nobody changes their own roles, places or active state (`#refuseSelf`, line 158); administrator is never combined; the last active administrator stays. `#lockAdmins` (line 139) writes to **every** active administrator first, so when two remove each other at once, the database lets one through and the other is repeated and refused (T-G17).

**First administrator:** `npm run create-admin`. It asks for name, email and the password twice, and does not show the password. The question is given to Node's `readline` as its prompt (`scripts/create-admin.js`, `createPrompter`), because `readline` draws the line again after Backspace or an arrow key. Before this fix it wrote `>` over the question (F050). A test in `createAdmin.test.js` reads the screen as a terminal would.

**One email rule** (`shared/src/email.js`): the login, user management and `create-admin` use the same one, so nobody can be created with an address the login would refuse, such as `admin@constructflow`.

Addresses, under `/api/v1`: `/auth/login`, `/auth/logout`, `/auth/me`, `/auth/change-password`, `/auth/sessions`, `/users`, `/audit-logs` (`design/05_API_CONTRACT.md`). A list answers `{ data: [...], meta: { requestId, total, page, pageSize } }`.

**Limits:** the address limit is kept in memory and starts again when the server restarts. The common password list is short (D75).

### 1.4 Permission and scope (step F9)

**State:** Implemented (pull request 6) and Tested on test routes. No module records exist yet. Tests: `server/tests/auth/access.test.js`, 32.

Two different questions: **permission** (may your role do this?) gives 403 when not. **Scope** (is this record in your place?) gives 404 when not, so the record's existence is not revealed.

A route says both, or the server does not start (`access.js`, `checkRoute`, line 30):

```js
{ method: 'get', path: '/test-issues/:id',
  access: permission('test.issue.read'),     // or PUBLIC, LOGGED_IN
  places: ['warehouse', 'site'],             // or noPlace('why none')
  async handler(req, res) {
    await req.scope.require({ warehouse: issue.warehouseId, site: issue.siteId });
  } }
```

`ScopeService.js`: the table `LIMITED` (line 11) says which kinds of place limit which role. `require` (line 68) passes when **one** of your roles, with its own places, sees **all** places of the record. `filter` (line 119) is the same rule for lists. `guard` (`access.js`, line 40) keeps only the roles that give this permission, so one role never borrows another's scope (D76).

**Numbers and repeats:** your actions take a number with `numbers.next` (M2 guide, 1.3) and, on routes with a key, use `repeats.run` (M4 guide, 1.4).

**For module owners:** call `req.scope` in every route that has places. Nothing notices if you forget (F041); only the addresses made by `crudRoutes` check it for you. Add your permissions to `PERMISSIONS` in `shared/src/roles.js`, or ask M1.

### 1.5 Login and password pages (step F13)

**State:** Implemented (pull request 8) and Tested. Tests: `client/src/tests/login.test.jsx` (7) and `e2e/website.spec.js`.

| File in `client/src/auth/` | What it does |
|---|---|
| `LoginPage.jsx`, `LoginPage` line 17 | Email and password. A wrong login shows the server's one general sentence, without a request ID (D80) |
| `ChangePasswordPage.jsx`, line 37 | Replaces a temporary password, or changes your own. Asks for the new one twice |
| `useCurrentUser.js`, line 10 | Asks `/auth/me` who is logged in. The answer is kept in memory only |
| `useCurrentUser.js`, `forgetUser` line 34 | Removes everything remembered about the user after a logout or an ended session |
| `RequireLogin.jsx`, line 8 | Sends a visitor to the login page, and a temporary password to the change page |
| `PermissionGuard.jsx`, line 8 | Shows content only to a role with the permission. No real page needs it yet |

**Input rules in one place:** `shared/src/authSchemas.js` holds `loginSchema` (line 17) and `changePasswordSchema` (line 20). The server checks with them (`auth.routes.js`), and the website uses the same ones to mark a field before sending (F045, D79). The website also asks for at least 12 characters; the server alone checks for common passwords.

**Logo.** `AuthLayout.jsx` shows the whole logo with its words inside the white card, on the login and the password pages.

**Hiding is not security.** `RequireLogin` and `PermissionGuard` run in the browser, where anybody can change them. The server checks every request again. The browser test sends `GET` and `POST /api/v1/users` as a site engineer and gets 403.

### 1.6 Collection owners, status changes and contracts (steps F037, F14, F15)

**State:** Implemented (pull request 9) and Tested. Tests: `data-borders.test.js`, `statusChange.test.js` and `server/tests/contracts/`.

**Collection owners (F037).** `scripts/lint-rules/collections.js` lists the 40 collections of `design/04` by module. Every model in a module must write its collection name, and it must be one of its own:

```js
const schema = new mongoose.Schema({ name: String }, { collection: 'suppliers' });
export default mongoose.model('Supplier', schema);
```

The schema must be made in the model file, so that the name can be read without running the code (`data-borders.js`, `namesItsCollection` line 81).

**`statusChange` (F14).** `server/src/common/auth/statusChange.js`, `statusChange` line 46. You describe your record once, when the server starts: its scope rule and, for each action, the permission, the statuses, and whether another person or a reason is needed. A missing permission or scope rule stops the start (T-S06). In your action service, inside the transaction, you read the record and call `apply` (line 58). It checks role, place, status, person and reason, asks you to save, and writes the audit entry. A submit keeps a full copy of the record. Stock, money and everything else stay in your own service.

**Your part of the contracts (F15).** `FakeOrderRecords.js`, `FakeRequisitionRecords.js` and `FakeSupplierRecords.js` in `server/tests/fakes/procurement/`. When you write the real service, add it to the matching file in `server/tests/contracts/`: it must pass the same tests.

### 1.7 Users page, history and real warehouses

**State:** Implemented (pull request 10) and Tested. Tests: `server/tests/api/masterData.test.js`, `client/src/tests/pages.test.jsx`, `e2e/pages.spec.js`.

| Part | Code | What it does |
|---|---|---|
| Users page | `UsersPage`, `client/src/admin/UsersPage.jsx:68` | List, search, filters, add, edit, deactivate, activate, temporary password |
| Temporary password | `create`, `client/src/admin/UsersPage.jsx:74` | Shown once in a dialog, kept only on screen |
| History (D87) | `of`, `server/src/common/audit/HistoryService.js:25` | Who did what and when, from the audit log. Successes only, names and never emails |
| Real warehouses (F038) | `#requirePlaces`, `server/src/common/auth/UserActions.js:52` | An unknown or inactive warehouse cannot be newly assigned (D88). One the user already has stays |

**D60 on screen:** for your own account the roles and places are locked and there is no "Deactivate". This only helps; the server refuses it too.

**Still open:** project and site IDs are not checked, because projects do not exist (F038).

### 1.8 Projects and sites of a user; scope of a site engineer

**State:** Implemented (pull request 11) and Tested. Tests: `server/tests/api/projects.test.js`.

- **F038 is complete:** `UserActions` accepts a new warehouse, project or site only when it exists and is open (D88, D94). What a user already has stays.
- **F039 is complete:** `ScopeService` gets the sites of a project from M3, so a project manager sees the records of their sites.
- **D121:** `ScopeService.allows(user, permission, places)` answers for one permission with only the roles that give it, and their places. Use it for every part of an answer that needs a permission of its own, such as a cost. Never decide this from the user's roles alone (F078).
- **D92:** `ScopeService` also limits a site engineer by project: only projects with one of their sites.
- The Users page has boxes for projects and sites.

## 2. What happens when you click a button

Example: the user presses **"Issue order"**. *(Planned journey. Real code and line numbers are added after implementation.)*

| Step | Where | What happens |
|---|---|---|
| 1 | React page | The button asks for confirmation, then calls `purchaseOrderApi.js` |
| 2 | `purchaseOrderApi.js` | Sends `POST /api/v1/purchase-orders/:id/issue` with the security token and a key that stops repeats |
| 3 | Middleware | Checks: logged in? Token correct? Permission? Input valid? |
| 4 | Controller | Reads the input and the user, then calls `PurchaseOrderActions.issue` |
| 5 | Action service | Checks assignment, status and "different person". Opens one transaction |
| 6 | Inside the transaction | Checks that the status is APPROVED. Asks `RequestRecords.getCommitted` of M3 with the order prices and `BudgetRecords.checkAndHold` of M4. Changes the status to ISSUED |
| 7 | Models | Mongoose saves the changes in MongoDB |
| 8 | Audit log | "Who did what" is saved in the same transaction |
| 9 | Commit | Everything becomes permanent together. On any error, nothing is saved |
| 10 | Back to React | The answer arrives. The list refreshes and the order is now ISSUED |

## 3. Difficult logic, step by step

These parts are special to you. Study them first.

### 3.1 Supplier scoring

Three things are compared: price (50 points), delivery days (30) and rating (20).

| | Price | Days | Rating | Price points | Delivery points | Quality points | Score |
|---|---|---|---|---|---|---|---|
| A | 1,950 | 5 | 4.5 | 50 x 1900/1950 = 48.72 | 30 x 3/5 = 18.00 | 20 x 4.5/5 = 18.00 | **84.7** |
| B | 1,900 | 7 | 4.0 | 50 x 1900/1900 = 50.00 | 30 x 3/7 = 12.86 | 20 x 4.0/5 = 16.00 | **78.9** |
| C | 1,920 | 3 | 4.8 | 50 x 1900/1920 = 49.48 | 30 x 3/3 = 30.00 | 20 x 4.8/5 = 19.20 | **98.7** |

The best value in each column gets full points. Others get a share. With several materials, "price" is the total of the whole quotation, including the delivery charge.

### 3.2 Ordered, accepted and billed

Every order line keeps three totals: `billed <= accepted <= ordered`.

| Event | Ordered | Accepted | Billed | Can still receive | Can still bill |
|---|---|---|---|---|---|
| Order issued | 120 | 0 | 0 | 120 | 0 |
| 70 arrive and are accepted | 120 | 70 | 0 | 50 | 70 |
| Supplier bills 70 | 120 | 70 | 70 | 50 | 0 |
| 50 more arrive | 120 | 120 | 70 | 0 | 50 |

M2 asks for "accepted" to change, and M4 asks for "billed" to change. Only your `OrderRecords` changes them.

### 3.3 Order quantity and request allocation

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

## 4. Features

Every feature has the same headings, so you can find answers quickly. API answers follow the common shape in `design/05_API_CONTRACT.md`.

### M1.1 Suppliers

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes, without performance and evaluations | Yes, the built part | pull request 12 |

- **Problem:** Staff keep supplier details in different notebooks and phones.
- **Why we need it:** Orders, prices and bills must all point to one correct supplier.
- **How to use it:** Open Suppliers. Press "Add supplier". Fill the side form. Save.

**Rules and calculations.** Code is created by the system (`SUP-0001`, D98) and never reused. No two suppliers have the same name (D99). Name, contact person, phone and one category are required (D102); categories are the list of materials (D100). An inactive supplier cannot get new quotations or orders, but old bills can still be paid (D39). Rating is calculated, never typed (D34).

> **Example:** 10 completed orders, 9 on time: on-time rate = 9 / 10 x 100 = 90%. Evaluations 4.50 and 4.70: rating = 4.60. No evaluations: 3.0 is used for scoring and "New" is shown (D51). **Only "New" exists now:** no rating or rate is calculated yet (F063).

**Screens**

| Screen | Address | Type |
|---|---|---|
| Suppliers | `/suppliers` | List + side form |
| Supplier details and performance | `/suppliers/:id` | Details |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/suppliers` | - | - |
| Details | `GET /api/v1/suppliers/:id` | - | - |
| Create | `POST /api/v1/suppliers` | name, contactName, phone, categories; email, address | - |
| Edit | `PATCH /api/v1/suppliers/:id` | changed fields, version | - |
| Deactivate (blocks new quotations and orders only) | `POST /api/v1/suppliers/:id/deactivate` | reason | - |
| Activate | `POST /api/v1/suppliers/:id/activate` | - | - |
| Performance (**not built**, F063) | No address yet | - | - |

**Example request:** `POST /api/v1/suppliers`

```json
{ "name": "Lanka Build Supplies", "contactName": "N. Perera", "phone": "011 234 5678", "categories": ["CEMENT_CONCRETE"] }
```

**Answer:** `{ "data": { "id": "...", "code": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/procurement/pages/` | The screens above |
| Calls to the server | `client/src/modules/procurement/api/supplierApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/procurement/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/procurement/routes/supplier.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/procurement/actions/SupplierActions.js` | Class `SupplierActions`. Runs each action in one transaction |
| Model | `server/src/modules/procurement/models/supplier.model.js` | Shape of the record in MongoDB |

**Database**

`suppliers`: companies we buy from. Must be unique or fast to find: code.

| Field | Type |
|---|---|
| `code` | text, unique |
| `name` | text |
| `contactName`, `phone`, `email`, `address` | text |
| `categories` | list |
| `ratingHundredths` | number, calculated |
| `ratingCount` | number |
| `active` | yes/no |

**Security**

| Permission | Who has it |
|---|---|
| `procurement.supplier.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Finance officer, Finance manager, Owner / auditor |
| `procurement.supplier.manage` | Procurement officer, Procurement manager |
| `procurement.supplier.deactivate` | Procurement manager |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `DUPLICATE_NUMBER` | This number or record already exists |
| `OLD_VERSION` | Somebody changed the record after you opened it |
| `INVALID_INPUT` | A field is missing or wrong |

**OOP.** **Encapsulation:** only `SupplierRecords` decides whether a supplier can be used.

**Other modules**

- It calls: `AuditService.write`.
- It is called by: M1 only, through `SupplierRecords.requireActive`.

**Transaction.** One record and its audit entry. If one part fails, everything is cancelled.

**Test it alone.** Create a supplier, deactivate it, then try to add a quotation for it: it must be refused.

**Show it in the viva.** Add a supplier, try the same name again, then deactivate it and show the history.

**Code walkthrough**

**State:** Implemented (pull request 12) and Tested. Tests: `server/tests/api/suppliers.test.js`, `client/src/tests/stock.test.jsx`, `e2e/stock.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The list | `SupplierListPage`, `client/src/modules/procurement/pages/SupplierListPage.jsx:24` | Uses the shared `RecordListPage`; a row opens the details page |
| One supplier | `SupplierDetailPage`, `client/src/modules/procurement/pages/SupplierDetailPage.jsx:20` | Facts, edit panel, deactivate, activate, history |
| The addresses | `supplierRoutes`, `server/src/modules/procurement/routes/supplier.routes.js:12` | `crudRoutes` plus `activationRoutes` |
| Extra to a list record | `view`, `server/src/modules/procurement/actions/SupplierActions.js:14` | Rating is `null` until there are evaluations |
| Create and edit | `create`, `server/src/common/actions/MasterDataActions.js:141` | Shared with materials and warehouses: code, record and audit entry |
| Other modules | `requireActive`, `server/src/modules/procurement/records/SupplierRecords.js:16` | Passes the same contract tests as its fake |

### M1.2 Requisitions

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes, without ordering and export (pull request 15) | Yes | 4b24eef |

- **Problem:** Purchasing starts from phone calls, so nobody knows what was approved.
- **Why we need it:** Nothing should be bought without an approved reason.
- **How to use it:** Open Requisitions and press "Add requisition". Choose "Site request" (the lines are filled with what is short) or "Refill". Check the lines. Save, then Submit. (Replenishment suggestions are not built.)

**Rules and calculations.** A site requisition needs a project. A refill requisition must not have one (D13). Quantity cannot be more than the open shortage. The creator cannot approve. Submitting takes the quantity from the shortage. Rejecting it, or cancelling an approved one, gives back exactly what is still claimed. A draft claims nothing (D57). Goods for a site request go to its supply warehouse, which the server sets (D122). Free stock that arrived later does not stop the requisition; it is shown beside each line to the preparer and the approver (D123). Approval checks no budget and no price is shown (D124). Closing the site request ends the claims (D58). A draft of a closed request cannot be edited, only cancelled or deleted (D126). A requisition with an open RFQ cannot be cancelled (D128).

> **Example:** 200 bags approved, 80 reserved from stock: shortage = 200 - 80 = 120. A requisition for 121 is refused.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Requisitions | `/requisitions` | List |
| Requisition form | `/requisitions/new` | Multi-line form |
| Requisition details | `/requisitions/:id` | Details + approval |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/requisitions` | - | - |
| Details | `GET /api/v1/requisitions/:id` | - | - |
| Create draft | `POST /api/v1/requisitions` | Site request: sourceType, siteRequestId, requiredDate, lines[siteRequestLineId, quantity]. Refill: sourceType, warehouseId, requiredDate, lines[materialId, quantity] | - |
| Edit draft | `PATCH /api/v1/requisitions/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/requisitions/:id` | version | - |
| Submit (DRAFT to SUBMITTED) | `POST /api/v1/requisitions/:id/submit` | version | Yes |
| Approve (SUBMITTED to APPROVED) | `POST /api/v1/requisitions/:id/approve` | version | - |
| Reject (SUBMITTED to DRAFT) | `POST /api/v1/requisitions/:id/reject` | version, reason | Yes |
| Cancel (DRAFT, APPROVED to CANCELLED) | `POST /api/v1/requisitions/:id/cancel` | version, reason | Yes |

**If it is rejected.** The record becomes a draft again and shows "Returned" with the person, time and reason. Correct it and submit again, or cancel it with a reason. It can never be deleted, because it was already submitted. The history keeps a copy of every submission.

**Example request:** `POST /api/v1/requisitions`

```json
{ "sourceType": "SITE_REQUEST", "siteRequestId": "...", "requiredDate": "2027-01-20",
  "lines": [{ "siteRequestLineId": "...", "quantity": "120" }] }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/procurement/pages/` | The screens above |
| Calls to the server | `client/src/modules/procurement/api/requisitionApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/procurement/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/procurement/routes/requisition.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/procurement/actions/RequisitionActions.js` | Class `RequisitionActions`. Runs each action in one transaction |
| Model | `server/src/modules/procurement/models/requisition.model.js` | Shape of the record in MongoDB |
| Record service | `server/src/modules/procurement/records/RequisitionRecords.js` | What M3, M2 and M4 may ask and tell |

**Database**

`requisitions`: approved wish to buy. Must be unique or fast to find: number; status + warehouse.

| Field | Type |
|---|---|
| `number` | text, unique |
| `sourceType` | SITE_REQUEST or REPLENISHMENT |
| `siteRequestId` | link to (optional) siteRequests |
| `projectId` | link to (optional) projects |
| `warehouseId` | link to warehouses |
| `requiredDate` | date |
| `status` | status |
| `approval` | by, time, reason |
| `lines` | 1 to 20 material lines: siteRequestLineId, only for a site request; materialId (link to materials) and a copy of its code, name and unit; quantity; claimedQuantity, active allocation for the site request (D57); allocationEnded, true once the site request is closed (D58); orderedQuantity |

**Security**

| Permission | Who has it |
|---|---|
| `procurement.requisition.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Project manager, Finance manager, Owner / auditor |
| `procurement.requisition.prepare` | Procurement officer, Warehouse manager |
| `procurement.requisition.approve` | Procurement manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `EXCEEDS_REQUEST` | More than the request or plan allows |
| `SAME_PERSON` | You cannot approve your own work |
| `WRONG_STATUS` | This step is not possible in the current status |

**OOP.** **Dependency injection:** `RequisitionActions` receives `RequestRecords` from outside, so a fake can replace it in tests.

**Other modules**

- It calls: `RequestRecords.getLine`, `addRequisitioned`, `removeRequisitioned` (M3); `ProjectRecords.get`, `lockActiveSite` (M3); `MaterialRecords.get`, `markUsed`, `requireActive` and `StockRecords.getWarehouse`, `requireActiveWarehouse`, `lockWarehouse`, `getAvailable` (M2).
- It is called by: M3 calls `RequisitionRecords.endClaims` when a site request is closed. `getUnorderedRefill` (M2) and `getCheckFigures` (M4) are built; no screen calls them yet.

**Transaction.** Requisition and request line are saved together. If one part fails, everything is cancelled.

**Test it alone.** Use a fake `RequestRecords` with 120 open. Try 120 and 121.

**Show it in the viva.** Create the 120-bag requisition from the shortage.

**Code walkthrough**

**State:** Implemented and tested. Tests: `server/tests/api/requisitions.test.js`, `server/tests/contracts/RequisitionRecords.contract.test.js`, `client/src/tests/requisitions.test.jsx`, `e2e/requests.spec.js`.

| Step | Code | What happens |
|---|---|---|
| Where it comes from | `#source`, `server/src/modules/procurement/actions/RequisitionActions.js:221` | The first request line gives the project and the supply warehouse. Scope is checked before anything is told |
| The lines | `#lines`, `server/src/modules/procurement/actions/RequisitionActions.js:173` | 1 to 20, each material once, never more than is short |
| New work only | `#newWork`, `server/src/modules/procurement/actions/RequisitionActions.js:308` | Submit and approve are refused on hold, for an inactive warehouse or material and for a closed request |
| Claim | `#claim`, `server/src/modules/procurement/actions/RequisitionActions.js:320` | At submit, from the open shortage of the request line |
| Release | `#release`, `server/src/modules/procurement/actions/RequisitionActions.js:338` | Return and cancel give back only what is still claimed |
| One step | `#step`, `server/src/modules/procurement/actions/RequisitionActions.js:373` | Status, claim or release and audit entry in one transaction |
| Approve | `approve`, `server/src/modules/procurement/actions/RequisitionActions.js:482` | Another person; no budget check |
| Request closed | `endClaims`, `server/src/modules/procurement/records/RequisitionRecords.js:18` | M3 calls it; a second call gives 0 |
| Refill not ordered | `getUnorderedRefill`, `server/src/modules/procurement/records/RequisitionRecords.js:48` | For the replenishment calculation |

**Why a shortage cannot be claimed twice.** `addRequisitioned` changes the site request only if nobody changed it since it was read. Two submits at the same moment collide in the database: one is run again, sees the smaller shortage and is refused.

### M1.3 RFQs

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes (pull request 16, `a5937b0`), without export | Yes | 7a0ef6a; changed by M1.4 on `m1/quotations` |

An **RFQ** (request for quotation) asks suppliers for their prices.

- **Problem:** Suppliers get different information by phone, so their prices cannot be compared.
- **Why we need it:** Every supplier must price the same materials and quantities.
- **How to use it:** Open an approved requisition. Press "New request for quotation". Tick the lines and the suppliers, give the day to answer by, and save. Contact the suppliers yourself, then press "Mark as sent".

**Rules and calculations.**

- Only an APPROVED requisition of an open site request, or an approved refill. Each chosen line is taken with its full quantity.
- A line is in at most one open RFQ, DRAFT or SENT (D127). After close, cancel or delete it can be asked again.
- A requisition with an open RFQ cannot be cancelled (D128).
- 1 to 20 suppliers, each once. With one, the screen reminds that two or more allow a comparison (D129). A supplier of any category may be invited (D132).
- The due date is today or later in Sri Lanka, when it is set and when it is sent (D131).
- "Send" only records it. No email is sent (D130).
- Weights are price, delivery and quality: 50, 30, 20. Only the procurement manager changes them, whole numbers totalling 100, until the first quotation is recorded (D25).
- An RFQ claims no quantity and shows no price, budget or cost.

> **Example:** 50 + 30 + 20 = 100 is accepted. 60 + 30 + 20 = 110 is refused.

**Screens**

| Screen | Address | Type |
|---|---|---|
| RFQs | `/rfqs` | List |
| RFQ form | `/rfqs/new` | Form |
| RFQ details | `/rfqs/:id` | Details, weights, history |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, filter, page | `GET /api/v1/rfqs` | status, requisitionId | - |
| Details | `GET /api/v1/rfqs/:id` | - | - |
| Create draft | `POST /api/v1/rfqs` | requisitionId, supplierIds, dueDate, lineIds | - |
| Edit draft | `PATCH /api/v1/rfqs/:id` | changed fields, version | - |
| Delete a draft that was never sent | `DELETE /api/v1/rfqs/:id` | version | - |
| Weights | `PUT /api/v1/rfqs/:id/weights` | price, delivery, quality, version | - |
| Send (DRAFT to SENT) | `POST /api/v1/rfqs/:id/send` | version | - |
| Close (SENT to CLOSED) | `POST /api/v1/rfqs/:id/close` | version, reason | - |
| Cancel (DRAFT, SENT to CANCELLED) | `POST /api/v1/rfqs/:id/cancel` | version, reason | - |

There is no repeat key: a second click finds the status or the version changed. The comparison address `GET /api/v1/rfqs/:id/comparison` belongs to the quotations (M1.4). An RFQ answer holds the number of quotations received, never a price. A line with a selected quotation is never asked for again (D138).

**Example request:** `POST /api/v1/rfqs`

```json
{ "requisitionId": "...", "supplierIds": ["..."], "dueDate": "2027-01-10", "lineIds": ["..."] }
```

**Files**

| Layer | File | Job |
|---|---|---|
| Pages and form | `client/src/modules/procurement/pages/RfqPages.jsx`, `client/src/modules/procurement/components/RfqForm.jsx` | The screens above |
| Calls to the server | `client/src/modules/procurement/api/rfqApi.js` | Sends requests |
| Input rules | `shared/src/procurement/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/procurement/routes/rfq.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/procurement/actions/RfqActions.js` | Class `RfqActions`. Runs each action in one transaction |
| Model | `server/src/modules/procurement/models/rfq.model.js` | Shape of the record in MongoDB |

**Database**

`rfqs`: price request sent to suppliers. Unique: number; a requisition line among DRAFT and SENT.

| Field | Type |
|---|---|
| `number` | text, unique |
| `requisitionId` | link to requisitions |
| `supplierIds` | links to suppliers |
| `dueDate` | date |
| `weights` | price, delivery, quality |
| `weightsLockedAt` | time; set when the first quotation is recorded |
| `quoteLock` | counter written by every change of its quotations |
| `status` | status |
| `lines` | 1 to 20 material lines: requisitionLineId; materialId and a copy of its code, name and unit; quantity |

**Security**

| Permission | Who has it |
|---|---|
| `procurement.rfq.read` | Procurement officer, Procurement manager, Owner / auditor |
| `procurement.rfq.manage` | Procurement officer |
| `procurement.rfq.setWeights` | Procurement manager |

These roles see all purchasing, so an RFQ has no place check.

**Common errors**

| Code | Meaning |
|---|---|
| `INVALID_INPUT` | A field is missing or wrong, for example a past date |
| `WRONG_STATUS` | This step is not possible now, or something is inactive or on hold |
| `OLD_VERSION` | Somebody changed it after you opened it |
| `HAS_DEPENDENT_RECORDS` | The line is in another open RFQ, a quotation fixes the weights, or (on a requisition) an RFQ is open |

**OOP.** **Encapsulation:** the weights change only through `setWeights`, which checks the lock.

**Other modules**

- It calls: `MaterialRecords.requireActive`, `StockRecords.getWarehouse` and `lockWarehouse` (M2); `ProjectRecords.get`, `lockActiveSite` and `RequestRecords.getLine` (M3).
- It is called by: None.

**Transaction.** Every change and its audit entry. If one part fails, everything is cancelled.

**Why two people cannot pass each other.** Creating, editing the lines and sending first write a counter, `rfqLock`, on the requisition. A second officer, a cancellation of the requisition or the closing of the site request writes the same record, so the database makes one of them start again, and it then sees what the other did. A **unique index** (a database rule against two equal values) also keeps a line in one open RFQ.

**Test it alone.** Create two RFQs for the same line: the second is refused.

**Show it in the viva.** Try to cancel a requisition with an open RFQ.

**Code walkthrough**

**State:** Implemented (pull request 16) and Tested. Tests: `server/tests/api/rfqs.test.js`, `client/src/tests/rfqs.test.jsx`, `e2e/requests.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The addresses | `rfqRoutes`, `server/src/modules/procurement/routes/rfq.routes.js:16` | Permission and input check |
| Create | `create`, `server/src/modules/procurement/actions/RfqActions.js:217` | All checks and the record in one transaction |
| The lock | `#lockRequisition`, `server/src/modules/procurement/actions/RfqActions.js:82` | Writes the requisition first |
| May be asked | `#requireBuyable`, `server/src/modules/procurement/actions/RfqActions.js:91` | Approved and the site request open |
| The lines | `#lines`, `server/src/modules/procurement/actions/RfqActions.js:112` | Full quantity; not in another open RFQ |
| Send | `#requireSendable`, `server/src/modules/procurement/actions/RfqActions.js:282` | Date, hold and inactive records |
| Weights | `setWeights`, `server/src/modules/procurement/actions/RfqActions.js:329` | Lock, version and audit |
| Cancel of a requisition | `#requireNoOpenRfq`, `server/src/modules/procurement/actions/RequisitionActions.js:347` | Refused, naming the RFQ |

### M1.4 Quotations

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes (pull request 17, `c6dea89`), without export and uploads | Yes | c6dea89 |

A **quotation** is the price a supplier offers for the lines of a request for quotation.

- **Problem:** Choosing a supplier only by price can bring late or poor materials.
- **Why we need it:** The company needs a fair and visible reason for every choice.
- **How to use it:** Open a sent RFQ. Press "Add quotation", choose the supplier, type the prices and "Save draft". Press "Record". The RFQ page then compares the offers. Press "Select"; an offer that is not first needs a reason.

**Rules and calculations.**

- Entered and recorded only while the RFQ is SENT. After the due date it is accepted and marked "Late" (D137).
- Only an invited, active supplier. Every RFQ line has a price. One quotation for each supplier and RFQ; a recorded one is withdrawn with a reason before a new one (the database enforces it too).
- Unit price above 0, discount from 0 to below 100 percent (two decimals), delivery 1 to 365 whole days, delivery charge 0 or more (D140). A price that is less than one cent after the discount is refused.
- The server copies materials and quantities and calculates: net price = unit price less discount, rounded half up to a cent; line amount = net price x quantity; total = all line amounts plus the delivery charge. All in whole cents with `Money`.
- Recording the first quotation locks the weights. Withdrawing it does not unlock them (D25).
- The supplier's rating of the day of recording is kept. A supplier without a rating counts as 3.0 and shows "New" (D51).
- score = price weight x lowest total / total + delivery weight x fewest days / days + quality weight x rating / 5. Only RECORDED offers that have not expired are ranked. Equal scores: lower total first, then supplier ID. The order is calculated with whole numbers, so nothing is rounded before ranking.
- Selecting closes the RFQ and makes the other recorded offers NOT_SELECTED. A requisition line has at most one selected quotation, and is never asked again (D138). There is no undo (D139).
- Selecting is new work: refused for a closed site request, a requisition that is not approved, a project on hold, an inactive warehouse, material or supplier, an expired offer, or a line that is in another open RFQ.

> **Example:** 120 bags. Supplier C: 1,920 each, 3 days, rating 4.8. The lowest price is 1,900, the fewest days 3. Score = 49.48 + 30 + 19.2 = 98.7. A (1,950, 5 days, 4.5) = 84.7 and B (1,900, 7 days, 4.0) = 78.9. Discount: 2,000 less 4% = 1,920 net.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Quotations | `/quotations` | List; also how the finance manager reads them |
| Quotation form | `/quotations/new?rfq=...` | Multi-line form with a preview of the total |
| Quotation details | `/quotations/:id` | Details, record, withdraw, selection, history |
| Comparison | part of `/rfqs/:id`; for readers without RFQ access, part of `/quotations/:id` | Table, cards on a phone |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, filter, page | `GET /api/v1/quotations` | status, rfqId | - |
| Details | `GET /api/v1/quotations/:id` | - | - |
| Compare | `GET /api/v1/rfqs/:id/comparison` | - | - |
| Create draft | `POST /api/v1/quotations` | rfqId, supplierId, supplierReference, validUntil, deliveryDays, deliveryCharge, lines[rfqLineId, unitPrice, discount] | - |
| Edit draft | `PATCH /api/v1/quotations/:id` | changed fields, version | - |
| Delete a draft that was never recorded | `DELETE /api/v1/quotations/:id` | version | - |
| Record (DRAFT to RECORDED) | `POST /api/v1/quotations/:id/record` | version | - |
| Withdraw (RECORDED to WITHDRAWN) | `POST /api/v1/quotations/:id/withdraw` | version, reason | - |
| Select (RECORDED to SELECTED) | `POST /api/v1/quotations/:id/select` | version, reason if not ranked first | - |

There is no repeat key: a second click finds the status or the version changed.

**Example request:** `POST /api/v1/quotations`

```json
{ "rfqId": "...", "supplierId": "...", "validUntil": "2027-01-10", "deliveryDays": 3, "deliveryCharge": "0.00",
  "lines": [{ "rfqLineId": "...", "unitPrice": "2000.00", "discount": "4" }] }
```

**Files**

| Layer | File | Job |
|---|---|---|
| Pages and parts | `client/src/modules/procurement/pages/QuotationPages.jsx`, `client/src/modules/procurement/components/QuotationForm.jsx`, `client/src/modules/procurement/components/Comparison.jsx` | The screens above |
| Calls to the server | `client/src/modules/procurement/api/quotationApi.js` | Sends requests |
| Input rules | `shared/src/procurement/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/procurement/routes/quotation.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/procurement/actions/QuotationActions.js` | Class `QuotationActions`. Runs each action in one transaction |
| Calculation | `server/src/modules/procurement/domain/supplierScoring.js` | Pure ranking function |
| Audit rule | `server/src/modules/procurement/reports/quotationAuditRule.js` | Hides prices from readers without permission |
| Model | `server/src/modules/procurement/models/quotation.model.js` | Shape of the record in MongoDB |

**Database**

`quotations`. Unique: number; RFQ + supplier (not for withdrawn ones); a requisition line among SELECTED.

| Field | Type |
|---|---|
| `number` | text, unique (`QT-2026-0001`) |
| `rfqId`, `requisitionId`, `supplierId` | links |
| `supplierReference` | text, optional |
| `validUntil` | date |
| `deliveryDays` | number |
| `deliveryChargeCents`, `totalCents` | money; total is calculated |
| `lines` | 1 to 20: rfqLineId, requisitionLineId, materialId and a copy of its code, name and unit; quantity; unitPriceCents; discountHundredths; netUnitPriceCents and lineTotalCents, calculated |
| `status` | DRAFT, RECORDED, SELECTED, NOT_SELECTED, WITHDRAWN |
| `ratingHundredths`, `ratingCount` | the supplier's rating on the day of recording |
| `submittedAt` | when it was recorded; decides "Late" |
| `selection` | score, its three parts, rank, number compared, by, at, reason |
| `withdrawal` | by, at, reason |

**Security**

| Permission | Who has it |
|---|---|
| `procurement.quotation.read` | Procurement officer, Procurement manager, Finance manager, Owner / auditor |
| `procurement.quotation.record` | Procurement officer |
| `procurement.quotation.select` | Procurement officer |

The finance manager may not read RFQs, so reads quotations from the list; no permission was added. The audit log keeps quotation prices; `AuditRedactor` removes them, and the typed reason, for a reader without `procurement.quotation.read`, such as the administrator.

**Common errors**

| Code | Meaning |
|---|---|
| `INVALID_INPUT` | A field is missing or wrong, a line has no price, the supplier was not invited, or a reason is needed |
| `WRONG_STATUS` | The RFQ is not sent, the offer expired, or something is inactive, closed or on hold |
| `OLD_VERSION` | Somebody changed it after you opened it |
| `HAS_DEPENDENT_RECORDS` | The supplier already has a quotation, or a line is in another open RFQ or already selected |

**OOP.** **Single responsibility:** `supplierScoring.js` only calculates. It is a plain function, because it keeps no data. Not everything needs a class.

**Other modules**

- It calls: `MaterialRecords.requireActive`, `StockRecords.lockWarehouse` (M2); `ProjectRecords.lockActiveSite`, `RequestRecords.getLine` (M3).
- It is called by: None.

**Transaction.** Selecting changes the chosen offer, the other offers, the RFQ and the audit log together. If one part fails, everything is cancelled.

**Why two people cannot pass each other.** Every change of a quotation first writes a counter, `quoteLock`, on its RFQ; closing, cancelling and weight changes write the same record. Selecting also writes `rfqLock` on the requisition, as a new RFQ, a cancellation and the closing of the site request do. The database makes one of the two start again, and it then sees what the other did.

**Test it alone.** Unit test `supplierScoring.js` with the three suppliers: `server/tests/unit/supplierScoring.test.js`. No database is needed by the function itself.

**Show it in the viva.** Show the comparison and explain why C wins although B is cheaper.

**Code walkthrough**

**State:** Implemented (pull request 17). Tests: `server/tests/api/quotations.test.js`, `server/tests/unit/supplierScoring.test.js`, `client/src/tests/quotations.test.jsx`, `e2e/requests.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The addresses | `quotationRoutes`, `server/src/modules/procurement/routes/quotation.routes.js:16` | Permission and input check |
| Create | `create`, `server/src/modules/procurement/actions/QuotationActions.js:357` | All checks and the record in one transaction |
| The server's prices | `#priced`, `server/src/modules/procurement/actions/QuotationActions.js:155` | Every line once; net prices and totals in cents |
| The lock | `#lockRfq`, `server/src/modules/procurement/actions/QuotationActions.js:132` | Writes the RFQ first |
| Record | `#recordOffer`, `server/src/modules/procurement/actions/QuotationActions.js:457` | Checks again, keeps the rating, locks the weights |
| Select | `#selectOffer`, `server/src/modules/procurement/actions/QuotationActions.js:485` | New-work checks, ranking again, closes the RFQ |
| Compare | `comparison`, `server/src/modules/procurement/actions/QuotationActions.js:291` | Ranks the recorded, unexpired offers |
| Ranking | `rankOffers`, `server/src/modules/procurement/domain/supplierScoring.js:17` | Exact order, ties |

### M1.5 Purchase orders

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No (on `m1/purchase-orders`, not merged) | Yes, without PDF and export | not merged |

A **purchase order** is the company's official promise to buy.

- **Problem:** Orders by phone lead to wrong prices and disputes.
- **Why we need it:** Goods receipts and supplier bills will be checked against the order.
- **How to use it:** Open a selected quotation. Press "Create purchase order", choose the promised date and save. Submit. A procurement manager approves. Press "Issue". The system sends no email.

**Rules and calculations.**

- The order comes from a SELECTED quotation. The server copies supplier, project, delivery warehouse, lines, quantities, prices and delivery charge. The client sends only the quotation and the promised date. Prices never change.
- One order that is not cancelled for each quotation; the database enforces it too. After a cancel the quotation can be ordered again.
- The promised date is today or later in Sri Lanka at create, change and submit, not at approval or issue (D150).
- An expired quotation can be ordered; issuing it needs a note that the supplier confirmed the price (D148). Who, when and the note are saved.
- Approval is by another person.
- Issue adds the quantity to `orderedQuantity` of the requisition lines once, and the requisition becomes ORDERED or PARTLY_ORDERED.
- **Budget at issue.** A project order adds only the price difference of the ordered quantity and the delivery charge; the quantity is committed already. No approved budget, or not enough, refuses the issue. A refill order uses no project budget. There is no override.
- Cancel takes the ordered quantity back once. It is refused once something is accepted, or once a line was closed short: then the other lines are closed short too (D152). Otherwise the same goods could be ordered twice.
- Creating, submitting, approving and issuing need every line of a site order to still hold its full quantity for the site request.
- Close short closes only what is outstanding, and releases only what is still claimed for the site request, once (D57, D58).
- Submit, approve and issue are new work: refused for a requisition that is not approved, a closed site request, a project on hold, or an inactive material, warehouse or supplier. Return, cancel and close stay possible.
- A requisition with an order that is not cancelled cannot be cancelled (D151).

> **Example (IC3):** 200 bags asked, 80 reserved from stock at an expected LKR 1,900, 120 ordered at LKR 1,920, delivery LKR 1,500. Order total = 120 x 1,920 + 1,500 = LKR 231,900. The project had 200 x 1,900 = 380,000 committed. Issue adds 120 x 20 + 1,500 = 3,900, so 383,900.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Purchase orders | `/purchase-orders` | List with a status filter |
| New purchase order | `/purchase-orders/new?quotation=...` | Fixed lines and the promised date |
| Purchase order details | `/purchase-orders/:id` | Details, steps, close short, history |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, filter, page | `GET /api/v1/purchase-orders` | status, requisitionId, quotationId | - |
| Details | `GET /api/v1/purchase-orders/:id` | - | - |
| Create draft | `POST /api/v1/purchase-orders` | quotationId, promisedDate | - |
| Edit draft | `PATCH /api/v1/purchase-orders/:id` | promisedDate, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/purchase-orders/:id` | version | - |
| Submit (DRAFT to SUBMITTED) | `POST /api/v1/purchase-orders/:id/submit` | version | - |
| Approve (SUBMITTED to APPROVED) | `POST /api/v1/purchase-orders/:id/approve` | version | - |
| Return to draft | `POST /api/v1/purchase-orders/:id/reject` | version, reason | - |
| Issue | `POST /api/v1/purchase-orders/:id/issue` | version, priceNote if expired | Yes |
| Close short | `POST /api/v1/purchase-orders/:id/close-short` | version, lineIds, reason | Yes |
| Cancel | `POST /api/v1/purchase-orders/:id/cancel` | version, reason | Yes |

**Releasing lines of a requisition (D153).** A requisition that is PARTLY_ORDERED may have lines that will not be bought. The procurement manager ticks them on the requisition page and presses "Release lines": `POST /api/v1/requisitions/:id/release` with lineIds, reason, version and a repeat key.

- Refused for a line with an order that is not cancelled, or in an open request for quotation. The message names it.
- Lines of one selected quotation are released together, because an order takes the whole quotation.
- What the line still holds goes back to the shortage, once. A refill line gives nothing back.
- The line is never asked for, selected or ordered again from this requisition.
- When every other line is ordered, the requisition is ORDERED.
- A project on hold or an inactive record does not block it.

> **Example:** Cement is ordered, 4 m3 of sand is not. Release the sand: the site request is 4 m3 short again, and the requisition is ORDERED.

The work is `#releaseLines` in `server/src/modules/procurement/actions/RequisitionActions.js`; the status rule is `orderedStatus` in `server/src/modules/procurement/domain/orderedStatus.js`.

A **repeat key** (`Idempotency-Key`) lets the server recognise a second copy of one request: it gives the first answer again and does nothing twice.

**Example request:** `POST /api/v1/purchase-orders`

```json
{ "quotationId": "...", "promisedDate": "2027-01-10" }
```

**Files**

| Layer | File | Job |
|---|---|---|
| Pages and parts | `client/src/modules/procurement/pages/OrderPages.jsx`, `client/src/modules/procurement/components/OrderForm.jsx`, `client/src/modules/procurement/components/OrderLines.jsx` | The screens above |
| Calls to the server | `client/src/modules/procurement/api/orderApi.js` | Sends requests |
| Input rules | `shared/src/procurement/schemas.js` | Refuses wrong input |
| Route | `server/src/modules/procurement/routes/order.routes.js` | Login, permission and validation |
| Action service | `server/src/modules/procurement/actions/OrderActions.js` | Class `OrderActions`. Runs each action in one transaction |
| Record service | `server/src/modules/procurement/records/OrderRecords.js` | Class `OrderRecords`. What other modules ask and tell |
| Audit rule | `server/src/modules/procurement/reports/orderAuditRule.js` | Hides prices and typed reasons |
| Model | `server/src/modules/procurement/models/purchaseOrder.model.js` | Shape of the record |

**Database**

`purchaseOrders`. Unique: number; quotation among orders that are not cancelled.

| Field | Type |
|---|---|
| `number` | text, unique (`PO-2026-0001`) |
| `quotationId`, `requisitionId`, `supplierId`, `warehouseId` | links |
| `projectId` | link, empty for a refill |
| `promisedDate` | date |
| `deliveryChargeCents`, `billedDeliveryCents`, `totalCents` | money |
| `status` | DRAFT, SUBMITTED, APPROVED, ISSUED, PARTLY_RECEIVED, RECEIVED, CLOSED_SHORT, CANCELLED |
| `issuedAt`, `issuedBy` | time, person |
| `priceConfirmation` | by, at, note (expired quotation only) |
| `lines` | 1 to 20: quotationLineId, requisitionLineId, siteRequestLineId, material, orderedQuantity, netUnitPriceCents, lineTotalCents, acceptedQuantity, billedQuantity, closedQuantity |

**Security**

| Permission | Who has it |
|---|---|
| `procurement.order.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Project manager, Finance officer, Finance manager, Owner / auditor |
| `procurement.order.prepare` | Procurement officer |
| `procurement.order.approve` | Procurement manager, not the person who prepared it |
| `procurement.order.issue` | Procurement officer, Procurement manager |
| `procurement.order.close` | Procurement manager |

**Who sees a price (D149).** Only `procurement.quotation.read`, or `finance.cost.read` for the project of the order. Others get no price, total, delivery charge or typed reason in the list, the details, the history or the audit log. The server leaves the fields out; the screen cannot show what it never got. Where a reason or note was typed, the page and the audit log say that it was given, without its text. The budget shortfall is told only with `finance.cost.read`.

**Common errors**

| Code | Meaning |
|---|---|
| `INVALID_INPUT` | A wrong date, a missing price note or reason, or a wrong line |
| `WRONG_STATUS` | The step is not allowed now, or something is closed, on hold or inactive, or there is no approved budget |
| `BUDGET_EXCEEDED` | The project budget does not have enough left |
| `SAME_PERSON` | You cannot approve your own work |
| `OLD_VERSION` | Somebody changed it after you opened it |
| `HAS_DEPENDENT_RECORDS` | Already ordered, or something was accepted |

**OOP.** **Encapsulation:** other modules cannot set accepted or billed totals. They ask `OrderRecords`, which keeps the rules (never above ordered, never above accepted).

**Other modules**

- It calls: `BudgetRecords.checkAndHold` and `getPosition` (M4); `RequestRecords.getLine`, `getCommitted`, `removeRequisitioned` (M3); `ProjectRecords.lockActiveSite` (M3); `StockRecords.lockWarehouse`, `MaterialRecords.requireActive` (M2).
- It is called by: `BudgetRecords` uses `getUnbilledDelivery` and `getOrderedPrices`. Goods receipts (M2) use `getForReceipt`, `lockForReceipt`, `addAccepted` and `removeAccepted`; invoices (M4) will use `addBilled`; they are not built.

**Transaction.** Issue changes the order, the requisition, the budget counter and the audit log together. If one part fails, everything is cancelled.

**Why two people cannot pass each other.** Each change first writes a counter on the requisition, and the budget check writes a counter on the budget. The database makes one of two changes start again, and it then sees what the other did.

**Show it in the viva.** Issue the 120-bag order, show that the price cannot be edited, then open it as a warehouse manager: no price.

**Code walkthrough**

**State:** Tested, not yet merged. Tests: `server/tests/api/orders.test.js`, `server/tests/contracts/OrderRecords.contract.test.js`, `client/src/tests/orders.test.jsx`, `e2e/requests.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The addresses | `orderRoutes`, `server/src/modules/procurement/routes/order.routes.js:17` | Permission and input check |
| Create | `create`, `server/src/modules/procurement/actions/OrderActions.js:325` | Lock, checks, prices copied from the quotation |
| Who sees prices | `#seesPrices`, `server/src/modules/procurement/actions/OrderActions.js:129` | D149 |
| New work | `#newWork`, `server/src/modules/procurement/actions/OrderActions.js:310` | Requisition, site, warehouse, material, supplier |
| Issue | `issue`, `server/src/modules/procurement/actions/OrderActions.js:491` | Price note, budget, ordered quantity |
| Added commitment | `#extraCents`, `server/src/modules/procurement/actions/OrderActions.js:225` | Price difference and delivery charge |
| Cancel | `cancel`, `server/src/modules/procurement/actions/OrderActions.js:533` | Takes the ordered quantity back once |
| Close short | `closeShort`, `server/src/modules/procurement/actions/OrderActions.js:556` | Releases what is still claimed |
| Accept (for M2 later) | `addAccepted`, `server/src/modules/procurement/records/OrderRecords.js:156` | Never more than outstanding |
| Order prices (for M4) | `getOrderedPrices`, `server/src/modules/procurement/records/OrderRecords.js:271` | What the budget prices anew |

### M1.6 Supplier evaluations

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Bad deliveries are forgotten by the next order.
- **Why we need it:** Past performance should influence the next choice.
- **How to use it:** Open a completed order. Press "Evaluate". Give marks from 1 to 5. A manager finalizes it.

**Rules and calculations.** One evaluation for each order. Average of quality, delivery and service. Finalizing recalculates the supplier rating.

> **Example:** Marks 5, 4 and 4: average = 13 / 3 = 4.33.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Supplier evaluations | `/supplier-evaluations` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/supplier-evaluations` | - | - |
| Details | `GET /api/v1/supplier-evaluations/:id` | - | - |
| Create draft | `POST /api/v1/supplier-evaluations` | purchaseOrderId, quality, delivery, service, comment | - |
| Edit draft | `PATCH /api/v1/supplier-evaluations/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/supplier-evaluations/:id` | version | - |
| Finalize (DRAFT to FINALIZED) | `POST /api/v1/supplier-evaluations/:id/finalize` | - | - |

**Example request:** `POST /api/v1/supplier-evaluations`

```json
{ "purchaseOrderId": "...", "quality": 5, "delivery": 4, "service": 4, "comment": "One day late" }
```

**Answer:** `{ "data": { "id": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/procurement/pages/` | The screens above |
| Calls to the server | `client/src/modules/procurement/api/supplierEvaluationApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/procurement/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/procurement/routes/supplierEvaluation.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/procurement/controllers/supplierEvaluation.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/procurement/actions/SupplierEvaluationActions.js` | Class `SupplierEvaluationActions`. Runs each action in one transaction |
| Model | `server/src/modules/procurement/models/supplierEvaluation.model.js` | Shape of the record in MongoDB |

**Database**

`supplierEvaluations`: marks given after an order. Must be unique or fast to find: purchase order.

| Field | Type |
|---|---|
| `supplierId` | link to suppliers |
| `purchaseOrderId` | link to purchaseOrders |
| `quality`, `delivery`, `service` | 1 to 5 |
| `averageHundredths` | number, calculated |
| `comment` | text |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `procurement.evaluation.read` | Procurement officer, Procurement manager, Owner / auditor |
| `procurement.evaluation.record` | Procurement officer |
| `procurement.evaluation.finalize` | Procurement manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `DUPLICATE_NUMBER` | This number or record already exists |
| `SAME_PERSON` | You cannot approve your own work |

**OOP.** **Abstraction:** the action asks for a new rating without knowing how it is calculated.

**Other modules**

- It calls: None outside M1.
- It is called by: None.

**Transaction.** Evaluation and supplier rating are saved together. If one part fails, everything is cancelled.

**Test it alone.** Finalize two evaluations and check the new rating.

**Show it in the viva.** Show the rating before and after an evaluation.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

## 5. Working with other components

Full details of each connection are in `MASTER_SYSTEM_GUIDE.md`, section 9.

### You start it and call others

| ID | Action | You call | If it fails |
|---|---|---|---|
| I2 | Create a requisition from a shortage | `RequestRecords.getLine` (M3), `RequestRecords.addRequisitioned` (M3) | Requisition stays a draft |
| I3 | Issue a purchase order | `BudgetRecords.checkAndHold` (M4), `RequestRecords.getCommitted` (M3) | Order stays APPROVED |
| I15 | Check a material before using it | `MaterialRecords.requireActive` (M2), `MaterialRecords.get` (M2) | The form shows which line is wrong |
| I17 | Reject a requisition, or cancel an approved one | `RequestRecords.removeRequisitioned` (M3) | Requisition and request stay as before |
| I19 | Close an order short | `RequestRecords.removeRequisitioned` (M3) | Order stays open |
| I21 | Check a warehouse or project before using it | `StockRecords.requireActiveWarehouse` (M2), `ProjectRecords.requireActiveProject` (M3) | The form shows which field is wrong |
| I22 | Show supplier performance | `StockRecords.getReceiptFacts` (M2) | An error is shown, no partial rate |
| I24 | List what waits for my approval | `InventoryApprovals.getWaitingApprovals` (M2), `SiteApprovals.getWaitingApprovals` (M3), `FinanceApprovals.getWaitingApprovals` (M4) | An error is shown, no partial list |

### Others start it and call you

| ID | Action | Started by | Your method that runs |
|---|---|---|---|
| I4 | Post a goods receipt | M2 | `OrderRecords.addAccepted` |
| I5 | Reverse a goods receipt | M2 | `OrderRecords.removeAccepted` |
| I11 | Approve an invoice | M4 | `OrderRecords.getLine`, `OrderRecords.addBilled`, `OrderRecords.addBilledDelivery` |
| I12 | Void an invoice | M4 | `OrderRecords.removeBilled`, `OrderRecords.removeBilledDelivery` |
| I13 | Show the budget position | M4 | `OrderRecords.getUnbilledDelivery` |
| I14 | Show replenishment suggestions | M2 | `OrderRecords.getOpenRefill`, `RequisitionRecords.getUnorderedRefill` |
| I18 | Close a site request | M3 | `RequisitionRecords.endClaims` |
| I23 | Run the reconciliation check | M4 | `OrderRecords.getCheckFigures`, `RequisitionRecords.getCheckFigures` |

When another component calls you, **your** record service checks **your** rules and changes **your** data, using their open transaction. If you refuse, their whole action is cancelled.

## 6. Demonstration, about 5 minutes

*Possible only after implementation. Practise with the demo data.*

1. Say in one sentence what your component does.
2. Show the comparison and explain why C wins although B is cheaper.
3. Issue the 120-bag order and show that the price cannot be edited.
4. Show one blocked action and explain which rule stopped it.
5. Open the code of "Issue order" and follow it from button to database.

## 7. Exercises

Try first, then open the answer.

### Calculations

<details><summary>Lowest price 500, this price 625. How many price points?</summary>

50 x 500 / 625 = 40

</details>

<details><summary>Fewest days 4, this supplier needs 6. Delivery points?</summary>

30 x 4 / 6 = 20

</details>

<details><summary>Rating 3.0 (new supplier). Quality points?</summary>

20 x 3 / 5 = 12

</details>

<details><summary>Unit price 2,500 with 4% discount. Net price?</summary>

2,500 x 0.96 = 2,400

</details>

<details><summary>Ordered 300, accepted 290, billed 200. How many can still be billed?</summary>

290 - 200 = 90

</details>

<details><summary>8 completed orders, 6 on time. On-time rate?</summary>

6 / 8 x 100 = 75%

</details>

### API and database

<details><summary>Which collection does quotations use, and which other collections does it point to?</summary>

`quotations`. It points to: `rfqs`, `requisitions`, `suppliers`, `materials`.

</details>

<details><summary>What does `POST /api/v1/purchase-orders/:id/issue` do, and which permission does it need?</summary>

It runs `PurchaseOrderActions.issue`. Permission: `procurement.order.issue`.

</details>

<details><summary>Which HTTP code do you get for wrong input, missing permission, a record that is not yours, and a broken business rule?</summary>

422, 403, 404 and 409.

</details>

<details><summary>Why does editing send a `version`?</summary>

If somebody else saved first, the version is old and the server answers 409, so their change is not lost.

</details>

### Debugging

For each problem say: what could cause it, and where would you look?

<details><summary>All suppliers get the same delivery points.</summary>

Check that each quotation uses its own days, and that the smallest is found among valid quotations only.

Look in: `supplierScoring.js` and its unit test. *(planned file names)*

</details>

<details><summary>A requisition for 121 bags is accepted, but only 120 are open.</summary>

Is the limit checked inside the transaction by `RequestRecords.addRequisitioned`, or only on the screen?

Look in: `RequisitionActions.js`. *(planned file names)*

</details>

<details><summary>A user approves their own order.</summary>

The "different person" check must compare the logged-in user with the creator on the server.

Look in: `PurchaseOrderActions.js`. *(planned file names)*

</details>

<details><summary>The order total is one cent wrong.</summary>

Look for decimal arithmetic. Money must be whole cents through the shared `Money` helper.

Look in: `quotation.model.js`, `shared/src/money.js`. *(planned file names)*

</details>

### Find it in the code

*Available after implementation. The owner adds the correct file and line, then the others try it.*

1. Where does `PurchaseOrderActions.issue` open its transaction?
2. Where is "not the same person" checked?
3. Which line sends the success record to the audit log?
4. Where are services given to `RfqActions` through the constructor?
5. Which test proves that a rollback leaves nothing behind?
6. Change one limit in `supplierScoring.js`. Which test fails, and why? Then undo it.

## 8. Viva questions

### Your component

<details><summary>Is supplier scoring artificial intelligence?</summary>

No. It is a fixed formula with visible weights. The same input always gives the same score.

</details>

<details><summary>Why can the officer choose a supplier that is not first?</summary>

The score is a recommendation. A person decides, but must give a reason, which is saved.

</details>

<details><summary>Why are the weights locked after the first quotation?</summary>

Otherwise somebody could change them to make a chosen supplier win.

</details>

<details><summary>Why can an issued order not be edited?</summary>

The supplier, warehouse and finance already use it. Changing it would break receipts and invoices.

</details>

<details><summary>What happens when only part of an order arrives?</summary>

The status becomes PARTLY_RECEIVED and the rest stays open.

</details>

<details><summary>Why does a new supplier get 3.0?</summary>

It has no evaluations. 3.0 is neutral, and the "New" label tells the buyer.

</details>

<details><summary>Who may approve a purchase order?</summary>

A procurement manager who did not create it.

</details>

<details><summary>Which services do you call in other modules?</summary>

`RequestRecords` of M3, `MaterialRecords` of M2 and `BudgetRecords` of M4.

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
| 2026-12-25 | F1: repository, module borders, checks (section 1.1) | Owned by M1. Claude Code wrote the files under the direction of Sashorinth Nimalanathan | 1 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-25 | F10 audit log, F8 login and users, F9 permission and scope (1.2 to 1.4) | Owned by M1. Sashorinth Nimalanathan directed; Claude Code wrote the code and tests | 6 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F13: login and password pages (1.5), shared input rules | Owned by M1. Sashorinth Nimalanathan directed; Claude Code wrote the code and tests | 8 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F13 review: no request ID on the login page, logo on the login page, `create-admin` questions (F050) | Sashorinth Nimalanathan reviewed, decided and provided the logo; Claude Code wrote the code and tests | 8 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F037, F14 (`statusChange`), F15 (M1 fakes), F16 (`docs:check`) | Owned by M1. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 9 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | Users page, record history, F038 for warehouses (1.7) | Owned by M1. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 10 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F038 for projects and sites, F039, D92 (1.8) | Owned by M1. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 11 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | M1.1 suppliers | Owned by M1. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 12 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-27 | M1.2 requisitions | Owned by M1. Sashorinth Nimalanathan set the task, decided D122 and D123 and accepted D124 and D125; Claude Code wrote the code, tests and documents | 15 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-28 | M1.4 quotations and comparison | Owned by M1. Sashorinth Nimalanathan set the task and decided D137 to D140; Claude Code wrote the code, tests and documents | 17 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-29 | M1.5 purchase orders | Owned by M1. Sashorinth Nimalanathan set the task, decided D148 to D154 and found the fault F088 in review; Claude Code wrote the code, tests and documents | not merged | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-28 | M1.3 requests for quotation, F084 | Owned by M1. Sashorinth Nimalanathan set the task, decided D126 to D130 and chose D131 and D132; Claude Code wrote the code, tests and documents | 16 | Claude Code: code, tests and this text | Not checked yet |

## 10. Changes to this guide

| Date | Change |
|---|---|
| 2026-12-25 | First version, from the design. Everything is planned |
| 2026-12-25 | Added section 1.1 about step F1 |
| 2026-12-25 | F1 marked Implemented. Added the secret scan before a push |
| 2026-12-25 | Added sections 1.2 to 1.4 about steps F10, F8 and F9 |
| 2026-12-26 | Added section 1.5 about step F13 |
| 2026-12-26 | Section 1.3 and 1.5: create-admin fix, logo, no request ID on login (D80) |
| 2026-12-26 | Added section 1.6 about steps F037, F14 and F15 |
| 2026-12-26 | Added section 1.7 about the users page |
| 2026-12-26 | Added section 1.8 |
| 2026-12-28 | M1.3 written from the code; M1.2 marked merged |
| 2026-12-26 | M1.1 suppliers; section 1.8 marked Implemented |
| 2026-12-26 | `statusChange`: "another person" also means nobody in the record's `editedBy` list (D108) |
| 2026-12-26 | Shared: every submit and decision needs the version the person saw (D112, `statusChange`). `GET /audit-logs` removes amounts the reader may not see (D113, `AuditRedactor`) |
| 2026-12-26 | Shared: `actorNow` reads the user, session and permission again for a saved answer (D115); the route check and it use the same rule |
| 2026-12-27 | M1.2 requisitions: code walkthrough; D122 to D125 |
| 2026-12-28 | M1.4 quotations written from the code; M1.3 marked merged |
| 2026-12-29 | M1.5 purchase orders written from the code; M1.4 marked merged |
| 2026-12-29 | After review: no cancel after a close short (D152), releasing lines (D153) |
| 2026-12-29 | Goods receipts (M2.3): the order keeps what arrived for its site request, which the budget counts at the order price until it reaches the site (F070); the order page lists its receipts |
| 2026-12-29 | With material issues (on `m2/material-issues`): the warehouse can reserve free stock for the unclaimed shortage of a request (D159). What it reserves can no longer be requisitioned; what a submitted requisition claims cannot be reserved. No code of M1 changed |
