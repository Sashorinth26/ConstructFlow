# M3 Site planning and utilization guide

**Owner:** Member 3 (name not assigned yet)
**State on 2026-12-26:** projects, sites and phases (M3.1) are Implemented (pull request 11). Every other site feature is PLANNED. Closing a site is only partly checked.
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

Your component covers the construction site. It plans **how much material is needed, asks for it, and records what was really used, wasted or returned**.

**Story:** The plan for Site A allows 500 bags. The engineer asks for 200, confirms what arrives, records 185 used and 5 wasted, and returns 10.

```mermaid
flowchart LR
  A[Project and site] --> B[Material plan] --> C[Site request] --> D[Site receipt] --> E[Site stock]
  E --> F[Use]
  E --> G[Waste]
  E --> H[Return]
  F --> I[Variance report]
  G --> I
  B --> I
```

| Part | Names |
|---|---|
| Your folders | `server/src/modules/site/`, `client/src/modules/site/`, `shared/src/site/` |
| Your collections | `projects`, `sites`, `materialPlans`, `siteRequests`, `siteReceipts`, `consumptions`, `wastes`, `siteReturns`, `siteBalances` |
| Your action services | `ProjectActions`, `MaterialPlanActions`, `SiteRequestActions`, `SiteReceiptActions`, `ConsumptionActions`, `WasteActions`, `SiteReturnActions` |
| Your record services | `ProjectRecords`, `RequestRecords`, `SiteStockRecords`, `SiteReturnRecords`, `SiteApprovals` |
| Your calculations | `variance.js`, `wasteRate.js` |
| Your difficult queries | `SiteRequestRepository`, `SiteUsageRepository` |
| Your shared work for the team | The page layout, menu, shared screen components, error handling and input validation |

### 1.1 Errors, request ID and validation (step F4)

**State:** Implemented and Tested. Merged in pull request 4. Tests: `server/tests/api/errors.test.js`, 26 tests.

**Words.** A **middleware** is a small function every request passes through. A **request ID** is a new number for each request, to find it again in the log. A **schema** is a description of the allowed input. **Zod** is the library that checks input against a schema.

**The journey of a request**

| Step | Code | What it does |
|---|---|---|
| 1 | `requestId`, `server/src/common/http/requestId.js:4` | Makes the ID and puts it in the `X-Request-Id` header. An ID sent by the browser is ignored |
| 2 | `createApp`, `server/src/app.js:62` | Reads JSON up to 100 kB |
| 3 | `validate`, `server/src/common/http/validate.js:9` | Checks address parts, query and body. The controller reads `req.valid` |
| 4 | `createApp` | An unknown address throws `NotFoundError` |
| 5 | `createErrorHandler`, `server/src/common/errors/errorHandler.js:36` | Turns every error into the same answer |

Every error answer looks like this:

```json
{ "error": { "code": "EXCEEDS_ORDER", "message": "Only 20 bags are left.", "fieldErrors": [], "requestId": "..." } }
```

The codes and their statuses are in `shared/src/errorCodes.js`, so the website can use the same names. The classes are in `server/src/common/errors/errors.js`. All of them inherit from `AppError`, and it refuses a code that does not belong to its status.

**How to use it in your module**

```js
router.post('/things', validate({ body: z.strictObject({ name: z.string().min(1) }) }), controller);
// in a service:
throw new ConflictError('WRONG_STATUS', 'Only a draft can be submitted.');
```

Use `z.strictObject`. A plain `z.object` silently drops unknown fields instead of refusing them.

**Refused values.** The shared helpers for quantities and money throw `InputError`. The handler turns it into 422 with the field name. A transaction that keeps conflicting answers 409 `TRY_AGAIN`.

**Privacy.** For an unexpected error the user sees only a general sentence and, as "Error reference", the request ID. For other errors the website shows no ID (D80); every answer still carries it. The log keeps the request ID, the method, the kind of error and the places in the code (`safeDetails`, `server/src/common/errors/errorHandler.js:26`). It does **not** keep the message, the body or the address, because they can hold private data. The price: finding the cause can take longer.

### 1.2 Website shell (step F13)

**State:** Implemented (pull request 8) and Tested. Tests: `client/src/tests/` (30) and `e2e/website.spec.js` (3 tests, each in Chrome and Edge).

**Words.** **React** builds the page from small pieces called **components**. A **router** chooses the page from the address. **Tailwind** styles with class names. The **API client** is the one file that talks to the server. A **proxy** passes a request on to another program.

| Code, under `client/src/` | What it does |
|---|---|
| `app/theme.css` | Every colour, with a name. Tailwind's own colours are switched off. A test refuses colour codes in components |
| `app/router.jsx`, `routes` line 27 | Which address shows which page |
| `app/menu.js`, `visibleItems` line 21 | The menu items a user's roles allow |
| `app/layout/AppShell.jsx`, line 15 | Sidebar, top bar and content. The phone menu opens, takes the keyboard, and closes with Escape, a link or its button |
| `shared/api/apiClient.js`, `api` line 38 | Adds the CSRF token to changes, turns refusals into `ApiError`, notices an ended session, and says when the server cannot be reached |
| `shared/ui/states.jsx` | Loading, empty, error and "not allowed". Only the code `UNEXPECTED` shows "Error reference: ..." (D80) |
| `shared/ui/Brand.jsx` | `FullLogo` for white pages, `LogoTile` (crane and building on a white tile) for the sidebar and the phone header |
| `home/OverviewPage.jsx`, line 10 | Name, role and assigned places. No figures, because no module has any yet |
| `home/ProfilePage.jsx`, line 14 | My active logins, with "Log out" for other devices |

**The journey of a click on "Log out"**

1. `AppShell` calls `useLogout` (`auth/useCurrentUser.js`, line 41).
2. `api('POST', '/auth/logout')` sends the request with the CSRF token. The browser adds the cookie by itself.
3. The development proxy (`client/vite.config.js`) passes it to the server, which checks origin, login and token.
4. `forgetUser` empties what the browser remembered, and `RequireLogin` shows the login page.
5. If the server cannot be reached, the user stays on the page and is told. It would be wrong to claim a logout that did not happen.

**Why no token in browser storage?** Any script on the page can read `localStorage`. The session is in a cookie that scripts cannot read, and the CSRF token is only in memory. After a reload, `/auth/me` gives it again.

**The menu has two items** (Overview, My profile), for every role, because only these pages exist. The permission filter is tested with sample items. When you add a page, add its route and a menu item with its `permission`.

**Logo.** The project owner provided it. The original is `docs/assets/logo/constructflow-logo-original.png`. The website files in `client/src/assets/` were only cropped and resized; each is under 60 kB. The full logo is WebP, because as PNG it was too large. The tile's picture has an empty `alt`, because the name is written beside it and a screen reader should say it once.

**Why is the ID hidden?** A person who typed a wrong password can fix that alone; a long code only confuses. After an unexpected error they cannot, and the code lets the administrator find the line in the server log.

**Not built yet:** the project and site selector, tables, side panel and other shared components of `design/06` section 4, and icons.

### 1.3 `crudRoutes` and your contracts (steps F14, F15)

**State:** Implemented (pull request 9) and Tested. Tests: `server/tests/api/crudRoutes.test.js` and `server/tests/contracts/`.

**Words.** **CRUD** means create, read, update, delete. A **helper** is code written once and used by many.

