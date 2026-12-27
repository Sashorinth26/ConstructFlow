# ConstructFlow: instructions for Claude Code

Construction material and procurement management system. SLIIT ISP project, four members, MERN stack, no AI/ML.
One company, several projects and warehouses, currency LKR.

## At the start of every session

1. Read `docs/PROJECT_STATUS.md` for the current phase and what is allowed next. **If it does not say "Coding allowed: YES", write no application code.** Only the user may change that line.
2. Read `docs/DECISIONS.md`. Do not build anything that depends on a decision marked **OPEN**. Ask first.
3. Read `docs/fixes/FIXES_NEEDED.md` for known problems.
4. Read the phase you are in, in `docs/BUILD_PHASES.md`, and the task in `docs/design/13_DEVELOPMENT_PLAN.md`. Read only the design files that task needs. How to work: `docs/CLAUDE_CODE_HANDOVER.md`.

## If documents disagree

Full list of current, old and unresolved documents: `docs/HANDOVER_PACKAGE.md`.

The higher one wins. Tell the user about the disagreement and add it to `docs/DECISIONS.md`.

1. `docs/DECISIONS.md` (accepted decisions only)
2. `docs/design/` (approved design documents)
3. `docs/SECURITY_PLAN.md`, then `docs/reference/02_SECURITY_OOP_ERROR_STANDARD.md`
4. `docs/reference/01_DEVELOPMENT_PLAN.md`: business rules and scope
5. `docs/reference/03_UI_BRIEF.md` and `docs/reference/ui/*.png`: visual design only
6. `docs/reference/04_ISP_BLUEPRINT.md`: background
7. `docs/reference/prototype/`: example of the rules only. **Never copy its code into the app.** It has no login, no database and no transactions.

`docs/reference/` is read-only. Never edit it.

## Business rules that must never break

- Only accepted GRN quantity enters warehouse stock. Delivered = accepted + rejected.
- Warehouse stock and site stock can never go below zero.
- Each GRN, issue, site receipt, return and payment posts exactly once, even if submitted twice or at the same time.
- A record that was ever submitted is never deleted. Rejecting returns it to draft with a reason. Every submit saves a full copy in the audit log (D55 S1).
- Every allocation (being bought, reserved, ordered, requested) has a saved state. Release only what is still held, once, in the same transaction. Only accepted and correctly allocated goods lower the quantity still being bought (D57).
- Outstanding on a purchase order and active allocation for a site request are two numbers. Closing a request ends its allocation once. The order stays open, and its goods become free stock (D58).
- A site closes only when nothing is unfinished. Then nothing of that site is posted or reversed (D58). Genuine errors: open the site for correction with a reason, reverse, enter the correct record, close again (D59).
- Inactive materials and warehouses, and projects on hold, block **new** work only. Existing work can always be finished, reconciled and corrected. Use the table in `docs/design/02_STATUSES.md` (D61, D62).
- A site request is approved in full or rejected with a reason (D65). No approved budget means no approval and no project order (D64).
- Nobody changes their own roles or places. Administrator is never combined with another role, and the last active one stays (D60).
- Posted records are never edited or deleted. Reverse them with a linked record, then enter a correct one. Refuse if later records depend on it (D10).
- Stock adjustment is for physical count differences only, never to correct a goods receipt.
- User assignments live only on the user record (D33).
- Documents from site request to invoice have 1 to 20 material lines, linked line to line (D19). Use, waste, returns, transfers and adjustments have one material per record. Follow `docs/design/09_DOCUMENT_LINES.md`.
- A project has one or more sites. Stock and use belong to a site, budgets to a project (D30).
- `inventory` and `site` own quantities. `finance` owns value and cost. Neither changes the other's data. Follow the contract in `docs/design/08_MATERIAL_COSTING.md`.
- Material becomes project cost once, when the site confirms receipt. Use, waste, invoices and payments never add it again.
- Material missing on the way stays in transit until the finance manager decides (D11). A replacement is a new dispatch after that decision.
- A purchase order's delivery charge becomes an expense only through the approved invoice, never part of material value (D42). It belongs to the project of the order, also when the goods became free stock (D63).
- An invoice is approved only if three-way matching passes, re-checked inside the approval transaction.
- Payments reduce what is owed. They never add project cost a second time.
- Never add up quantities of different units.
- Percentages with a zero denominator show "N/A".

## Code rules

