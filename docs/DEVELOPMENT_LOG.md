# Development log

What was developed, newest first. Useful as evidence for the report and viva.

## 2026-12-30: M2.4 material issues, tests completed

- **Phase:** 4
- **Member:** Sashorinth Nimalanathan, task M2.4 (owned by M2). Sashorinth set the task; Claude Code found the fault, wrote the tests and documents and ran the checks.
- **Why the issue tests failed:** a new test set the warehouses of one shared user to none and did not put them back. The application was right to refuse the later dispatches. Fixed with `try`/`finally`. Also, the shared test setup now clears material issues and opens the sites again before every test. No application code changed.
- **The 7 rules no test caught** (the commit message of `62976c6` says 8, a miscount). Each was switched off again, one at a time, with both issue test files:
  1. Only lines of this request: caught by "takes only lines of its own request".
  2. Dispatch only for an open request: caught by "is not dispatched once the request is closed, and is never deleted after dispatch".
  3. Dispatch locks the project: caught, both when removed and when replaced by a read-only check, by the "at the same moment" test for on hold.
  4. Scope of the details: `crudRoutes` checks the same places again. Off alone, either check changes no test; off together, "is prepared by the storekeeper, dispatched and reversed by different managers" fails. Both kept.
  5. Only a draft is deleted: caught by the test of point 2.
  6. Reserve at most the unclaimed shortage: caught by the new test "names the shortage as the limit, also when no free stock is left". The request records refuse too, but with no free stock the answer would change to `INSUFFICIENT_STOCK`.
  7. A saved answer checks access again: caught by the new test "checks access once more when the warehouse is lost while a repeat is on its way (D115)".
- **Tested on one Windows laptop:** 1512 tests pass, 2 signal tests skipped; 30 browser tests pass in Chrome and Edge.

## 2026-12-29: M2.4 material issues

- **Phase:** 4
- **Member:** Sashorinth Nimalanathan, task M2.4 (owned by M2). Sashorinth set the task and decided D158 to D160; Claude Code wrote the code, tests and documents. Claude Code merged pull request 19 with Sashorinth's approval.
- **Done, on `m2/material-issues`, not merged:** list, new, edit, details, delete of a draft, dispatch and reverse with several lines; value into transit and back; reserving free stock (F081); closing a site refuses a delivery on the way (F060); reversing a goods receipt after its goods were sent (D158).
- **Files of other owners changed** (the user approves them, D69): M3 `RequestRecords.js`, `ProjectRecords.js`, `ProjectActions.js`, request page, new `StockForRequest.jsx`; M4 `CostingService.js`, cost entry and cost balance models; M1 none; shared `HistoryList.jsx`, `app.js`, `container.js`, test setup.
- **Tests changed because the behaviour changed:** three menu tests gained "Material issues"; one browser check now names the request's "Lines" table, because the page has a second table.
- **Not done:** export, site receipts, missing deliveries, replacements, transfers.

## 2026-12-29: M2.3 goods receipts

- **Phase:** 3
- **Member:** Sashorinth Nimalanathan, task M2.3 (owned by M2). Sashorinth set the task and decided D155 to D157; Claude Code wrote the code, tests and documents. Claude Code merged pull request 18 with Sashorinth's approval.
- **Done, on `m2/goods-receipts`, not merged:** list, new, edit, details, delete of a draft, post and reverse with several lines; stock, cost, order quantity, allocation and reservation in one transaction; F070 fixed.
- **Files of other owners changed** (the user approves them, D69): M1 `OrderRecords.js`, order model, order page and `orderApi.js`, new `OrderReceipts.jsx`; M4 `CostingService.js`, cost entry model; M3 shared `HistoryList.jsx`; shared `app.js`, `container.js`.
- **Tests changed because the behaviour changed:** one order budget test expected accepted goods at the old price (that was F070); two menu tests gained "Goods receipts".
- **Not done:** export, goods receipt facts for supplier evaluation, reconciliation figures, material issues.

## 2026-12-29: M1.5 purchase orders

- **Phase:** 3
- **Member:** Sashorinth Nimalanathan, task M1.5 (owned by M1). Sashorinth set the task and decided D141 to D151; Claude Code wrote the code, tests and documents. Claude Code merged pull request 17 (`c6dea89`) with their approval.
- **Done, on `m1/purchase-orders`, not merged:** orders from a selected quotation with every step up to cancel and close short; budget check at issue; the real `OrderRecords`; list, new and details pages. F086 and F080 fixed; F070 fixed for orders only.
- **Files of other owners changed** (the user approves them, D69): M4 `BudgetRecords.js`; M3 `RequestRecords.js`, `SiteRequestActions.js`; shared `AuditRedactor.js`, `app.js`, `container.js`, website `ReasonDialog.jsx`, `useSteps.jsx`, `HistoryList.jsx`, test setup.
- **Fixed on the way:** a partly ordered requisition could not get a new request for quotation or a selection for its other lines.
- **Tested on one Windows laptop:** 1355 tests pass, 2 signal tests skipped; 30 browser tests pass in Chrome and Edge. 32 rules were switched off one at a time and tests failed. A budget lock on cancel and close short was removed: no test could show a difference, because cancel reads nothing that a budget check writes.
- **Not done:** PDF, export, goods receipts, invoices, budget overrides.
- **After the user's review of pull request 18:** fixed F088 (goods could be ordered twice; reproduced by a failing test first) and added releasing of requisition lines (D153). The user accepted the earlier choices (D154). Files of other owners changed: M3 shared `HistoryList.jsx`. 22 new rules, and the three locks that the release tests rely on, were switched off one at a time; each was caught in the end.