**`crudRoutes`** (`server/src/common/http/crudRoutes.js`, `crudRoutes` line 49) makes the list, details, create, edit and delete addresses of a simple record. You give two permissions, a scope rule, the input schemas and your own action service.

| It does | It does not do |
|---|---|
| Login, permission, input check | Status rules, transactions, audit entries |
| 404 for a record of another place, also when an edit would move a record there | Any stock, money or budget rule |
| Refuses to start without a permission or scope rule (T-S06) | |

**An edit holds only what was sent.** Zod fills in a field's `.default()` when it is missing, even in an edit. `onlySent` (`server/src/common/http/onlySent.js`) removes every field the browser did not send, so your service never overwrites one by accident (F053). A field that is not in the edit schema refuses the whole edit with 422.

Your service must still refuse an edit or delete that the record's status does not allow, for example of a record that was ever submitted.

**Your part of the contracts (F15).** `FakeProjectRecords.js`, `FakeRequestRecords.js` and `FakeSiteStockRecords.js` in `server/tests/fakes/site/`. A **fake** is a small stand-in that keeps its data in memory. A **contract test** states what a service must do; the fake passes it now and your real service must pass it later. The fields are in `design/05_API_CONTRACT.md`, section 5.

### 1.4 Shared list components

**State:** Implemented (pull request 10) and Tested. Tests: `client/src/tests/pages.test.jsx`.

| Component, in `client/src/shared/ui/` | What it is |
|---|---|
| `DataTable.jsx` | The list; on a phone each row is a card |
| `FilterBar.jsx`, `Pagination.jsx` | Search, filters and pages, all done by the server |
| `SidePanel.jsx` | The panel beside the list; it takes the whole screen on a phone |
| `SelectField.jsx`, `StatusBadge.jsx` | A drop-down, and "Active" or "Inactive" in words |
| `ConfirmDialog.jsx`, `ReasonDialog.jsx` | A question before a step that matters |
| `HistoryList.jsx` | Who changed the record, and when |
| `RecordListPage.jsx` | All of these put together, used by the three pages (`RecordListPage` line 24) |
| `useRecordForm.js` | Sends only changed fields, and shows the server's field errors (`useRecordForm` line 9) |

**Unsaved changes.** Closing the panel, choosing another record or leaving the page asks first. **Two people at once:** the second gets "Somebody else changed this", and the panel loads the new values.

**Using it for your module:** give `RecordListPage` your columns, filters, six API calls (`client/src/shared/api/recordApi.js`) and a form.

## 2. What happens when you click a button

Example: the user presses **"Confirm delivery"**. *(Planned journey. Real code and line numbers are added after implementation.)*

| Step | Where | What happens |
|---|---|---|
| 1 | React page | The button asks for confirmation, then calls `siteReceiptApi.js` |
| 2 | `siteReceiptApi.js` | Sends `POST /api/v1/site-receipts` with the security token and a key that stops repeats |
| 3 | Middleware | Checks: logged in? Token correct? Permission? Input valid? |
| 4 | Controller | Reads the input and the user, then calls `SiteReceiptActions.confirm` |
| 5 | Action service | Checks assignment, status and "different person". Opens one transaction |
| 6 | Inside the transaction | Asks `TransitRecords.confirmIssue` of M2. Adds site stock with `SiteStockRecords.receive`. Updates the request line. Asks `CostingService.record` of M4 |
| 7 | Models | Mongoose saves the changes in MongoDB |
| 8 | Audit log | "Who did what" is saved in the same transaction |
| 9 | Commit | Everything becomes permanent together. On any error, nothing is saved |
| 10 | Back to React | The answer arrives. The list refreshes and the site now holds 95 bags |

## 3. Difficult logic, step by step

These parts are special to you. Study them first.

### 3.1 One request line from approval to delivery

| Event | Approved | Reserved | Being bought | Sent | Received | Lost | Can still be sent |
|---|---|---|---|---|---|---|---|
| Approved, 80 in stock | 200 | 80 | 0 | 0 | 0 | 0 | 200 |
| Requisition for the shortage | 200 | 80 | 120 | 0 | 0 | 0 | 200 |
| Goods arrive and are reserved | 200 | 200 | 0 | 0 | 0 | 0 | 200 |
| 100 sent | 200 | 100 | 0 | 100 | 0 | 0 | 100 |
| Site confirms 95 | 200 | 100 | 0 | 100 | 95 | 0 | 100 |
| Loss of 5 authorized | 200 | 100 | 0 | 100 | 95 | 5 | 105 |

`can still be sent = approved - sent + lost + found and brought back`

**No double release (D57).** A requisition for 120 is rejected: the shortage goes from 0 back to 120. Then the returned draft is cancelled. The shortage stays 120, because the draft no longer claims anything. Without this rule it would become 240.

### 3.2 Order quantity and request allocation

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

### 3.3 Site balance

`site balance = received - used - wasted - returned`

200 received - 185 used - 5 wasted - 10 returned = **0**.

### 3.4 Variance and waste rate

`actual = used + wasted`, `variance = actual - plan`, `variance % = variance / plan x 100`, `waste rate = wasted / actual x 100`

| Plan | Used | Wasted | Actual | Variance | Variance % | Waste rate |
|---|---|---|---|---|---|---|
| 500 | 530 | 20 | 550 | +50 | +10% | 3.6% |
| 500 | 185 | 5 | 190 | -310 | -62% | 2.6% |
| 0 | 10 | 0 | 10 | +10 | N/A | 0% |
| 100 | 0 | 0 | 0 | -100 | -100% | N/A |

Dividing by zero has no answer, so the screen shows N/A. More use than planned is a warning, not proof of waste.

## 4. Features

Every feature has the same headings, so you can find answers quickly. API answers follow the common shape in `design/05_API_CONTRACT.md`.

### M3.1 Projects and sites

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes, except the site-closing checks | Yes, except the site-closing checks | pull request 11 |

- **Problem:** Requests come without saying which project or block they are for.
- **Why we need it:** Material, cost and access all depend on project and site.
- **How to use it:** The administrator creates the project with its first site. The project manager adds sites and phases.

**Closing a site is only partly checked.** An unfinished request blocks it (F059, built with M3.3), and so does a delivery on the way (F060, built with M2.4). Material on the site, missing quantities and returns are not checked, because those features do not exist yet (F058, F060 to F062, D97).

**Rules and calculations.** A project has one or more sites (D30). Staff see only assigned sites. A site cannot be closed while it holds material or has an unfinished request, delivery or return. After closing, its records can no longer be posted or reversed (D58). For a genuine error, the project manager opens the site for correction with a reason, and closes it again (D59). A project on hold accepts no new work, but deliveries on the way, use, returns and corrections can be finished (D62).

> **Example:** Project "Harbour Heights" has Site A and Site B. Site A staff cannot open Site B records.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Projects | `/projects` | List + side form |
| Project details, sites and phases | `/projects/:id` | Details |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| See projects (only assigned projects) | `GET /api/v1/projects` | - | - |
| Details | `GET /api/v1/projects/:id` | - | - |
| Create | `POST /api/v1/projects` | name, client, location, dates, first site | - |
| Edit projects | `PATCH /api/v1/projects/:id` | changed fields, version | - |
| Change status (PLANNED to ACTIVE. ACTIVE to ON_HOLD and back (D62). ACTIVE to COMPLETED only when all sites are closed (D58). COMPLETED to ACTIVE) | `POST /api/v1/projects/:id/change-status` | status, reason | - |
| Sites of the project | `GET /api/v1/projects/:id/sites` | - | - |
| Add a site | `POST /api/v1/projects/:id/sites` | name, address | - |
| Edit sites (phases: name, status, progress) | `PATCH /api/v1/sites/:id` | name, address, phases, version | - |
| Close (ACTIVE or UNDER_CORRECTION to CLOSED. Refused while it holds material, or a request, delivery, missing quantity or return is unfinished (D58)) | `POST /api/v1/sites/:id/close` | reason | - |
| Open for correction (CLOSED to UNDER_CORRECTION. Refused while the project is COMPLETED (D59)) | `POST /api/v1/sites/:id/open-for-correction` | reason | - |