- Modular monolith in one repository: `client/` (React, Tailwind), `server/` (Express, Mongoose) and `shared/` (schemas, statuses, permissions, helpers). Four modules: `procurement`, `inventory`, `site`, `finance`.
- Request path: route, auth, permission, Zod validation, controller, service, repository. Business logic lives in service classes and pure `domain/` functions only.
- Action services open the transaction and call record services. Record services never open one and never call an action service. Follow `docs/design/01_ARCHITECTURE.md` and `10_REPOSITORY_STRUCTURE.md`.
- The service contract is `docs/design/05_API_CONTRACT.md` section 5, with comments above the methods and contract tests. Never use another module's models (D55). In all of `server/src/modules/`, also for a module's own collections: no `populate`, `$lookup`, `$unionWith`, `$graphLookup`, `$merge`, `$out`, model looked up by name, or direct database driver call. Defining your own model in `models/` and other aggregation on your own collection are allowed (D66). Only `app.js`, the containers and tests may import past a module's `index.js` (D67).
- `crudRoutes` and `statusChange` never contain stock, reservation, cost, matching, budget or payment logic.
- Repeating a request never creates a second approval, audit entry or effect. Use the `Idempotency-Key` wherever `05_API_CONTRACT.md` says "Key".
- Fake services are for development and tests only, never in `server/src`.
- Find the current member in `CLAUDE.local.md`. If it is missing, ask. Edit only files that member owns. For any other file, stop and say who must approve. While D69 applies, that is the user, who works alone for now.
- Services get their dependencies through the constructor. A module changes another module's data only through that module's service.
- Any change to stock, invoices or payments uses a MongoDB transaction and writes its audit entry in the same transaction.
- Use the shared transaction helper and the shared quantity helper. Never write your own version (D14, D29).
- Accepted decisions have binding conditions at the top of `docs/DECISIONS.md`. Follow them.
- Throw typed errors (`ValidationError`, `ConflictError`, `ForbiddenError`, `NotFoundError`). One central error handler.
- Never trust role, user ID, price, total or status from the client.
- Every route needs login, a named permission, a project or warehouse scope check, and validation.
- Screens follow `docs/design/06_SCREENS.md` and `ui_designs.html`. Tailwind theme tokens come from `docs/reference/03_UI_BRIEF.md` section 2, with the darker text colours of `06_SCREENS.md` section 3. No hard-coded hex colours in components.
- Use real API data. No hard-coded KPI or chart values.
- Never commit `.env`, secrets or real company data.
- Follow `docs/design/12_CODING_STANDARDS.md`.

## Learning guides (part of every feature)

`docs/guides/` teaches students with little programming knowledge. A feature is **not done** until its guide is updated.

- Feature added or changed: update the owner's guide (`M1_PROCUREMENT_GUIDE.md`, `M2_INVENTORY_GUIDE.md`, `M3_SITE_PLANNING_GUIDE.md`, `M4_FINANCE_GUIDE.md`).
- Architecture, connection between modules, security or shared part changed: also update `MASTER_SYSTEM_GUIDE.md`.
- Connection between two modules changed: the guides of both members. The other owner approves (while D69 applies, the user reviews it).
- Mark each feature **Planned**, **Implemented** or **Tested**. Never write "Implemented" for code that is not merged, or "Tested" for tests that did not run.
- Write code walkthroughs only after implementation and testing, from the real code, with file path, method name and line. Never invent code, paths or results.
- When code moves or changes, correct paths, methods, API addresses, fields and examples in the same pull request.
- "Who did what" follows the Git history and names help from people and AI tools. Never claim that someone developed code they did not develop.
- Use simple English, and explain each professional term the first time.

## At the end of every piece of work

1. Run the tests. Report failures honestly. Never write "done" for something that was not run.
2. Update the member guide, and the master guide if needed. Check every path and method name against the code.
3. Add an entry to `docs/DEVELOPMENT_LOG.md`.
4. Update `docs/PROJECT_STATUS.md`.
5. New problem found: add it to `docs/fixes/FIXES_NEEDED.md`.
6. Problem fixed and tested: move it to `docs/fixes/FIXED.md` with the cause and the test that proves it.
7. Update `docs/MANUAL_ACCEPTANCE_TEST_PLAN.md`.

## Working style

- Work on one phase at a time and stop at its checkpoint for approval.
- Explain what was built and why in simple English. Each member must be able to defend their module in a viva.
- Build Stage A, then B, then C (`docs/design/00_REQUIREMENTS.md`). Follow the integration checkpoints in `docs/BUILD_PHASES.md`.
- Ignore old rules listed under "Superseded decisions" in `docs/DECISIONS.md`.
- No AI, OCR, machine learning, full accounting, payroll or any feature outside `00_REQUIREMENTS.md`.