## 2026-12-25: F11 document numbers, F12 repeat protection

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, tasks F11 (owned by M2) and F12 (owned by M4). Claude Code wrote the code and tests and ran them; it merged pull request 6 with their permission.
- **Done:** Pull request 6 merged, so F8 to F10 are Implemented. `NumberService`, `IdempotencyService`, route option `key: true`. Decisions D77 (prefixes) and D78 (missing key). Server tests now share one database server: about 95 seconds before, about 50 after, same tests. No package added. Files of other owners changed (the user approves them, D69): `app.js`, `access.js`, `http/answer.js`, `container.js`, `TransactionRunner.js`, `vitest.config.js`, test setup.
- **Tested on one Windows laptop:** lint passes; 430 tests pass, 2 signal tests skipped, three runs. Important protections were switched off one at a time and tests failed.
- **Not done:** F13. No business module or screen. F037 to F047.

## 2026-12-25: F10 audit log, F8 login, F9 permission and scope

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, tasks F8, F9 and F10 (owned by M1). Claude Code wrote the code and tests and ran them; it merged pull request 5 with their permission.
- **Done:** Pull request 5 merged, so F5 to F7 are Implemented. `AuditService`; users, sessions, login, temporary passwords, D60 rules, `scripts/create-admin.js`; named permissions and `ScopeService`. Decisions D74 to D76. `argon2` 0.45.3 and `helmet` 9.0.0 added with the user's approval. New setting `APP_ORIGIN`. Files of other owners changed (the user approves them, D69): `app.js`, `container.js`, `startServer.js`, `config/env.js`, `http/answer.js`, `vitest.config.js`, `.env.example`, test setup.
- **Tested on one Windows laptop:** lint passes; 384 tests pass, 2 signal tests skipped. Important checks were switched off one at a time. Two tests did not notice at first (8 hour limit; administrator lock) and were corrected. The test time limit was raised to 60 seconds, because older tests went over 5 seconds beside the database tests.
- **Corrected after the user's review of pull request 6:** `create-admin` accepted an email (`admin@constructflow`) that the login refused. One shared rule now, with tests that every created user can log in. F044 and the M1 guide named the login screen F11; it is F13.
- **Not done:** Screens (F13). No business module. `create-admin` and `npm start` were not run on the development database. F037 to F044.

## 2026-12-25: F5 transactions, F6 quantities, F7 money

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, tasks F5 and F7 (owned by M4) and F6 (owned by M2). Claude Code wrote the code and tests, ran them and merged pull request 4 with their permission.
- **Done:** Pull request 4 merged, so F3 and F4 are Implemented. `TransactionRunner`, `Quantity`, `Money`, `InputError` (answered as 422). Decisions D71 (units), D72 (limits), D73 (`TRY_AGAIN`). Step F16 extended. No package added.
- **Tested on one Windows laptop:** lint passes; 277 tests pass, 2 signal tests skipped. Important protections were switched off one at a time. One check missed a bare `import` in shared code; it was fixed. The two shared helpers were also loaded by hand in Microsoft Edge.
- **Not done:** F8. F037. Costing tests that need the costing module.

## 2026-12-25: F3 server start and F4 errors

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, tasks F3 (owned by M4) and F4 (owned by M3). Claude Code wrote the code and tests, ran them and merged pull request 3 with their permission.
- **Done:** Pull request 3 merged, so F2 is Implemented. Error classes, one error handler, request ID, Zod validation, decision D70 (400 and 413). Settings check, server start with a transaction check, clean stop. `express` 5.3.0, `mongoose` 9.13.6 and `zod` 4.6.7 added. `checks.yml` downloads the database image before the tests.
- **Tested on one Windows laptop:** lint passes; 190 tests pass, 2 signal tests skipped. Important protections were switched off one at a time and tests failed each time.
- **Not done:** `npm start` with a real `.env` file was not run. F5. F037.

## 2026-12-25: F2, development database as a replica set

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, task F2 (owned by M2). Claude Code wrote the files, ran the commands and did the tests under their direction.
- **Done:** `docker-compose.yml` (MongoDB 8.0.40, project name `constructflow`, port on 127.0.0.1 only, health check that sets up the replica set) and `.env.example`. Pull request 2 was merged, so F036 is Implemented.
- **Tested by hand on one laptop:** healthy on first and repeated starts; commit saved, cancel saved nothing; data kept after restart and after recreating the container; a database without a replica set refused a transaction; the port refused connections through both network addresses. The test containers and volumes were removed.
- **Used for the test only:** the `mongodb` library, downloaded into a temporary folder and removed. No package was added to the project.
- **Not done:** Trial on other laptops. Automatic database test. F3. F037.

## 2026-12-25: F1 merged, secret scan before a push (F036)

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan. Claude Code wrote the files and ran the commands under their direction, and merged pull request 1 with their permission.
- **Done:** Pull request 1 squash merged, `main` protected. gitleaks 8.30.1 installed with winget. `.githooks/pre-push` added and switched on for this repository. F036 moved to `FIXED.md`.
- **Checked:** Both checks passed on `main`, 141 tests. The hook was tested by hand in a temporary repository; an ordinary weak password was not detected.
- **Not done:** F2. F037.

## 2026-12-25: F1 last border, checks and documents

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, task F1 (owned by M1). Claude Code wrote the files and ran the commands under their direction.
- **Done:** `shared/` may not import `server/` or `client/`. `npm audit` fails only for high or critical problems. F037 recorded. Guides, `PROJECT_STATUS.md`, `README.md` and old status lines updated.
- **Checked:** 141 tests pass and lint passes on this computer (Windows).
- **First run on GitHub (Linux):** pull request 1, both jobs passed. gitleaks: 16 commits scanned, no leaks. https://github.com/Sashorinth26/ConstructFlow/pull/1
- **Not done:** Merge. Protection of `main`. F036 and F037.