**Example request:** `POST /api/v1/projects`

```json
{ "name": "Harbour Heights", "clientName": "Example Client", "location": "Colombo", "startDate": "2027-01-05",
  "site": { "name": "Site A", "address": "Harbour Road" } }
```

**Answer:** `{ "data": { "id": "...", "code": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/site/pages/` | The screens above |
| Calls to the server | `client/src/modules/site/api/projectApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/site/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/site/routes/project.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/site/controllers/project.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/site/actions/ProjectActions.js` | Class `ProjectActions`. Runs each action in one transaction |
| Model | `server/src/modules/site/models/project.model.js` | Shape of the record in MongoDB |

**Database**

`projects`: construction projects. Unique: code; name, without regard to capital letters.

| Field | Type |
|---|---|
| `code` | text, unique |
| `name`, `clientName`, `location` | text |
| `startDate`, `endDate` | date |
| `status` | status |
| `siteCounter`, `activityVersion` | numbers |

`sites`: places inside a project, with phases. Unique: project + code; project + name.

| Field | Type |
|---|---|
| `projectId` | link to projects |
| `code` | text |
| `name`, `address` | text |
| `status` | status |
| `phases` | list of ID, name, status, progress |

**Security**

| Permission | Who has it |
|---|---|
| `site.project.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Finance officer, Finance manager, Administrator, Owner / auditor |
| `site.project.create` | Administrator |
| `site.project.manage` | Project manager |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `NOT_FOUND` | It does not exist, or it is not yours to see |
| `WRONG_STATUS` | This step is not possible in the current status |
| `OLD_VERSION` | Somebody changed the record after you opened it |

**OOP.** **Abstraction:** other modules ask `requireActiveSite` and do not read the collection.

**Other modules**

- It calls: None outside M3.
- It is called by: M2 uses `ProjectRecords.requireActiveSite`, M1 and M4 use `ProjectRecords.requireActiveProject`. M1 requests for quotation use `ProjectRecords.get` and `lockActiveSite` (on `m1/rfqs`).

**Transaction.** One record and its audit entry. If one part fails, everything is cancelled.

**Test it alone.** Log in as Site A staff and open a Site B address: 404.

**Show it in the viva.** Show two sites and different access.

#### M3.1 code walkthrough

**Closing a site is only partly checked.** An unfinished request blocks it (F059, built with M3.3), and so does a delivery on the way (F060, built with M2.4). Material on the site, missing quantities and returns are not checked, because those features do not exist yet (F058, F060 to F062, D97).

**State:** Implemented (pull request 11) and Tested. Tests: `server/tests/api/projects.test.js`, `server/tests/contracts/ProjectRecords.contract.test.js`, `client/src/tests/projects.test.jsx`, `e2e/projects.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The list | `ProjectListPage`, `client/src/modules/site/pages/ProjectListPage.jsx:20` | Uses the shared list; a row opens the project's own page |
| The project page | `ProjectDetailPage`, `client/src/modules/site/pages/ProjectDetailPage.jsx:57` | Facts, sites, phases, status buttons, history |
| The addresses | `projectRoutes`, `server/src/modules/site/routes/project.routes.js:26` | Login, permission, input check. The place is checked in the action |
| Create | `create`, `server/src/modules/site/actions/ProjectActions.js:286` | Project `PRJ-0001` and its first site `SITE-01` in one transaction |
| Add a site | `addSite`, `server/src/modules/site/actions/ProjectActions.js:381` | The next number is counted on the project, inside the transaction |
| The lock | `#touch`, `server/src/modules/site/actions/ProjectActions.js:271` | Every site change writes to its project first, so a project cannot be completed while a site is added or opened |
| Status | `changeStatus`, `server/src/modules/site/actions/ProjectActions.js:343` | Uses `statusChange` with a reason. `#requireAllClosed` refuses completing with an open site |
| Close and correct | `#changeSite`, `server/src/modules/site/actions/ProjectActions.js:424` | Close, or open for correction, each with a reason |
| Phases | `checkPhases`, `server/src/modules/site/actions/ProjectActions.js:64` | Planned is 0, completed is 100; names differ; none is removed |
| Other code | `requireAssignableProject`, `server/src/modules/site/records/ProjectRecords.js:51` | Only open places can be given to a user. `sitesOfProjects` and `projectsOfSites` tell `ScopeService` who sees what |

**Who sees what (D92).** A project manager sees their projects and all their sites. A site engineer sees only projects that have one of their sites, and in them only their sites. Other projects answer 404.

**Read-only (D95).** A closed site, also under correction, and a completed project can only change their status.

**Why is the site number counted on the project?** A separate counter before the transaction would skip a number after each refused name. Counted inside, two adds at the same moment conflict, one is repeated, and each gets its own number.

### M3.2 Material plans

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes (pull request 14) | Yes, except revisions | pull request 14 |

- **Problem:** Sites ask for material without a plan, so overuse is not noticed.
- **Why we need it:** You can measure variance only if there is a plan.
- **How to use it:** Choose a site. Add phase, material, quantity and waste limit. Submit. The project manager approves.

**Rules and calculations.** 1 to 20 lines, each material once, each with a phase of the site, a quantity above 0 and a waste limit of 0 to 100 percent. A site may have several plans (D116). A planned project may already have plans (D119). The person who prepared, edited or submitted a plan cannot approve it. An approved plan cannot be changed: **revisions are not built** (F072). Later, a plan cannot go below the quantity already requested (F011).

