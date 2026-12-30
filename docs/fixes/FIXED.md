# Fixed

Problems that were fixed and tested. Newest first.

### F094: found goods could enter stock without a warehouse confirmation
- Fixed on: 2026-12-30 (M3.4, branch `m3/site-receipts`)
- Module: M2 missing deliveries. Severity High. Found by the review of pull request 21, before the merge
- Cause: reversing a loss always made the record Found, also when it was authorized from Open. A finance manager could then return the goods to stock although no warehouse manager had confirmed them.
- Fix: the record returns to Open or Found as it was (D167), and a return to stock is refused when nobody confirmed the goods (`DiscrepancyActions`).
- Test that proves it: `server/tests/api/siteReceipts.test.js`, "a loss authorized without a confirmation is open again when reversed (D167)" and "never returns goods to stock that no warehouse manager confirmed".
- Run on 2026-12-30: passed.

### F095: the days of a missing delivery kept counting after the decision
- Fixed on: 2026-12-30 (M3.4, branch `m3/site-receipts`)
- Module: M2 missing deliveries. Severity Low. Found by the review of pull request 21
- Cause: the number was counted from the report to today for every record.
- Fix: it is given only while the record is Open or Found.
- Test that proves it: `server/tests/api/siteReceipts.test.js`, "counts the days only while no decision was made" and "counts no days for a cancelled record".
- Run on 2026-12-30: passed.

### F058: a site could be closed while it held material
- Fixed on: 2026-12-30 (M3.4, branch `m3/site-receipts`)
- Module: M3 projects and site stock. Severity High
- Cause: there was no site stock, so closing did not look for it.
- Fix: `ProjectActions` refuses to close a site whose balance is above zero.
- Test that proves it: `server/tests/api/siteReceipts.test.js`, "is refused while it holds material (F058)".
- Run on 2026-12-30: passed.

### F061: a site could be closed while a missing quantity had no decision
- Fixed on: 2026-12-30 (M3.4, branch `m3/site-receipts`)
- Module: M2 missing deliveries, M3 projects. Severity High
- Cause: missing deliveries did not exist.
- Fix: a missing quantity stays "on the way" on its request line until the finance manager decides, and closing refuses anything on the way.
- Test that proves it: `server/tests/api/siteReceipts.test.js`, "is refused while missing goods have no decision (F061), and keeps nothing open after".
- Run on 2026-12-30: passed.

### F071: goods sent to a site were never received
- Fixed on: 2026-12-30 (M3.4, branch `m3/site-receipts`)
- Module: M3 site receipts. Severity Medium
- Cause: site receipts were not built.
- Fix: site receipts: the issue becomes Confirmed, accepted goods enter site stock and project cost once, and the request counts them. Its dispatch can then not be reversed.
- Test that proves it: `server/tests/api/siteReceipts.test.js`, "counts what arrived: request, site stock and project cost, once" and "end as cost, and nothing is left committed".
- Run on 2026-12-30: passed.
- Limit: what is still committed is priced by quantity. Which single bag came from stock and which from the order is not tracked, so after a part delivery the split between order price and expected price follows the rule of D154, not the physical bags.

### F089: missing quantities of a closed request were not given up
- Fixed on: 2026-12-30 (M3.4, branch `m3/site-receipts`)
- Module: M2 missing deliveries. Severity Medium
- Cause: transit discrepancies were not built.
- Fix: `addLost` and `addBroughtBack` of a closed request add to `closedQuantity` and give the quantity back to the material plan; a dispatch with an undecided missing quantity is refused with `DISCREPANCY_OPEN`; a replacement is a new issue with `replacesDiscrepancyId`.
- Test that proves it: `server/tests/api/siteReceipts.test.js`, "of a closed request, lost: given up and back to the plan (F089)" and "brought back".
- Run on 2026-12-30: passed.

### F092: a receipt test did not put a shared user back when it failed
- Fixed on: 2026-12-30 (M3.4, branch `m3/site-receipts`)
- Module: M2 tests. Severity Low
- Cause: `server/tests/api/receipts.test.js` changed the warehouse of `wm` and put it back only when the test passed. The entry also named `requisitions.test.js`; that was wrong: it restores every user in `afterEach`.
- Fix: the change is put back in `finally` (commit `6a2d3ba`).
- Test that proves it: `server/tests/api/receipts.test.js` and `requisitions.test.js`, 92 passed.
- Run on 2026-12-30: passed.