## 2026-12-25: F1 steps 7 and 8, GitHub and Claude Code files

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, task F1 (owned by M1). Claude Code wrote the files and ran the commands under their direction.
- **Done:** Four more border rules with tests (`index.js`, collection name in `model()`, `server/` and `client/`, `seeds/`). D69 recorded. `.github/` with code owners, pull request template and `checks.yml`. `.claude/settings.json` and four rule files.
- **Checked:** 130 tests pass, lint passes, `npm audit` 0 vulnerabilities. Reading a dummy `.env` in a subfolder was refused and `.env.example` was readable.
- **Not checked:** `checks.yml` has not run, because it runs only on GitHub. The block on editing `docs/reference/` was not tried. It is not known if the four rule files load.
- **Not done:** Guides, `PROJECT_STATUS.md`, push, protection of `main`.

## 2026-12-25: F1 steps 5 and 6, module borders

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, task F1 (owned by M1). Claude Code wrote the rules and tests and ran the commands under their direction.
- **Done:** `shared/` accepts only names that exist in Node and the browser. Import border (T-A03, D67) and database border (T-S05, D66) in `scripts/lint-rules/`. Inline lint comments are switched off.
- **Checked:** 105 tests pass, lint passes. Each border was broken in a temporary file and lint failed. With a rule switched off, 37 (import) and 38 (database) tests failed.
- **Known limits, found by probing:** not detected: names or paths built while the program runs, `index.js` passing on its own models, a model defined on another module's collection, `populate` done by a helper outside the modules, `require` under another name. Review must cover these.
- **Not done:** `.github/`, `.claude/`, guides. Not run on Linux yet. `m1/foundation` is not pushed.

## 2026-12-25: F1 step 4, lint and test settings

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, task F1 (owned by M1). Claude Code wrote the files and ran the commands under their direction.
- **Done:** D66 also forbids `$unionWith`, `$graphLookup`, `$merge` and `$out`. D67 lists what the containers may import. `eslint.config.js`, `vitest.config.js` and the scripts `lint` and `test`.
- **Checked:** `npm run lint` reported 4 errors in temporary files and passed after they were deleted. `npm test` exits with code 1, "No test files found": no tests exist yet.
- **Not done:** Border rules, `.github/`, `.claude/`, guides. `m1/foundation` is not pushed.

## 2026-12-25: F1 steps 1 to 3, Git, public repository and workspaces

- **Phase:** 1
- **Member:** Sashorinth Nimalanathan, task F1 (owned by M1). Claude Code wrote the files and ran the commands under their direction.
- **Done:** `.gitignore` and `.gitattributes`. First commit of the documents, pushed to the public repository `github.com/Sashorinth26/ConstructFlow`. Branch `m1/foundation`. D66 to D68 recorded. Four `package.json` files connected as workspaces. Installed `eslint`, `@eslint/js`, `globals` and `vitest`.
- **Checked:** Staged file names and a pattern search for secrets before the first commit. GitHub and local `main` had the same commit. `npm audit`: 0 vulnerabilities. No tests exist yet.
- **Problems:** The GitHub tool was first logged in to another account, so nothing was pushed until that was corrected. F036 recorded: the secret scan does not run before a push.
- **Not done:** Lint and test settings, border rules, `.github/`, `.claude/`, guides. `m1/foundation` is not pushed. `main` is not protected.

## 2026-12-25: Planning package version 4 accepted

- **Phase:** 0
- **Done:** The user accepted package version 4 and D01 to D65. The first development prompt now also names the security plan, the documentation rules and honest contribution records. These small changes came after the ZIP. The project folder is current.
- **Checked:** The ZIP was identical to the project folder before these changes. 26 CRUD groups in the requirements and guides, 65 accepted decisions.
- **Not done:** No application code and no application tests. Coding is not allowed yet.

## 2026-12-25: D60 to D65 approved, planning package version 4

- **Phase:** 0
- **Done:** The user approved D60 to D65 with clarifications. Applied to statuses, permissions, schema, API contract, costing, tests, plan, guides, security plan and `CLAUDE.md`. Four details added (F035). Tests T-G16 to T-G25 planned. First development prompt written. Package version 4 made.
- **Checked:** Documents compared by script. All diagrams draw. No rule was tested in code.
- **Not done:** No application code and no application tests. Coding is not allowed yet.

## 2026-12-25: R1 to R8 and D59 approved, last concerns raised

- **Phase:** 0
- **Done:** The user approved R1 to R8 and D59. D59 applied. Design files marked as approved. M1 to M4 stay as ownership codes until names are assigned. Searched for remaining gaps and raised six, D60 to D65, with recommendations.
- **Not done:** D60 to D65 are open and not applied. Package version 4 and the first development prompt follow after the decisions. No application code and no application tests.

## 2026-12-25: Completeness check of R1 to R8, D59 proposed

- **Phase:** 0
- **Done:** Checked groups, pages, permissions, addresses, connections and tests. Corrected F033. Proposed D59 for errors found after a site is closed. D59 is not applied to the design.
- **Not done:** R1 to R8 and D59 wait for approval. No application code and no application tests.

## 2026-12-25: D58 approved and applied