> **Example:** Plan 500 bags, a request of 200 is submitted: the plan shows 200 requested and 300 left.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Material plans | `/material-plans` | List |
| Material plan form | `/material-plans/new` | Multi-line form |
| Material plan details and revision | `/material-plans/:id` | Details + approval |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/material-plans` | - | - |
| Details | `GET /api/v1/material-plans/:id` | - | - |
| Create draft | `POST /api/v1/material-plans` | siteId, lines[phaseId, materialId, quantity, wasteLimit] | - |
| Edit draft | `PATCH /api/v1/material-plans/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/material-plans/:id` | version | - |
| Submit (DRAFT to SUBMITTED) | `POST /api/v1/material-plans/:id/submit` | version | - |
| Approve (SUBMITTED to APPROVED) | `POST /api/v1/material-plans/:id/approve` | version | - |
| Reject (SUBMITTED to DRAFT) | `POST /api/v1/material-plans/:id/reject` | version, reason | - |
| **Not built:** request revision (APPROVED to APPROVED (revision waiting)) | POST /api/v1/material-plans/:id/request-revision | lines, reason | - |
| **Not built:** decide revision (APPROVED (revision waiting) to APPROVED) | POST /api/v1/material-plans/:id/decide-revision | approve or reject, reason | Yes |
| Cancel (DRAFT to CANCELLED) | `POST /api/v1/material-plans/:id/cancel` | version, reason | - |

**If it is rejected.** The record becomes a draft again and shows "Returned" with the person, time and reason. Correct it and submit again, or cancel it with a reason. It can never be deleted, because it was already submitted. The history keeps a copy of every submission.

**Example request:** `POST /api/v1/material-plans`

```json
{ "siteId": "...", "lines": [{ "phaseId": "...", "materialId": "...", "quantity": "500", "wasteLimit": "5" }] }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/site/pages/MaterialPlanPages.jsx` | List, new plan, one plan |
| Form | `client/src/modules/site/components/DocumentForms.jsx` | The lines of a plan or a request |
| Calls to the server | `client/src/modules/site/api/documentApi.js` | Sends requests |
| Input rules | `shared/src/site/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/site/routes/plan.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/site/actions/MaterialPlanActions.js` | Class `MaterialPlanActions`. Runs each action in one transaction |
| Model | `server/src/modules/site/models/materialPlan.model.js` | Shape of the record in MongoDB |

**Database**

`materialPlans`: planned quantities. Must be unique or fast to find: number; site.

| Field | Type |
|---|---|
| `number` | text, unique |
| `siteId` | link to sites |
| `projectId` | link to projects |
| `status` | status |
| `pendingRevision` | lines, reason, by |
| `history` | earlier versions |
| `lines` | 1 to 20 material lines: phaseId; materialId (link to materials) and a copy of its code, name and unit; plannedQuantity; wasteLimitPercent, in hundredths; requestedQuantity |

**Security**

| Permission | Who has it |
|---|---|
| `site.plan.read` | Site engineer / supervisor, Project manager, Owner / auditor |
| `site.plan.prepare` | Site engineer / supervisor |
| `site.plan.approve` | Project manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `SAME_PERSON` | You cannot approve your own work |
| `EXCEEDS_REQUEST` | More than the request or plan allows |
| `WRONG_STATUS` | This step is not possible in the current status |

**OOP.** **Encapsulation:** the planned quantity changes only in a draft; the requested quantity changes only through a site request.

**Other modules**

- It calls: `MaterialRecords.markUsed` and `requireActive` (M2).
- It is called by: None.

**Transaction.** Approval and audit together. If one part fails, everything is cancelled.

**Test it alone.** Give one material on two lines: refused at the second line.

**Show it in the viva.** Show the plan and its approval.

**Code walkthrough**

**State:** Tested and merged (pull request 14). Tests: `server/tests/api/siteRequests.test.js` ("material plans"), `e2e/requests.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The lines | `#lines`, `server/src/modules/site/actions/MaterialPlanActions.js:129` | Checks phase, material, quantity and waste limit; copies the material's code, name and unit |
| Create | `create`, `server/src/modules/site/actions/MaterialPlanActions.js:157` | Number `MP-2026-0001`, the plan and its audit entry in one transaction |
| Submit, approve, return, cancel | `changeStatus`, `server/src/modules/site/actions/MaterialPlanActions.js:212` | `statusChange` checks permission, place, status, version and person |
| The addresses | `planRoutes`, `server/src/modules/site/routes/plan.routes.js:17` | Login, permission, input check |
| The page | `PlanDetailPage`, `client/src/modules/site/pages/MaterialPlanPages.jsx:86` | Lines, buttons and history |

### M3.3 Site requests

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | Yes (pull request 14) | Yes, up to approval, close and cancel | pull request 14 |

- **Problem:** Urgent phone requests are lost or repeated.
- **Why we need it:** A request starts the complete ConstructFlow process.
- **How to use it:** Choose the plan, warehouse, date and quantity. Submit. The project manager approves.

**What is built:** draft, submit, approve, return, cancel and close. A shortage can be requisitioned (M1.2), ordered and received into the warehouse, and sent to the site (M2.4, on `m2/material-issues`). Site receipts are not built yet (F071).

**Stock on the request page.** For readers of stock, each line of an open request shows free stock, reserved, being bought, unclaimed shortage and sent (`client/src/modules/site/components/StockForRequest.jsx`, `StockForRequest`, line 15). The warehouse manager reserves free stock there (D159).

**Goods on the way.** `removeDispatched`, `server/src/modules/site/records/RequestRecords.js` line 163, takes a reversed dispatch off the request. For a closed request the quantity is given up and goes back to the material plan (`#giveBackToPlan`, line 178). A site cannot be closed while goods are on the way: `#requireNothingOnTheWay`, `server/src/modules/site/actions/ProjectActions.js` line 453.

**Rules and calculations.** A request takes its lines from one approved plan and never more than the plan has left, not even with a reason (D120). The plan quantity is taken at **submit** and given back by return or cancel; close gives back what is not delivered (D117). The manager approves the full quantity or rejects with a reason. Both submissions stay in the history (D65). Approval needs an approved budget (D64), checks what is left of it, reserves the stock there is and saves the rest as a shortage, all in one transaction. The expected price is the latest purchase price, else the opening stock cost (D119); for a material never bought the manager types an estimate (D54). Closing releases what is still reserved. Priority is Normal or Urgent (D119).