### F081: free stock that arrived after an approval could not be reserved
- Fixed on: 2026-12-29 (M2.4, branch `m2/material-issues`)
- Module: M1 requisitions, M2 issues. Severity High
- Cause: stock was reserved only at approval and at goods receipt, so a shortage could be met from stock by nobody, or bought although stock was there.
- Fix: the warehouse manager reserves free stock for the unclaimed shortage (D159): `ReservationActions.reserve`.
- Test that proves it: `server/tests/api/issues.test.js`, "reserving free stock for the shortage of a request".
- Run on 2026-12-30: passed, in a full run of the server group. On 2026-12-29 the file still failed because of a test fault (a test did not give a user's warehouse back); corrected before the pull request.

### F060: a site could be closed while a delivery was on the way
- Fixed on: 2026-12-29 (M2.4, branch `m2/material-issues`)
- Module: M3 projects, with M2 material issues. Severity High
- Cause: material issues did not exist, so closing a site did not look for goods on the way.
- Fix: `ProjectActions` refuses to close a site while a request has goods sent and not yet confirmed or lost.
- Test that proves it: `server/tests/api/issues.test.js`, "keeps a site open while a delivery is on the way".
- Run on 2026-12-30: passed, in a full run of the server group. On 2026-12-29 the file still failed because of a test fault (a test did not give a user's warehouse back); corrected before the pull request.

### F082: the website address check did not see pages written with `guarded(...)`
- Fixed on: 2026-12-27 (found while building M1.2)
- Module: M1 shared check. Severity Low
- Cause: the test read only `path: '...'` from the route files, so the material plan and site request pages of pull request 14 were missing from `scripts/website-addresses.js` and nothing failed.
- Fix: the test reads both forms; the six addresses are added.
- Test that proves it: `scripts/docs-check.test.js`, "knows every page of the website".

### F076: closing a site request ended no claims, because requisitions did not exist
- Fixed on: 2026-12-27 (M1.2, branch `m1/requisitions`)
- Module: M1 requisitions, M3 site requests
- Cause: requisitions were not built.
- Fix: `SiteRequestActions.close` calls `RequisitionRecords.endClaims` in its transaction (D58) and lowers "being bought" by exactly what was ended.
- Test that proves it: `server/tests/api/requisitions.test.js`, "closing the site request"; `server/tests/contracts/RequisitionRecords.contract.test.js`. With the call switched off, the test failed.

### F078: cost and budget figures followed the user, not the role on that project
- Fixed on: 2026-12-27 (pull request 14, found in its review)
- Module: M3, M4 access. Severity High
- Cause: `SiteRequestActions.get` and `BudgetActions.#position` asked only whether any role of the user holds `finance.cost.read` or `finance.budget.read`.
- Fix: D121. `ScopeService.allows` checks each permission with only the roles that give it and their places; the audit log uses the same method.
- Test that proves it: `server/tests/api/siteRequests.test.js`, "figures follow the role that gives them, not the user". 7 tests failed before the fix; with the scope part switched off again, 8 failed (one of them the audit log test).

### F079: a test that could not fail
- Fixed on: 2026-12-27
- Module: M3 tests
- Cause: it looked up `idempotencyKeys` by `path`; the field is `action`, so it checked an empty object.
- Fix: it searches by `action` and first checks that the saved answer was found.
- Test that proves it: `server/tests/api/siteRequests.test.js`, "gives prices and values to nobody without the permission, at any address".

### F046: a repeated request got the saved answer without a new access check
- Fixed on: 2026-12-27
- Module: Repeats
- Cause: the saved answer was returned before anybody checked whether the user may still do the action.
- Fix: permission and scope are checked again before a saved answer is given (D115).
- Test that proves it: `server/tests/api/siteRequests.test.js`, "a repeated approve after something changed" and "a repeated close after something changed"; also the opening stock tests. With the access check switched off, they failed.

### F059: a site could be closed while a request of it was unfinished
- Fixed on: 2026-12-27
- Module: M3 site requests
- Cause: closing a site did not look at site requests (D97).
- Fix: closing is refused while a request is not delivered, closed or cancelled; new work locks the project, so both cannot happen at once.
- Test that proves it: `server/tests/api/siteRequests.test.js`, "closing the site (F059)". With either rule switched off, a test failed.

### F075: `docs:check` failed with 39 stale line numbers
- Fixed on: 2026-12-27
- Module: Documents
- Cause: the guides were written before the code stopped moving, with placeholders.
- Fix: line numbers, two addresses of actions not built and one method name not built corrected.
- Test that proves it: `npm run docs:check` passes.

### F038: a user could be given a place that does not exist
- Fixed on: 2026-12-26
- Module: Users
- Cause: only the form of an ID was checked, because the records did not exist.
- Fix: a new warehouse, project or site must exist and be open (D88, D94). Warehouses in pull request 10, projects and sites in pull request 11.
- Test that proves it: `server/tests/api/masterData.test.js`, "warehouses of a user"; `server/tests/api/projects.test.js`, "places of a user".

### F039: a project manager saw no record that belongs to a site
- Fixed on: 2026-12-26
- Module: Scope
- Cause: nothing told `ScopeService` which sites a project has.
- Fix: M3's `ProjectRecords.sitesOfProjects`, given to `ScopeService` in `container.js` (pull request 11).
- Test that proves it: `server/tests/api/projects.test.js`; with the method switched off, the tests in which a project manager works on a site failed.

### F005: small text in the brief's colours was hard to read
- Fixed on: 2026-12-26 (checked and recorded; built earlier)
- Module: Website
- Cause: several badge and link colours are below 4.5:1 contrast.
- Fix: small text uses the darker shades of `design/06` section 3 (pull request 8).
- Test that proves it: `client/src/tests/colours.test.js` computes the contrast of every text colour on its background, and refuses the lighter teal for text.

### F007: no process for forgotten passwords or first login
- Fixed on: 2026-12-26 (checked and recorded; built earlier)
- Module: Login
- Cause: the documents did not say how a user gets or recovers a password.
- Fix: the administrator gives a temporary password that must be changed (pull requests 6, 8 and 10).
- Test that proves it: `server/tests/auth/login.test.js`, "temporary password"; `e2e/pages.spec.js`, "users: add with a temporary password, then log in with it".

### F008: a refused or failed action would leave no record
- Fixed on: 2026-12-26 (checked and recorded; built earlier)
- Module: Audit
- Cause: the audit entry was to be written only inside the transaction.
- Fix: successes are written inside, refusals and failures separately (pull request 6).
- Test that proves it: `server/tests/auth/audit.test.js`, "T-A05: a failed action leaves no change and no success, and one refused entry stays".

### F009: error codes were inconsistent
- Fixed on: 2026-12-26 (checked and recorded; built earlier)
- Module: Shared
- Cause: the prototype answered 422 for one conflict and 409 for another.
- Fix: one list in `design/05`, section 2, and in `shared/src/errorCodes.js` (pull request 4).
- Test that proves it: `server/tests/api/errors.test.js`, "has the codes and statuses of the one list in design/05" and "refuses a code that does not belong to the status".

### F057: two materials or two warehouses could have the same name
- Fixed on: 2026-12-26
- Module: M2
- Cause: the design made only the code unique, so one material could be entered twice under two codes.
- Fix: a unique index on the name that ignores capital letters; names are saved without spaces at the ends; the server does not start while existing data has equal names (D89).
- Files changed: `server/src/modules/inventory/models/`, `server/src/modules/inventory/actions/MasterDataActions.js`, `server/src/container.js`, `server/src/common/errors/StartError.js`
- Test that proves it: `server/tests/api/uniqueNames.test.js` and `server/tests/start/duplicateNames.test.js`. With the index switched off, the tests with two saves at the same moment failed.
- Limit: a name written straight into the database with spaces at its ends is not refused by the index. The start check finds it.

### F053: an edit through `crudRoutes` could change fields the user never sent
- Fixed on: 2026-12-26
- Module: Shared, `crudRoutes`
- Cause: with Zod 4 a field with `.default()` gets its default also after `.partial()`, so an edit of the name could reset other fields. No record used `crudRoutes` yet, so no data was affected.
- Fix: an edit keeps only the fields that were really sent, and its schema is always strict.
- Files changed: `server/src/common/http/onlySent.js`, `server/src/common/http/crudRoutes.js`
- Test that proves it: `server/tests/api/crudRoutes.test.js`, "an edit changes only the fields that were sent". The test for omitted fields failed on the old code.

### F037: a module model could name another module's collection
- Fixed on: 2026-12-26
- Module: Shared, borders
- Cause: the border rule did not look at the schema option `collection`, or at the name Mongoose makes up when there is none.
- Fix: every model in a module names its collection, and it must be in that module's list, taken from `design/04`.
- Files changed: `scripts/lint-rules/data-borders.js`, `scripts/lint-rules/collections.js`
- Test that proves it: `scripts/lint-rules/tests/data-borders.test.js`, "a model's collection (F037)", which also compares the list with the design. A name built while the program runs is refused too.

### F050: `create-admin` wrote `>` over a question
- Fixed on: 2026-12-26
- Module: Login, scripts
- Cause: `readline` draws the line again after Backspace or an arrow key, using its own prompt `> `. The question had been written beside it, so it was wiped out.
- Fix: each question is set as the prompt of `readline`.
- Files changed: `scripts/create-admin.js`
- Test that proves it: `server/tests/auth/createAdmin.test.js`, "keeps all four questions visible when answers are corrected". It failed on the old code. It imitates a terminal; a real Windows terminal was not tried by a test.

### F045: a Zod schema could not live in `shared/`
- Fixed on: 2026-12-26
- Module: Shared
- Cause: the browser-safety test let `shared/` import only its own files.
- Fix: the test also allows `zod`, and nothing else (D79). The login and password rules moved to `shared/src/authSchemas.js`.
- Files changed: `shared/tests/money.test.js`, `shared/src/authSchemas.js`, `shared/package.json`, the login routes
- Test that proves it: `shared/tests/money.test.js`, "imports only its own files and zod". With an extra `import 'mongoose'` it failed.

### F044: the strict session cookie was not tried on `http://localhost`
- Fixed on: 2026-12-26
- Module: Website
- Cause: there was no screen to try it with.
- Fix: nothing had to change. The cookie keeps Secure, HttpOnly, SameSite=Strict and the `__Host-` name.
- Files changed: none
- Test that proves it: `e2e/website.spec.js` logs in and reads the cookie's settings, in Chrome 159 and Edge 159 on Windows. Other browsers, such as Firefox and Safari, were not tried.

### F036: no secret scan before a push
- Fixed on: 2026-12-25
- Module: Shared, Git
- Cause: step F1 added the secret scan only to the checks on GitHub, which run after the upload.
- Fix: a Git pre-push hook that runs gitleaks over the whole history and stops the push if gitleaks finds something or is missing.
- Files changed: `.githooks/pre-push`, `README.md`, the guides
- Test that proves it: by hand, in a temporary repository with a made-up key, on one Windows laptop. Stopped: key committed, file deleted in a newer commit, gitleaks missing. Passed: clean repository, key removed from the history. There is no automatic test.
- **Remaining limit:** gitleaks does not find every ordinary password (a made-up weak password was uploaded in the same test). Each laptop must switch the hook on. `git push --no-verify` skips it. The version installed with winget can later differ from the one in `checks.yml`.

### F054: a warehouse holding stock could be deactivated
- Fixed on: 2026-12-26 (pull request 12)
- Module: M2
- Cause: stock did not exist, so there was nothing to check.
- Fix: deactivation refuses a warehouse with stock or a reservation. Each posting also writes to its warehouse, so a posting and a deactivation at the same moment conflict.
- Files changed: `server/src/common/actions/MasterDataActions.js`, `WarehouseActions.js`, `StockRecords.js`, `StockActions.js`
- Test that proves it: `server/tests/api/stock.test.js`, "frees the warehouse: it can be deactivated once it holds nothing" and "is never both posted to and deactivated at the same moment". Each rule was switched off and its test failed.

### F055: nothing locked the unit of a used material
- Fixed on: 2026-12-26 (pull request 12)
- Module: M2
- Cause: no record used a material.
- Fix: `MaterialRecords.markUsed`, called inside the transaction of an opening stock and of a level setting. The quantity is read with the material as it is inside that transaction. A first version read it before; the same-moment test caught that.
- Files changed: `MaterialRecords.js`, `material.model.js`, `StockActions.js`
- Test that proves it: `server/tests/api/stock.test.js`, "refuses a change of unit after opening stock" and "also when the edit and the posting happen at the same moment".

### F065: two design documents disagreed about a costing reversal
- Fixed on: 2026-12-26
- Module: Design
- Cause: `design/08` rule 5 said the original entry's ID; `design/05` said the source document.
- Fix: the user accepted the source document (D107). `design/08` corrected. The code did not change.
- Files changed: `docs/design/08_MATERIAL_COSTING.md`, `docs/DECISIONS.md`
- Test that proves it: none needed for the documents. The behaviour is tested by `server/tests/api/stock.test.js`, "takes quantity and value back, keeps both records, and allows a new opening".

## F086: A selected quotation of a cancelled requisition must never become an order

- Fixed on: 2026-12-29 (on `m1/purchase-orders`)
- Module: M1 orders
- Cause: a condition set for purchase orders (D139); nothing created orders before.
- Fix: creating, submitting, approving and issuing an order lock the requisition and require it APPROVED or PARTLY_ORDERED. A requisition with an order cannot be cancelled (D151).
- Files changed: `server/src/modules/procurement/actions/OrderActions.js`, `server/src/modules/procurement/actions/RequisitionActions.js`
- Test that proves it: `server/tests/api/orders.test.js`, "never orders a selected quotation of a cancelled requisition (D139, F086)" and "an order against cancelling its requisition: never both"

## F080: The budget shortfall could be read by somebody who may not see costs

- Fixed on: 2026-12-29 (on `m1/purchase-orders`)
- Module: M1 orders, M4 budget
- Cause: the `BUDGET_EXCEEDED` message held the shortfall in LKR for every caller.
- Fix: the message of `BudgetRecords` holds no amount. The caller adds it only for a reader with `finance.cost.read` for the project.
- Files changed: `server/src/modules/finance/records/BudgetRecords.js`, `server/src/modules/procurement/actions/OrderActions.js`, `server/src/modules/site/actions/SiteRequestActions.js`
- Test that proves it: `server/tests/api/orders.test.js`, "tells the shortfall only to who may see the costs of the project (F080)"

## F088: The same goods could be ordered twice

- Found: review of pull request 18 (user), before merge. Never on `main`.
- Fixed on: 2026-12-29 (on `m1/purchase-orders`)
- Module: M1 orders
- Cause: closing one line short released its claim, but the order stayed ISSUED and could still be cancelled. Cancelling freed the whole quotation, the closed line included, although that quantity had meanwhile been bought again. Result: 240 bags on order for a need of 120, and the budget did not count the extra bags.
- Fix: D152. Cancel is refused once any line was closed short, and the page does not offer it. Creating, submitting, approving and issuing also need every line of a site order to still hold its full claim.
- Files changed: `server/src/modules/procurement/actions/OrderActions.js`, `client/src/modules/procurement/pages/OrderPages.jsx`
- Test that proves it: `server/tests/api/orders.test.js`, "cannot lead to the same goods being ordered twice" (failed before the fix with 240000 instead of 120000), "is refused for a refill order too", "closing one line at the same moment as cancelling", "cannot be ordered: create, submit, approve and issue"

## F070: The budget counted bought goods at the wrong price

- Found: 2026-12-26, before orders were built.
- Fixed on: 2026-12-29 (order part with M1.5; receipt part on `m2/goods-receipts`)
- Module: M1 orders, M4 budget, M2 receipts
- Cause: issued orders and goods receipts did not feed the budget. After a receipt, the accepted quantity went back to the old expected price, and no receipt was costed at the order price.
- Fix: each receipt is costed at the order price, so it is also the next expected price. The order line keeps how much arrived for its site request (`receivedForRequestQuantity`), and `OrderRecords.getOrderedPrices` counts it at the order price until it reaches the site. Delivered goods are one commitment, never also a cost.
- Test that proves it: `server/tests/api/receipts.test.js`, "order 120, deliver 75, accept 70, reject 5", "receives the rest", "closes the rest short", "uses the price of what was bought", "gives back exactly what it posted"

## Entry format

```
### F000: short title
- Fixed on:
- Module:
- Cause:
- Fix:
- Files changed:
- Test that proves it:
```

## F068: The administrator could see budget amounts in the audit log

- Module: Audit, finance
- Cause: `GET /audit-logs` gave every entry whole to anybody with `shared.audit.read`, and budget entries hold amounts.
- Fix: D113. `AuditRedactor` removes them from the answer unless the reader may read that budget. Saved entries are unchanged.
- Files changed: `server/src/common/audit/AuditRedactor.js`, `server/src/modules/finance/reports/budgetAuditRule.js`, `server/src/common/auth/user.routes.js`
- Test that proves it: `server/tests/api/budgets.test.js`, "budget amounts in the audit log and the history"


## F084: A refill draft could not be saved after its warehouse or material became inactive

- Fixed on: 2026-12-28
- Module: M1 requisitions
- Cause: the edit form offered only active warehouses and materials, so the draft's own were lost; the server also checked an unchanged warehouse as if it were newly chosen.
- Fix: the form keeps the draft's own choices in the list; the server checks a warehouse only when it changes. A newly chosen one must be active (D61). Submit stays blocked.
- Files changed: `client/src/modules/procurement/components/RequisitionForm.jsx`, `server/src/modules/procurement/actions/RequisitionActions.js`
- Test that proves it: `server/tests/api/requisitions.test.js`, "keeps an unchanged inactive warehouse and material of a draft; a new one must be active (D61)"; `client/src/tests/requisitions.test.jsx`, "saves a refill draft whose warehouse and material became inactive". Both failed before the fix.

## F085: The main GitHub job was close to its time limit

- Fixed on: 2026-12-28
- Module: Shared, checks
- Cause: the job took about 7.5 of its 10 minutes.
- Fix: the limit is 15 minutes. No check was removed or weakened.
- Files changed: `.github/workflows/checks.yml`
- Test that proves it: none; the GitHub checks of the pull request show the run time.