- **Phase:** 0
- **Done:** The user approved R0 and D58. Applied to statuses, schema, API contract, line rules, tests, repository structure, architecture, guides, diagrams and `CLAUDE.md`. Outstanding order quantity and active allocation are now two defined numbers. Closing a site request ends its allocation once. Connections I20 to I24 and tests T-G01 to T-G12 added. Package version 3.
- **Corrected:** My first example for F026 let a closed request keep its allocation until the goods arrived. It now ends at closing, with the new method `RequisitionRecords.endClaims`.
- **Checked:** Planning model with 6,000 random histories, no wrong number. Documents compared by script. All diagrams draw.
- **Not done:** No application code and no application tests. R1 to R8 wait for approval.

## 2026-12-25: Final technical design review

- **Phase:** 0
- **Done:** Wrote `FINAL_DESIGN_REVIEW.md` in eight sections. Compared service methods, connections, screens, reports and permissions. Found F026 to F031. Correction proposed as D58, not applied. The user confirmed the university rules for AI tools.
- **Checked:** By script: method names, addresses, permissions, one owner for each module file, 40 models, 69 screens. All diagrams draw.
- **Not done:** No design file was changed for D58. No application code and no application tests.

## 2026-12-25: D57 details approved, package version 2

- **Phase:** 0
- **Done:** The user approved both D57 details, on the condition that only accepted and correctly allocated goods lower the outstanding purchasing quantity, atomically and once. Rule, API contract, guide, test T-S13 and `CLAUDE.md` updated. Package version 2 made.
- **Checked:** Documents compared by script. ZIP extracted and compared with the project.
- **Not done:** No application code and no application tests. The user is reviewing the package. The final proposals are not approved yet.

## 2026-12-25: Allocation state and handover package

- **Phase:** 0
- **Done:** The user confirmed the final D55 decisions and stated the allocation rule, now D57. Applied to lines, statuses, schema, API, guides, tests and `CLAUDE.md`. Found and corrected F025. Drew the architecture diagrams and the ERD again. Wrote `HANDOVER_PACKAGE.md` and made the ZIP copy, version 1.
- **Checked:** Planning model with 3,000 random histories: no wrong shortage with the allocation state, 2,456 failed histories without it. This is a model, not the application. Documents compared by script.
- **Not done:** No application code and no application tests. Unresolved items: `HANDOVER_PACKAGE.md`, section 4.

## 2026-12-25: D55 applied, final review and readiness summary

- **Phase:** 0
- **Done:** D55 accepted by the user with conditions, S2 rejected. Applied to statuses, schema, API, screens, structure, standards, plan, tests, guides and `CLAUDE.md`. Added design 15 (returned document), ten tests (T-S01 to T-S10) and connections I17 and I18. Wrote `DEVELOPMENT_READINESS.md`.
- **Found and corrected in the design:** F021 to F024. The budget revision keeps its repeat key.
- **Checked:** Documents compared by script. Guide diagrams drawn. Designs 13 and 15 viewed as pictures.
- **Not done:** No application code and no application tests. Final proposals wait for the user's approval. Deadline and member names are unknown.

## 2026-12-25: Screens, UI designs, development plan and handover

- **Phase:** 0
- **Done:** D56 accepted and applied. Reviewed D55: S2 withdrawn, conditions added to S1, S7 and S8. Wrote `06_SCREENS.md`, `ui_designs.html` (14 designs), `13_DEVELOPMENT_PLAN.md`, `CLAUDE_CODE_HANDOVER.md` and `CONSISTENCY_REVIEW.md`. Finalized `10_REPOSITORY_STRUCTURE.md` as a proposal. Added F018 to F020 and tests T-C09 and T-C10.
- **Checked:** Documents compared by script. Designs viewed as pictures in desktop width, two of them in phone width. Task hours add up to the workload estimate.
- **Not done:** No application code and no application tests. D55 and the detailed design wait for approval.

## 2026-12-25: Implementation breakdown, learning guides and documentation rules

- **Phase:** 0
- **Done:** Accepted D51 to D54. Wrote `design/11` (breakdown, simplifications, workload), `design/12` (coding and documentation standards) and the first version of five guides. Added the guide rules to `CLAUDE.md`, repository design and build phases. Added D55 and D56.
- **Checked:** Guide examples recalculated. Methods, error codes and collections compared with the design. Document checks only.
- **Not done:** No application code and no application tests. Guides contain no code walkthroughs, because there is no code. Workload is an estimate.

## 2026-12-25: Architecture approved, detailed design proposed

- **Phase:** 0
- **Done:** D43 to D50 accepted with six conditions. Wrote statuses, permissions, database schema, API contracts and repository structure. Added D51 to D54.
- **Checked:** Statuses, permissions and endpoints were generated from one specification and compared: 26 CRUD groups, 40 collections, 251 endpoints, 93 permissions, none missing. Claude Code ownership features checked in its official documentation.
- **Not tested:** No application exists. The schema and API have not been tried in code.
- **Not done:** `design/06_SCREENS.md`, coding standards and member files. No application code.

## 2026-12-25: Requirements closed, architecture proposed

- **Phase:** 0
- **Done:** D01 to D42 accepted. Added the user's five clarifications: loss authorization and replacements, one meaning for each money figure, returns, delivery charges, replenishment without double counting. Wrote `design/01_ARCHITECTURE.md` with options and D43 to D50.
- **Checked:** Second planning model, 900 random histories with losses, replacements and returns: all correct.
- **Not tested:** Anything on a real application or database. None exists yet.
- **Not done:** Architecture not approved. Detailed data model, API contract, statuses, permissions and screens not written.

## 2026-12-25: Enhanced scope approved and documents aligned