> **Example:** 200 bags approved, 80 available: 80 are reserved, 120 are the shortage.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Site requests | `/site-requests` | List |
| Site request form | `/site-requests/new` | Multi-line form |
| Site request details | `/site-requests/:id` | Details + approval |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/site-requests` | - | - |
| Details | `GET /api/v1/site-requests/:id` | - | - |
| Create draft | `POST /api/v1/site-requests` | materialPlanId, warehouseId, priority, requiredDate, lines[planLineId, quantity] | - |
| Edit draft | `PATCH /api/v1/site-requests/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/site-requests/:id` | version | - |
| Submit (DRAFT to SUBMITTED) | `POST /api/v1/site-requests/:id/submit` | version | - |
| Approve (SUBMITTED to APPROVED) | `POST /api/v1/site-requests/:id/approve` | version; estimates, only for a material never bought (D54) | Yes |
| Reject (SUBMITTED to DRAFT) | `POST /api/v1/site-requests/:id/reject` | version, reason | - |
| Close (APPROVED, PARTLY_DELIVERED to CLOSED) | `POST /api/v1/site-requests/:id/close` | version, reason | Yes |
| Cancel (DRAFT, SUBMITTED to CANCELLED) | `POST /api/v1/site-requests/:id/cancel` | version, reason | - |

**If it is rejected.** The record becomes a draft again and shows "Returned" with the person, time and reason. Correct it and submit again, or cancel it with a reason. It can never be deleted, because it was already submitted. The history keeps a copy of every submission.

**Example request:** `POST /api/v1/site-requests`

```json
{ "materialPlanId": "...", "warehouseId": "...", "priority": "URGENT", "requiredDate": "2027-01-15",
  "lines": [{ "planLineId": "...", "quantity": "200" }] }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/site/pages/SiteRequestPages.jsx` | List, new request, one request |
| Calls to the server | `client/src/modules/site/api/documentApi.js` | Sends requests; approve and close send a repeat key |
| Input rules | `shared/src/site/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/site/routes/request.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/site/actions/SiteRequestActions.js` | Class `SiteRequestActions`. Runs each action in one transaction |
| Record service | `server/src/modules/site/records/RequestRecords.js` | What M1, M2 and M4 may ask and tell about a request line |
| Model | `server/src/modules/site/models/siteRequest.model.js` | Shape of the record in MongoDB |

**Database**

`siteRequests`: what a site asks for. Must be unique or fast to find: number; site + status.

| Field | Type |
|---|---|
| `number` | text, unique |
| `materialPlanId` | link to materialPlans |
| `siteId` | link to sites |
| `projectId` | link to projects |
| `warehouseId` | link to warehouses |
| `priority` | fixed list |
| `requiredDate` | date |
| `status` | status |
| `approval` | by, time, reason |
| `lines` | 1 to 20 material lines: planLineId; materialId (link to materials) and a copy of its code, name and unit; requestedQuantity; planHeldQuantity (what it holds of the plan now); expectedUnitPriceCents; requisitionedQuantity, being bought now (D57); reservedQuantity; dispatchedQuantity; receivedQuantity; lostQuantity; broughtBackQuantity; closedQuantity |

**Security**

| Permission | Who has it |
|---|---|
| `site.request.read` | Procurement officer, Procurement manager, Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Finance manager, Owner / auditor |
| `site.request.prepare` | Site engineer / supervisor |
| `site.request.approve` | Project manager. Not the person who did the previous step |
| `site.request.close` | Project manager |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `BUDGET_EXCEEDED` | Not enough budget |
| `SAME_PERSON` | You cannot approve your own work |
| `EXCEEDS_REQUEST` | More than the request or plan allows |

**OOP.** **Encapsulation:** all quantities of a line are changed only by `RequestRecords`, so they always fit together.

**Other modules**

- It calls: `BudgetRecords.checkAndHold` (M4), `CostingService.getExpectedPrice` (M4), `StockRecords.reserve` and `release` (M2). `RequisitionRecords.endClaims` (M1) at close.
- It is called by: M1 and M2 use `RequestRecords.getLine`, `RequestRecords.addRequisitioned`, `RequestRecords.addDispatched`. M1 requests for quotation use `getLine` when sent (on `m1/rfqs`).
- With purchase orders (M1.5, on `m1/purchase-orders`): `getCommitted` also takes the order prices of what issued orders still have to deliver, and M1 calls `removeRequisitioned` when an order is closed short.

**Transaction.** Request, reservation, budget check and audit together. If one part fails, everything is cancelled.

**Test it alone.** Open 80 bags of stock, approve a request of 200: 80 reserved, 120 short.

**Show it in the viva.** Approve 200 bags and show 80 reserved and 120 short.

**Code walkthrough**

**State:** Tested and merged (pull request 14). Tests: `server/tests/api/siteRequests.test.js`, `server/tests/contracts/RequestRecords.contract.test.js`, `client/src/tests/siteRequests.test.jsx`, `e2e/requests.spec.js`.

| Step | Code | What happens |
|---|---|---|
| The lines | `#lines`, `server/src/modules/site/actions/SiteRequestActions.js:198` | Each line comes from a line of the plan and fits what is left |
| Take from the plan | `#holdPlan`, `server/src/modules/site/actions/SiteRequestActions.js:311` | At submit. Two submits of one plan conflict in the database, so the second sees what the first took |
| Give back | `#releasePlan`, `server/src/modules/site/actions/SiteRequestActions.js:329` | Return, cancel and close. Never more than the line still holds |
| Prices | `#priceLines`, `server/src/modules/site/actions/SiteRequestActions.js:391` | The expected price of each line, or the typed estimate |
| Approve | `approve`, `server/src/modules/site/actions/SiteRequestActions.js:414` | Budget, price, reservation, shortage and audit entry, or nothing |
| Close | `close`, `server/src/modules/site/actions/SiteRequestActions.js:464` | Ends the claims of requisitions and releases the reservation, once |
| Quantities for other modules | `getCommitted`, `server/src/modules/site/records/RequestRecords.js:294` | Undelivered quantity times expected price |

**Who sees a price.** Only a role with `finance.cost.read` that also covers this request (D121). A site engineer, storekeeper or warehouse manager gets no price from any address. A site engineer of project A who is also project manager of project B sees prices on B only. The budget left needs `finance.budget.read` in the same way. Each is asked with `ScopeService.allows`.

### M3.4 Site receipts

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No (on `m3/site-receipts`, not merged) | Partly: not every check has run since the last change (2026-12-30) | branch `m3/site-receipts` |

- **Problem:** The warehouse says 100 were sent, but the site says 95 arrived.
- **Why we need it:** The site balance and project cost must use what really arrived.
- **How to use it:** Open "Site receipts". The deliveries on the way are at the top. Press one, say what was accepted and what is missing for every line, and confirm.

**Rules and calculations.**