- **Phase:** 0
- **Done:** User approved all 26 CRUD groups with ten conditions. Wrote `design/00_REQUIREMENTS.md`, `07_TEST_PLAN.md`, `08_MATERIAL_COSTING.md` and `09_DOCUMENT_LINES.md` as drafts. Listed superseded decisions. Rewrote the build phases with six integration checkpoints, the first in week 2. Added D41, D42, F016 and F017.
- **Checked:** Costing model with reversals, partial receipts, losses and partial billing: 1,200 random histories, always balanced. Found that rounding each partial delivery separately loses cents, so running totals are used.
- **Not tested:** Real database, simultaneous users, reservations, budgets, multi-line documents and permissions. These are in the test plan.
- **Not done:** 18 decisions open. Architecture not written. No application code.

## 2026-12-25: Project limits reconsidered

- **Phase:** 0
- **Done:** Wrote `SCOPE_REVIEW.md` at the user's request. It recommends keeping all 26 CRUD groups, several materials, several sites, stock value, project cost and commitments. D02, D13, D19 and D30 reopened.
- **Checked:** Costing and budget method tested with the main scenario and 300 random runs. All balanced. Reversals not tested.
- **Not done:** Waiting for the user's approval. No application code.

## 2026-12-25: 11 priority decisions accepted

- **Phase:** 0
- **Done:** Recorded D01, D02, D10, D13, D14, D19, D28, D29, D30, D32 and D33 as accepted, with the user's conditions written as rules. Sorted the other 27 into essential, minor and optional. Updated `CLAUDE.md`, build phases, security plan and status.
- **Checked:** User confirmed Claude Code runs in `D:\ConstructFlow`.
- **Changed after checking the conditions:** D10 now reverses a wrong goods receipt instead of only adjusting stock. D17 calculation defined. D20 split changed to protect M2's workload.
- **Not done:** 27 decisions open. Design documents not written. No application code.

## 2026-12-25: Priority decisions prepared for approval

- **Phase:** 0
- **Done:** Re-checked the 11 priority decisions against the team's priorities. Revised the recommendations for D02 (balanced workload) and D19 (one material per document in core). Documentation structure accepted in principle, not finally approved.
- **Checked:** VS Code has `D:\ConstructFlow` open, the same folder as the design chat. No Claude Code terminal session had been started there yet.
- **Not done:** No decision accepted yet. No application code.

## 2026-12-25: Full review completed

- **Phase:** 0
- **Done:** Used the prototype in a real browser: all 25 pages, the full request-to-payment flow, blocked actions, search, CSV, reset and mobile width. Tested its rules for weak spots. Cross-checked all documents. Added D28 to D40 and F005 to F015. Wrote `PROPOSAL_DOCUMENTATION_PLAN.md`.
- **Checked:** Flow ends correctly: warehouse 10 bags, site 0, LKR 130,400 unpaid. Supplied originals and reference copies unchanged.
- **Not done:** Waiting for approval of the decisions and documentation plan. No application code.

## 2026-12-25: Remaining files read, UI brief compared with pasted notes

- **Phase:** 0
- **Done:** Read the prototype screen code, the blueprint's 5 pictures and the UI zip (identical to the folder). Compared the UI brief with the three pasted texts. Added D25 to D27.
- **Checked:** Same four modules, formulas and exclusions in both. Differences are in scope and details.
- **Not done:** Prototype not opened in a real browser. Decisions still open.

## 2026-12-25: Project documents set up

- **Phase:** 0
- **Done:** Read all supplied documents, nine mockups and the prototype. Created `CLAUDE.md`, status, decisions, security plan, build phases and fix lists. Converted the two Word files to text for Claude Code.
- **Checked:** Prototype tests pass (46 checks). Supplier score example recalculated: 98.7 / 84.7 / 78.9.
- **Not done:** Decisions not accepted yet. Design documents not written. No application code.

## 2026-12-26: F13 website shell and login

- **Phase:** 1
- **Member:** F13 is M3, its login and password pages M1. Sashorinth Nimalanathan directed; Claude Code wrote the code, tests and documents.
- **Done:** merged pull request 7 (F11, F12). Website with theme, login, temporary password, logout, overview, my profile and logins, layout with phone menu, page states and one API client. `npm run dev`. `shared/` may use zod (D79). Browser tests in Chrome and Edge, added to `checks.yml`. Packages added with exact versions, among them `@testing-library/dom` (approved when asked); `react-router` 7 and `jsdom` 27, because newer ones need a newer Node than the project allows.
- **Checked:** on one Windows laptop: 461 tests pass, 2 signal tests skipped; 6 browser tests pass; lint passes; build passes; audit 0. Twelve important checks were switched off one at a time and tests failed each time. The result on GitHub is in pull request 8.
- **Not done:** no business page, no F14. F048 and F049. The user's own `.env` and administrator were not created.

## 2026-12-26: F13 changes after the user's review

- **Phase:** 1
- **Member:** M1 (login page, `create-admin`), M3 (layout, error display). Sashorinth Nimalanathan reviewed, decided and **provided the logo file**; Claude Code wrote the code, tests and documents.
- **Done:** the logo on the login page, sidebar, phone header and browser tab (cropped and resized only, with Pillow, already installed; the original is in `docs/assets/logo/`). The request ID is shown only for an unexpected error (D80). `create-admin` keeps its questions visible (F050). The browser tests use their own Vite cache.
- **Checked:** on one Windows laptop: all automatic tests, lint, build, audit and the 6 browser tests; the results of this laptop and of GitHub are in pull request 8. The new `create-admin` test failed on the old code.
- **Not done:** `create-admin` not tried by hand in a real terminal. F051. The user's `.env`, administrator and database were not touched.

## 2026-12-26: Foundation finished (F037, F14, F15, F16, IC1)

- **Phase:** 1
- **Member:** shared work of M1 to M4 as module owners. Sashorinth Nimalanathan directed and decided (D81, D83); Claude Code wrote the code, tests and documents.
- **Done:** merged pull request 8 (F13). Collection owners in the border check. `crudRoutes` and `statusChange`. Fakes and contract tests for 35 methods, with field names proposed in `design/05` (D82). `docs:check`, also in the automatic checks; it found guide line numbers that were out of date. First "Install and run", tried from a ZIP copy (install, lint, `docs:check`, build; no database there). IC1 test, and a rule that `server/src` never imports test code (T-A04).
- **Checked:** on one Windows laptop: all automatic tests, lint, `docs:check`, build, audit and browser tests; results are in pull request 9. Sixteen checks were switched off one at a time and tests failed each time. No package added.
- **After the review:** an edit through `crudRoutes` keeps only the fields that were sent (F053, test written first). D82 accepted by the user.
- **Not done:** no business feature. `server/dev/container.dev.js` was not created: there is nothing to run with fakes yet. D82 is open. F052. The install guide was not tried on a second laptop. The user's `.env`, administrator and database were not touched.

## 2026-12-26: Users page, materials and warehouses (first features of Phase 2)

- **Phase:** 2
- **Member:** users page M1, materials and warehouses M2, shared list components M3. Sashorinth Nimalanathan directed and decided (D84 to D88); Claude Code wrote the code, tests and documents.
- **Done:** merged pull request 9. Materials and warehouses on server and website. Users page. Record history. Only existing, active warehouses for users (F038, warehouses). Real `MaterialRecords`, and `StockRecords` with `requireActiveWarehouse` only, both on the contract tests of their fakes.
- **Checked:** on one Windows laptop: all automatic tests, lint, `docs:check`, build, audit and 14 browser tests; results are in pull request 10. New checks were switched off one at a time; one had no test (history of refused attempts), which was added.
- **Not done:** no stock, opening stock or export. "Refused while it holds stock" is not built (F054). F055, F056. No package added. The user's `.env`, administrator and database were not touched.

## 2026-12-26: Unique names of materials and warehouses (D89, F057)

- **Phase:** 2
- **Member:** M2. Sashorinth Nimalanathan decided the rule; Claude Code wrote the code, tests and documents.
- **Done:** a case-insensitive unique index on the name, the message at the Name field, and a start check that names equal names and repairs nothing.
- **Checked:** tests written first and failing; then all tests, lint, `docs:check` and browser tests pass on one Windows laptop; results are in pull request 10. The index, the start check and the code/name distinction were each switched off once and tests failed. The repair command in the guide was tried on a throw-away database.
- **Not done:** the user's development database was not opened; whether it already has equal names is unknown until the next start.

## 2026-12-26: Projects, sites and phases (M3.1)

- **Phase:** 2
- **Member:** M3; users and scope parts M1. Sashorinth Nimalanathan directed and decided (D90 to D97); Claude Code wrote the code, tests and documents.
- **Done:** merged pull request 10 and recorded it; F005 and F007 to F009 moved to fixed with their tests. Project list and page, sites, phases, status changes, closing and correction. Real `ProjectRecords`. F038 and F039 complete. A site engineer sees only the projects of their sites.
- **Found while testing:** a new site was sent with an empty phase list, the server refused it, and the page showed nothing. Both fixed, with tests.
- **Checked:** on one Windows laptop: all automatic tests, lint, `docs:check`, build, audit and browser tests in Chrome and Edge; results are in pull request 11. New rules were switched off one at a time.
- **Not done:** **closing a site is only partly checked** (F058 to F062). No plans, requests, stock, suppliers or budgets. No package added. The user's `.env`, administrator, database and seller system were not touched.

## 2026-12-26: Suppliers, opening stock and stock levels (M1.1, rest of M2.2)

- **Phase:** 2
- **Member:** M1, M2, M4 (opening stock value), M3 (menus and shared parts). Sashorinth Nimalanathan directed and decided (D98 to D106); Claude Code wrote the code, tests and documents.
- **Done:** merged pull request 11 and recorded it. Suppliers list and details. Opening stock in one transaction with its value in `CostingService`, reversal by another manager, levels, stock movements, stock value report. F054 and F055 fixed.
- **Found while testing:** the quantity was first read before the transaction, so an edit of the material at the same moment could change its decimals under it; fixed. A two-click test showed the page could send two postings; fixed. My first warehouse race test relied on timing; it now forces the overlap.
- **Checked:** on one Windows laptop: all automatic tests, lint, `docs:check`, build, audit and browser tests in Chrome and Edge; results are in pull request 12. 26 new rules, among them cost security, were switched off one at a time and a test failed for each.
- **Not done:** supplier performance and evaluations (F063); the other stock and costing methods (F064); D107 is open. No budgets, plans, requests, requisitions or goods receipts. No package added. The user's `.env`, database and seller system were not touched.

## 2026-12-26: Fixes from the review of pull request 12, and project budgets (M4.1)

- **Phase:** 2
- **Member:** M4; M2 for the fixes; M1 and M3 for one shared change each. Sashorinth Nimalanathan reviewed, directed and decided (D107 to D111); Claude Code wrote the code, tests and documents.
- **Done:** merged pull request 12. A question before an opening stock is posted, headings on the stock value page, messages when nothing is active, a test of repeated reversal. Budgets: list, details, draft, submit, approve, return, cancel, delete.
- **Found while testing:** the project model refused the new counter, so every budget create failed until it was added.
- **Checked:** on one Windows laptop: all automatic tests, lint, `docs:check`, build, audit and browser tests in Chrome and Edge; results are in the pull request. 15 budget rules were switched off one at a time and a test failed for each.
- **Not done:** over-budget check, budget position, overrides, revisions, export (F067, F068, F069). No site requests or payments. No package added. The user's `.env`, administrator, database and seller system were not touched.