- accepted + missing = sent, on every line. Goods damaged on the way count as missing. Missing goods need a reason.
- One confirmation counts for each dispatch. It is posted at once.
- The received date is today or earlier, and not before the day of the dispatch (D161).
- **Only accepted goods** enter site stock and become project cost, once. From then on they are no longer "committed budget" (F071).
- Missing goods stay in transit in a missing-delivery record (M2's guide, M2.4).
- Only the project manager reverses a receipt, with a reason, and never the person who confirmed it. It is refused when the site no longer holds the goods, or the finance manager already decided about the missing ones. An undecided missing-delivery record becomes **Cancelled** (D162, D163).
- A project on hold still accepts deliveries. A site open for correction too (D59). A closed site does not.
- A site cannot close while it holds material (F058), or while anything is on the way or missing without a decision (F061).

> **Example:** 100 sent, 95 accepted, 5 missing. The site holds 95, the project is charged for 95, and 5 are still "on the way" until the finance manager decides.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Site receipts | `/site-receipts` | Waiting deliveries, then the list |
| Confirm delivery | `/site-receipts/new` | Multi-line form |
| Site receipt details | `/site-receipts/:id` | Details + reverse |
| Site stock | `/site-stock` | List: site, material, on site |

Site stock does not yet show used, wasted or returned: those features are not built. Export is not built (F073).

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| See site receipts | `GET /api/v1/site-receipts` | status, materialIssueId | - |
| Details | `GET /api/v1/site-receipts/:id` | - | - |
| Confirm a delivery (confirms and posts in one step) | `POST /api/v1/site-receipts` | materialIssueId, receivedDate, lines[issueLineId, accepted, missing, reason] | Yes |
| Reverse (POSTED to REVERSED) | `POST /api/v1/site-receipts/:id/reverse` | version, reason | Yes |
| See site balances | `GET /api/v1/site-balances` | page, pageSize | - |

**Example request:** `POST /api/v1/site-receipts`

```json
{ "materialIssueId": "...", "receivedDate": "2026-12-30",
  "lines": [{ "issueLineId": "...", "accepted": "95", "missing": "5", "reason": "Not on the vehicle" }] }
```

**Answer:** `{ "data": { "id": "...", "status": "POSTED", "version": 1 }, "meta": { "requestId": "..." } }`

**Files**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/site/pages/SiteReceiptPages.jsx` | List, confirm, details, site stock |
| Calls to the server | `client/src/modules/site/api/siteReceiptApi.js` | Sends requests |
| Input rules | `shared/src/site/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/site/routes/siteReceipt.routes.js` | Login, permission and validation for each address |
| Action service | `server/src/modules/site/actions/SiteReceiptActions.js` | Class `SiteReceiptActions`. Each action is one transaction |
| Record service | `server/src/modules/site/records/SiteStockRecords.js` | The only place that changes site quantities |
| Models | `server/src/modules/site/models/siteReceipt.model.js`, `siteBalance.model.js` | Shape of the records in MongoDB |

**Database**

`siteReceipts`: what really arrived at a site. Unique: the number; one active receipt for each material issue.

| Field | Type |
|---|---|
| `number` | text, unique |
| `materialIssueId`, `siteRequestId` | links |
| `siteId`, `projectId`, `warehouseId` | links |
| `receivedDate` | date |
| `status`, `active` | POSTED or REVERSED; active is false once reversed |
| `lines` | 1 to 20: issueLineId, requestLineId, materialId and a copy of its code, name and unit, sentQuantity, acceptedQuantity, missingQuantity, missingReason |

`siteBalances`: how much is at each site now. Unique: site + material.

| Field | Type |
|---|---|
| `siteId`, `projectId`, `materialId` | links |
| `onHandQuantity` | quantity, never below zero |

**Security**

| Permission | Who has it |
|---|---|
| `site.receipt.read` | Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Owner / auditor |
| `site.receipt.confirm` | Site engineer / supervisor |
| `site.receipt.reverse` | Project manager. Not the person who did the previous step |
| `site.stock.read` | Site engineer / supervisor, Project manager, Finance manager, Owner / auditor |

Every request also needs login and an assigned project, site or warehouse. No answer, history or audit entry of these pages holds a price or value.

**Common errors**

| Code | Meaning |
|---|---|
| `WRONG_STATUS` | The dispatch is not on the way, or the site is closed |
| `INVALID_INPUT` | A field is missing or wrong, or the numbers do not add up |
| `HAS_DEPENDENT_RECORDS` | A later step depends on the receipt |
| `SAME_PERSON` | Another person must reverse it |

**OOP.** **Composition:** one action coordinates services of three modules. It never touches their data itself.

**Other modules**

- Confirm calls: `TransitRecords.getIssue` and `confirmIssue` (M2), `ProjectRecords.lockOpenSite`, `RequestRecords.addReceived`, `SiteStockRecords.receive` (M3), `CostingService.record` (M4).
- Reverse calls: `TransitRecords.undoConfirm` (M2), `SiteStockRecords.reverseReceipt`, `RequestRecords.removeReceived` (M3), `CostingService.reverse` (M4).

**Transaction.** Issue, missing-delivery records, site balance, request, value and audit together. If one part fails, everything is cancelled.

**Test it.** `server/tests/api/siteReceipts.test.js`, `server/tests/api/siteReceipts.random.test.js` (random mixes with fixed seeds; need Docker) and `client/src/tests/siteReceipts.test.jsx`.

**Show it in the viva.** Confirm 95 of 100: show the request, site stock and budget, then try to close the site.

**Code walkthrough: confirming**

1. The route gets `POST /site-receipts` and checks login, permission and input (`server/src/modules/site/routes/siteReceipt.routes.js`).
2. `create`, `server/src/modules/site/actions/SiteReceiptActions.js` line 134, checks the places, then runs one transaction with the repeat key.
3. `#lines` (line 105) checks that accepted plus missing is what was sent.
4. `confirmIssue`, `server/src/modules/inventory/records/TransitRecords.js` line 77, makes the issue Confirmed and records what is missing.
5. `#arrive` (line 206 of the action) counts the accepted goods: `addReceived`, `receive` and `record`.

**Code walkthrough: reversing.** `reverse`, `server/src/modules/site/actions/SiteReceiptActions.js` line 232: `undoConfirm` (`server/src/modules/inventory/records/TransitRecords.js` line 138), then `#takeBack` (line 269 of the action) for each line.

> **Ask yourself:** why does the project manager get `HAS_DEPENDENT_RECORDS` after a loss was authorized? Because the finance manager's decision was made from this receipt.

### M3.5 Consumption

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Nobody records what the material was used for.
- **Why we need it:** Real use must be compared with the plan.
- **How to use it:** Choose the plan line. Enter quantity, date and activity. Post.

**Rules and calculations.** Cannot use more than the site holds. No future dates (D37). It adds no new project cost, only changes "on site" to "used".

> **Example:** Site has 200. Use 185. Site balance = 15. At LKR 1,912 each, consumption cost is 353,720.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Consumption | `/consumptions` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/consumptions` | - | - |
| Details | `GET /api/v1/consumptions/:id` | - | - |
| Create draft | `POST /api/v1/consumptions` | planLineId, quantity, usedDate, activity | - |
| Edit draft | `PATCH /api/v1/consumptions/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/consumptions/:id` | version | - |
| Post (DRAFT to POSTED) | `POST /api/v1/consumptions/:id/post` | - | Yes |
| Reverse (POSTED to REVERSED) | `POST /api/v1/consumptions/:id/reverse` | reason | Yes |

**Example request:** `POST /api/v1/consumptions`

```json
{ "planLineId": "...", "quantity": "185", "usedDate": "2026-12-27", "activity": "Column concrete" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/site/pages/` | The screens above |
| Calls to the server | `client/src/modules/site/api/consumptionApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/site/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/site/routes/consumption.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/site/controllers/consumption.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/site/actions/ConsumptionActions.js` | Class `ConsumptionActions`. Runs each action in one transaction |
| Model | `server/src/modules/site/models/consumption.model.js` | Shape of the record in MongoDB |

**Database**

`consumptions`: material used in work. Must be unique or fast to find: number; plan line.

| Field | Type |
|---|---|
| `number` | text, unique |
| `siteId` | link to sites |
| `materialPlanId` | link to materialPlans |
| `planLineId` | line |
| `materialId` | link to materials |
| `quantity` | quantity |
| `usedDate` | date |
| `activity` | text |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `site.usage.read` | Site engineer / supervisor, Project manager, Owner / auditor |
| `site.usage.post` | Site engineer / supervisor |
| `site.usage.reverse` | Project manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `INSUFFICIENT_STOCK` | Not enough stock |
| `INVALID_INPUT` | A field is missing or wrong |

**OOP.** **Reuse:** use, waste and returns all use `SiteStockRecords`.

**Other modules**

- It calls: `CostingService.record`.
- It is called by: None.

**Transaction.** Site balance, value and audit together. If one part fails, everything is cancelled.

**Test it alone.** Use 201 from 200: refused.

**Show it in the viva.** Post 185 and show the site balance.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M3.6 Waste

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Waste is hidden inside normal use.
- **Why we need it:** Waste costs money and can be reduced only when it is visible.
- **How to use it:** Choose the plan line. Enter quantity, date and reason. Post.

**Rules and calculations.** waste rate = waste / (use + waste) x 100. Above the limit on the plan, a warning is shown. If both are zero, show N/A.

> **Example:** Used 185, wasted 5: 5 / 190 x 100 = 2.6%. Waste cost = 5 x 1,912 = 9,560.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Waste | `/wastes` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/wastes` | - | - |
| Details | `GET /api/v1/wastes/:id` | - | - |
| Create draft | `POST /api/v1/wastes` | planLineId, quantity, wasteDate, reason | - |
| Edit draft | `PATCH /api/v1/wastes/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/wastes/:id` | version | - |
| Post (DRAFT to POSTED) | `POST /api/v1/wastes/:id/post` | - | Yes |
| Reverse (POSTED to REVERSED) | `POST /api/v1/wastes/:id/reverse` | reason | Yes |

**Example request:** `POST /api/v1/wastes`

```json
{ "planLineId": "...", "quantity": "5", "wasteDate": "2026-12-27", "reason": "SPILLAGE" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/site/pages/` | The screens above |
| Calls to the server | `client/src/modules/site/api/wasteApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/site/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/site/routes/waste.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/site/controllers/waste.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/site/actions/WasteActions.js` | Class `WasteActions`. Runs each action in one transaction |
| Model | `server/src/modules/site/models/waste.model.js` | Shape of the record in MongoDB |

**Database**

`wastes`: material wasted. Must be unique or fast to find: number; plan line.

| Field | Type |
|---|---|
| `number` | text, unique |
| `siteId` | link to sites |
| `materialPlanId` | link to materialPlans |
| `planLineId` | line |
| `materialId` | link to materials |
| `quantity` | quantity |
| `wasteDate` | date |
| `reason` | text |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `site.usage.read` | Site engineer / supervisor, Project manager, Owner / auditor |
| `site.usage.post` | Site engineer / supervisor |
| `site.usage.reverse` | Project manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `INSUFFICIENT_STOCK` | Not enough stock |
| `INVALID_INPUT` | A field is missing or wrong |

**OOP.** **Single responsibility:** `wasteRate.js` only calculates.

**Other modules**

- It calls: `CostingService.record`.
- It is called by: None.

**Transaction.** Site balance, value and audit together. If one part fails, everything is cancelled.

**Test it alone.** Unit test `wasteRate.js` with 185 and 5, and with 0 and 0.

**Show it in the viva.** Show the waste rate and its cost.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

### M3.7 Site returns

| Planned | Implemented | Tested | Commit checked |
|---|---|---|---|
| Yes | No | No | - |

- **Problem:** Extra material is left at the site.
- **Why we need it:** Unused material still has value.
- **How to use it:** Choose material, quantity and warehouse. Dispatch. The warehouse confirms it.

**Rules and calculations.** Cannot return more than the site holds. The project pays until the warehouse accepts good material.

> **Example:** 200 received, 185 used, 5 wasted: 10 can be returned.

**Screens**

| Screen | Address | Type |
|---|---|---|
| Site returns | `/site-returns` | List + side form |

**What a user can do**

| Action | Request | Input | Repeat key |
|---|---|---|---|
| List, search, filter, page | `GET /api/v1/site-returns` | - | - |
| Details | `GET /api/v1/site-returns/:id` | - | - |
| Create draft | `POST /api/v1/site-returns` | siteId, warehouseId, materialId, quantity, reason, correctsId | - |
| Edit draft | `PATCH /api/v1/site-returns/:id` | changed fields, version | - |
| Delete a draft that was never submitted | `DELETE /api/v1/site-returns/:id` | version | - |
| Dispatch (DRAFT to DISPATCHED) | `POST /api/v1/site-returns/:id/dispatch` | - | Yes |
| Reverse (DISPATCHED to REVERSED) | `POST /api/v1/site-returns/:id/reverse` | reason | Yes |

**Example request:** `POST /api/v1/site-returns`

```json
{ "siteId": "...", "warehouseId": "...", "materialId": "...", "quantity": "10", "reason": "NOT_NEEDED" }
```

**Answer:** `{ "data": { "id": "...", "number": "...", "status": "...", "version": 1 }, "meta": { "requestId": "..." } }`

**Files (planned paths)**

| Layer | File | Job |
|---|---|---|
| Pages | `client/src/modules/site/pages/` | The screens above |
| Calls to the server | `client/src/modules/site/api/siteReturnApi.js` | Sends requests and refreshes lists |
| Input rules | `shared/src/site/schemas.js` | Refuses wrong input, in the browser and on the server |
| Route | `server/src/modules/site/routes/siteReturn.routes.js` | Login, permission and validation for each address |
| Controller | `server/src/modules/site/controllers/siteReturn.controller.js` | Reads the request and calls one action |
| Action service | `server/src/modules/site/actions/SiteReturnActions.js` | Class `SiteReturnActions`. Runs each action in one transaction |
| Model | `server/src/modules/site/models/siteReturn.model.js` | Shape of the record in MongoDB |

**Database**

`siteReturns`: material sent back. Must be unique or fast to find: number; warehouse + status; corrected record (active).

| Field | Type |
|---|---|
| `number` | text, unique |
| `siteId` | link to sites |
| `warehouseId` | link to warehouses |
| `materialId` | link to materials |
| `quantity` | quantity |
| `reason` | text |
| `correctsId` | link to (optional) siteReturns |
| `status` | status |

**Security**

| Permission | Who has it |
|---|---|
| `site.return.read` | Storekeeper, Warehouse manager, Site engineer / supervisor, Project manager, Owner / auditor |
| `site.return.dispatch` | Site engineer / supervisor |
| `site.return.reverse` | Project manager. Not the person who did the previous step |

Every request also needs login and, where it applies, an assigned project, site or warehouse.

**Common errors**

| Code | Meaning |
|---|---|
| `INSUFFICIENT_STOCK` | Not enough stock |
| `WRONG_STATUS` | This step is not possible in the current status |

**OOP.** **Dependency injection:** costing can be replaced by a fake in tests.

**Other modules**

- It calls: `CostingService.record`.
- It is called by: M2 uses `SiteReturnRecords.markReceived`.

**Transaction.** Site balance, value and audit together. If one part fails, everything is cancelled.

**Test it alone.** Return 11 when 10 remain: refused.

**Show it in the viva.** Return 10 bags and show that the site balance is 0.

**Code walkthrough.** *Not written yet. It is added after this feature is implemented and tested, using the template in `design/12_CODING_STANDARDS.md`, section 9.*

## 5. Working with other components

Full details of each connection are in `MASTER_SYSTEM_GUIDE.md`, section 9.

### You start it and call others

| ID | Action | You call | If it fails |
|---|---|---|---|
| I1 | Approve a site request | `CostingService.getExpectedPrice` (M4), `BudgetRecords.checkAndHold` (M4), `StockRecords.reserve` (M2) | Request stays SUBMITTED. Nothing is reserved |
| I7 | Confirm a delivery at the site | `TransitRecords.confirmIssue` (M2), `CostingService.record` (M4) | Material stays in transit. The project is not charged |
| I9 | Record use or waste | `CostingService.record` (M4) | Site balance stays as before |
| I10 | Return material to the warehouse | `CostingService.record` (M4) | The failed step changes nothing |
| I15 | Check a material before using it | `MaterialRecords.requireActive` (M2), `MaterialRecords.get` (M2) | The form shows which line is wrong |
| I18 | Close a site request | `RequisitionRecords.endClaims` (M1), `StockRecords.release` (M2) | Request stays open, stock stays reserved, allocation stays active |
| I20 | Reverse a dispatch, delivery, transfer, use, return or decision | `TransitRecords.undoConfirm` (M2), `CostingService.reverse` (M4) | Everything stays as it was before the reversal |
| I21 | Check a warehouse or project before using it | `StockRecords.requireActiveWarehouse` (M2) | The form shows which field is wrong |

### Others start it and call you

| ID | Action | Started by | Your method that runs |
|---|---|---|---|
| I2 | Create a requisition from a shortage | M1 | `RequestRecords.getLine`, `RequestRecords.addRequisitioned` |
| I3 | Issue a purchase order | M1 | `RequestRecords.getCommitted` |
| I4 | Post a goods receipt | M2 | `RequestRecords.removeRequisitioned`, `RequestRecords.addReserved` |
| I5 | Reverse a goods receipt | M2 | `RequestRecords.removeReserved`, `RequestRecords.addRequisitioned` |
| I6 | Dispatch material to a site | M2 | `RequestRecords.addDispatched` |
| I8 | Decide about missing material | M2 | `RequestRecords.addLost`, `RequestRecords.addBroughtBack` |
| I10 | Return material to the warehouse | M3, then M2 | `SiteReturnRecords.markReceived` |
| I13 | Show the budget position | M4 | `RequestRecords.getCommitted` |
| I17 | Reject a requisition, or cancel an approved one | M1 | `RequestRecords.removeRequisitioned` |
| I19 | Close an order short | M1 | `RequestRecords.removeRequisitioned` |
| I20 | Reverse a dispatch, delivery, transfer, use, return or decision | M2 and M3 | `RequestRecords.removeDispatched`, `SiteReturnRecords.undoReceived`, `RequestRecords.removeLost`, `RequestRecords.removeBroughtBack` |
| I21 | Check a warehouse or project before using it | M1, M3 and M4 | `ProjectRecords.requireActiveProject` |
| I23 | Run the reconciliation check | M4 | `RequestRecords.getCheckFigures`, `SiteStockRecords.getCheckFigures` |
| I24 | List what waits for my approval | M1 | `SiteApprovals.getWaitingApprovals` |

When another component calls you, **your** record service checks **your** rules and changes **your** data, using their open transaction. If you refuse, their whole action is cancelled.

## 6. Demonstration, about 5 minutes

*Possible only after implementation. Practise with the demo data.*

1. Say in one sentence what your component does.
2. Approve 200 bags and show 80 reserved and 120 short.
3. Confirm 95 of 100 and show both sides.
4. Show the waste rate and its cost.
5. Show one blocked action and explain which rule stopped it.
6. Open the code of "Confirm delivery" and follow it from button to database.

## 7. Exercises

Try first, then open the answer.

### Calculations

<details><summary>Received 500, used 350, wasted 20, returned 30. Site balance?</summary>

500 - 350 - 20 - 30 = 100

</details>

<details><summary>Plan 400, used 410, wasted 10. Variance %?</summary>

420 - 400 = 20. 20 / 400 x 100 = +5%

</details>

<details><summary>Used 95, wasted 5. Waste rate?</summary>

5 / 100 x 100 = 5%

</details>

<details><summary>Approved 200, available 130. Shortage?</summary>

70

</details>

<details><summary>Plan 500, already requested 350. Largest new request?</summary>

150

</details>

<details><summary>Dispatched 60, accepted 58. Missing?</summary>

2

</details>

### API and database

<details><summary>Which collection does site requests use, and which other collections does it point to?</summary>

`siteRequests`. It points to: `materialPlans`, `sites`, `projects`, `warehouses`, `materials`.

</details>

<details><summary>What does `POST /api/v1/site-receipts` do, and which permission does it need?</summary>

It runs `SiteReceiptActions.confirm`. Permission: `site.receipt.confirm`.

</details>

<details><summary>Which HTTP code do you get for wrong input, missing permission, a record that is not yours, and a broken business rule?</summary>

422, 403, 404 and 409.

</details>

<details><summary>Why does editing send a `version`?</summary>

If somebody else saved first, the version is old and the server answers 409, so their change is not lost.

</details>

### Debugging

For each problem say: what could cause it, and where would you look?

<details><summary>Variance shows "Infinity%".</summary>

A plan of zero is not handled. The answer must be N/A.

Look in: `variance.js` and its unit test. *(planned file names)*

</details>

<details><summary>A site engineer opens another site by changing the address.</summary>

The scope check is missing. The correct answer is 404.

Look in: `siteRequest.controller.js`, `common/auth`. *(planned file names)*

</details>

<details><summary>A delivery is confirmed, but the project cost is unchanged.</summary>

Was the event sent to `CostingService.record` in the same transaction?

Look in: `SiteReceiptActions.js`. *(planned file names)*

</details>

<details><summary>Bags and cubic metres are added in one total.</summary>

Totals must be grouped by unit.

Look in: `SiteReports.js`. *(planned file names)*

</details>

### Find it in the code

*Available after implementation. The owner adds the correct file and line, then the others try it.*

1. Where does `SiteReceiptActions.confirm` open its transaction?
2. Where is "not the same person" checked?
3. Which line sends the success record to the audit log?
4. Where are services given to `SiteRequestActions` through the constructor?
5. Which test proves that a rollback leaves nothing behind?
6. Change one limit in `variance.js`. Which test fails, and why? Then undo it.

## 8. Viva questions

### Your component

<details><summary>Why is a material plan needed?</summary>

Without a planned quantity you cannot say whether use was too high.

</details>

<details><summary>Is use above the plan the same as waste?</summary>

No. It may come from a changed design. Waste is recorded separately with a reason.

</details>

<details><summary>When does the project start paying for material?</summary>

When the site confirms the receipt. Not when it is bought, used or paid.

</details>

<details><summary>Why can a site not use more than it holds?</summary>

Site stock can never be below zero. More use means a missing receipt or wrong entry.

</details>

<details><summary>Why do sites belong to projects?</summary>

One project can have several places. Stock belongs to a site, the budget to the project.

</details>

<details><summary>What if the warehouse is out of stock?</summary>

Available stock is reserved. The rest becomes a shortage, and M1 can create a requisition.

</details>

<details><summary>What does N/A mean on your report?</summary>

The calculation would divide by zero, so no percentage exists.

</details>

<details><summary>Which services do you call in other modules?</summary>

`StockRecords`, `TransitRecords` and `MaterialRecords` of M2, `BudgetRecords` and `CostingService` of M4.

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

Services throw a typed error. One central handler turns it into a clear answer. Unexpected errors show only a general sentence and an error reference (the request ID).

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
| 2026-12-25 | F4: errors, request ID, validation | Sashorinth Nimalanathan (directed) | 4 | Claude Code wrote the code and tests | Not checked yet |
| 2026-12-26 | F13: website shell (1.2) | Owned by M3. Sashorinth Nimalanathan directed; Claude Code wrote the code and tests | 8 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F13 review: logo, error reference only for unexpected errors (D80) | Sashorinth Nimalanathan reviewed, decided and provided the logo; Claude Code wrote the code and tests | 8 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | F14 (`crudRoutes`), F15 (M3 fakes) | Owned by M3. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 9 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | Shared list components (1.4) | Owned by M3. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 10 | Claude Code: code, tests and this text | Not checked yet |
| 2026-12-26 | M3.1 projects, sites and phases; F039 | Owned by M3. Sashorinth Nimalanathan directed and decided; Claude Code wrote the code and tests | 11 | Claude Code: code, tests and this text | Not checked yet |

## 10. Changes to this guide

| Date | Change |
|---|---|
| 2026-12-25 | First version, from the design. Everything is planned |
| 2026-12-25 | Added section 1.1 about step F4 |
| 2026-12-26 | Added section 1.2 about step F13 |
| 2026-12-26 | Section 1.2: logo and error reference (D80) |
| 2026-12-26 | Added section 1.3 about steps F14 and F15 |
| 2026-12-26 | Added section 1.4 about the list components |
| 2026-12-26 | M3.1 walkthrough |
| 2026-12-26 | `ProjectRecords.get` and `lockOpenProject`, used by budgets: the second marks the project as used and refuses a completed one |
| 2026-12-29 | With material issues (on `m2/material-issues`): stock and reserving on the request page, sent quantities, closing a site with goods on the way. Written by Claude Code, directed by Sashorinth Nimalanathan |
| 2026-12-30 | M3.4 site receipts and site stock built (on `m3/site-receipts`) |