## 2026-12-26: Two fixes from the review of pull request 13

- **Phase:** 2
- **Member:** M1 (shared status helper, audit log), M4 (budgets). Sashorinth Nimalanathan agreed both changes and set the rules (D112, D113); Claude Code wrote the code, tests and documents.
- **Done:** every submit and decision sends the version, and an old one is refused; the budget page then shows the new amounts. Budget amounts in the audit log only for who may read that budget.
- **Checked:** the budget history sends the names of changed fields only, never amounts; this was already so. The user and project histories hold no budget amount.
- **Note:** no real user can read the audit log and be limited to certain projects (only the administrator, who has no other role, and the auditor, who sees all). That rule is tested directly on the class.

## 2026-12-26: Pull request 13 merged, new way of working, manual test plan

- **Phase:** 2
- **Member:** all four components. Sashorinth Nimalanathan accepted pull request 13 on the technical review and the automated tests, and decided D114; Claude Code merged it and wrote the plan.
- **Done:** `docs/MANUAL_ACCEPTANCE_TEST_PLAN.md` (no test performed: all Not Tested or Blocked), `docs/AUTOMATED_TEST_RESULTS.md`, and a check in `docs:check` for unique test IDs and a true summary.

## 2026-12-26: Safe repeated requests (F046, D115)

- **Phase:** 2
- **Member:** M4 (repeat service), M1 (shared access rules), M2 (opening stock). Sashorinth Nimalanathan set the rules; Claude Code wrote the code, tests and documents.
- **Done:** a saved answer is given only after the permission and scope are checked again; an action without a check does not work. Also found: opening stock checked "is it active" before the repeat, so an honest repeat could be refused; moved inside.
- **Checked:** 10 new rules switched off one at a time, each made a test fail.
- **Not done:** F046 stays open until site request approve and close are tested the same way.

## Entry format

```
## date: title
- Phase:
- Member:
- Done:
- Checked: tests run and their real result
- Not done:
```

## 2026-12-26: Material plans and site requests (M3.2, M3.3)

- **Phase:** 2
- **Member:** M3 (plans, requests, `RequestRecords`, site closing), M2 (reservations), M4 (budget check and position, expected price), M1 (shared list page). Sashorinth Nimalanathan set the task and the rules and decided D116 to D120; Claude Code wrote the code, tests and documents.
- **Done:** plans from draft to approved; requests from draft to approved, closed or cancelled, with budget check, reservation and shortage in one transaction; closing a site refuses an unfinished request (F059).
- **Found while building:** "Committed" would have told a procurement manager the price of a material, so the budget figures go only to roles that may see costs.
- **Checked (work in progress):** lint passes; `npm test`: 1078 passed, 1 failed, 2 skipped (1081 tests, 51 files). The failure is `docs:check` (39 guide line numbers, F075). Browser tests passed 30 of 30 (Chrome and Edge) before the switch-off run; not run again on the restored code. Build and package audit not run. Switch-off rules 1 to 7 of 33 were caught; 8 to 33 not run.
- **Stopped for the day:** work saved on the branch as work in progress, no pull request. F046 and F059 stay open. Continue with the list in `PROJECT_STATUS.md`.
- **Not done:** plan revisions, budget overrides, requisitions, purchase orders, issues, site receipts, exports (F067, F070 to F073, F076). The fakes stay until IC2. No manual test was performed.

## 2026-12-27: Checks of material plans and site requests finished

- **Phase:** 2
- **Member:** M3, M4 (tests), all four guides. Sashorinth Nimalanathan set the steps and the conditions for the failed test; Claude Code ran the checks and wrote the tests and documents.
- **Done:** 39 guide line numbers corrected; the second F069 renamed F076; switch-off rules 8 to 33 run.
- **Switch-off result:** two rules were not caught at first. Rule 10 (budget checks do not conflict) was hidden by the project lock, so `BudgetRecords` is now tested alone. Rule 32 (request read outside own places) was hidden by the second check in `crudRoutes`, so the action is now tested alone. After that all of 8 to 33 were caught, and no source file changed.
- **Checked (23bc4ca):** lint, `docs:check`, build, audit (0) pass; `npm test` 1081 passed, 2 skipped; browser tests 30 passed. One earlier full run had 1 failure (F077, open, cause not proven).
- **Not done:** no manual test. The pull request is not merged.

## 2026-12-27: Review of pull request 14: figures follow the role of the project

- **Phase:** 2
- **Member:** M1 (shared check), M3, M4. Sashorinth Nimalanathan gave the review findings (access fault, weak test, note on purchase orders) and the rule (D121); Claude Code wrote the fix, tests and documents.
- **Done:** `ScopeService.allows`, used by site requests, budgets and the audit log (F078). The weak test searches by the right field (F079). F080 recorded for purchase orders, not changed.
- **Checked:** the new tests failed before the fix (7) and pass after it; with the scope part switched off, 8 failed. No permission or role changed, no test weakened. Final checks: see `AUTOMATED_TEST_RESULTS.md`.
- **Not done:** no manual test. The pull request is not merged.

## 2026-12-27: Purchase requisitions (M1.2)

- **Phase:** 2 (request to requisition; RFQ and orders are not started)
- **Member:** M1 (requisitions), M3 (closing calls `endClaims`; `getLine` also gives the material and request number; shared form and step helpers moved to `client/src/shared/ui/`), M2 (read only). Sashorinth Nimalanathan set the task, decided D122 and D123 and accepted D124 and D125; Claude Code wrote the code, tests and documents.
- **Done:** draft, edit, delete, submit, approve, return and cancel for site requests and refills; claim and release of the shortage; `endClaims`, `getUnorderedRefill`, `getCheckFigures` with contract tests; list, form and details pages.
- **Found while building:** the form asked a wrong stock address and hid the failure; the pretend server of the component test accepted it and only the browser test caught it. Fixed, and the component now says when the stock cannot be loaded.
- **Switch-off checks:** 29 rules, each caught by a test. One first attempt was not a valid check (the shared scope check refuses a record that leaves out a place), so the real line was switched off instead. An unreachable second "request closed" check was removed.
- **Checked (280cbf4):** lint, `docs:check`, build, audit (0) pass; `npm test` 1159 passed, 2 skipped; browser tests 30 passed.
- **Not done:** no manual test; RFQ, quotations, orders, export; F081 to be asked before material issues. The pull request is not merged.


## 2026-12-28: Requests for quotation (M1.3)

- **Phase:** 3 starts (request to purchase order). Pull request 15 was merged as `4b24eef` and the checks on `main` passed before this work.
- **Member:** M1 (with a shared date helper; M2 and M3 services are only asked). Sashorinth Nimalanathan set the task and the rules D126 to D130 and chose D131 and D132; Claude Code wrote the code, tests and documents.
- **Done:** first, the refill draft fault (F084) and the longer time limit of the GitHub job (F085). Then create, edit, delete, send, close and cancel of RFQs, the weights, list, form and details pages, and the RFQs on the requisition page. An RFQ claims no quantity and holds no price.
- **Choices made by Claude Code, not by the user:** weights are whole numbers; at most 20 suppliers; weights can still be changed on a sent or closed RFQ until a quotation exists; a draft keeps an invited supplier who became inactive, but cannot be sent with them.
- **Not done:** quotations, comparison, orders, export; no manual test. The pull request is not merged.
- **Switch-off checks:** 21 rules, each caught by a test. Two first attempts were not real switch-offs (the database library still wrote the locked record; the version is checked twice), so they were repeated properly.
- **Found while looking at the screens:** the history showed internal names for sending and weights; fixed.
- **Checked (7a0ef6a):** see `AUTOMATED_TEST_RESULTS.md`.

## 2026-12-28: Supplier quotations and comparison (M1.4)

- **Phase:** 3 (request to purchase order). Pull request 16 was merged as `a5937b0` and the checks on `main` passed before this work.
- **Member:** M1 (with a discount method in the shared `Money` helper, owned by M4; M2 and M3 services are only asked). Sashorinth Nimalanathan set the task and decided D133 to D140; Claude Code wrote the code, tests and documents.
- **Done:** entering, editing, deleting, recording, withdrawing and selecting quotations; the weighted comparison as a pure function; the list, form and details pages and the comparison; quotation prices hidden in the audit log from readers without `procurement.quotation.read`.
- **Choices made by Claude Code, not by the user:** a supplier's own reference number is an optional field (it is in the data model); a price that is under one cent after the discount is refused; a quotation can be withdrawn also after its RFQ is closed (as `design/02` allows); recording is possible for a project on hold or a closed site request, only selecting is new work; a "Quotations" list page and menu item, so that the finance manager can read them; a typed reason is hidden in the audit log together with the prices; the RFQ answer gives the number of quotations received.
- **Found by the new tests before committing:** the comparison page read its answer wrongly and would have shown an error. Fixed.
- **Switch-off checks:** 36 rules, each caught by a test. Three first attempts did not count: one test of the tie rule was too weak (corrected), and two switch-offs of the version check were not real (repeated properly).
- **Not done:** purchase orders, export, file upload; no manual test. The pull request is not merged.
- **Checked:** see `AUTOMATED_TEST_RESULTS.md`.

## 2026-12-30: Site receipts and missing deliveries (M3.4 and the rest of M2.4)

- **Phase:** 3. Pull request 20 was squash merged as `ff585f7` and the checks on `main` passed before this work.
- **Member:** M3 (site receipts, site stock, closing), M2 (missing deliveries, replacements), M4 (costing), shared. Sashorinth Nimalanathan set the task and decided D161 to D166; Claude Code wrote the code, tests and documents.
- **Done:** confirming a delivery, reversing a site receipt, site stock, missing deliveries (found, loss, return to stock, reversal of a loss), replacements, the D164 limit, the site-closing checks (F058, F061), F089, F071, F092, five website pages.
- **Choices made by Claude Code, not by the user** (derived from D10, D52 and design/08): a loss is not reversed once the goods were replaced, reserved, bought or planned again; reversing an authorized loss keeps who found the goods; a site engineer may confirm while the site is under correction; delivery reversal takes back exact values until consumption exists (F093); the missing-delivery page is one address with a panel.
- **Found by the new tests:** reversing a loss recorded the finance manager as finder, so a single finance manager could never decide again. Fixed.
- **Not done:** consumption, waste, returns, warehouse transfers, export; no manual test. The pull request is not merged.
- **Checked:** see `AUTOMATED_TEST_RESULTS.md`.

## 2026-12-30: Review fix for pull request 21 (work in progress)

- **Member:** M2 (missing deliveries). Sashorinth Nimalanathan reviewed, found the gap and decided D167 and D168; Claude Code wrote the fix, tests and documents.
- **Done:** a reversed loss returns to Open or Found as it was; a return to stock needs a warehouse confirmation (F094); days only while undecided (F095); Claude Code's own leftover test container removed.
- **Not done:** the checks listed as not run in `AUTOMATED_TEST_RESULTS.md`, and waiting for the GitHub checks of the new commit. Pull request 21 is not merged.
