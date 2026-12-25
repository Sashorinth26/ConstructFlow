# Build phases and integration checkpoints

Each phase ends with a checkpoint. Do not start the next phase until it passes.
All four members work in every phase, each in their own module. **The 12-week schedule is provisional** until the user confirms the university deadline.
Detailed tasks, hours and tests for each checkpoint: `design/13_DEVELOPMENT_PLAN.md`.
Reference file numbers mean `docs/reference/01_...` to `04_...`.

## Integration rules

- **Agree the contract first.** Before a phase starts, the members agree the inputs, outputs and errors of every service another module calls.
- **Use a fake until the real one is ready.** Both must pass the same small set of contract tests.
- **Merge small and often**, at least twice a week. The main branch always runs.
- **Hold a 30-minute integration check every week.** Run the whole flow, note what broke, compare effort (D02).

| Checkpoint | End of week | What must work together |
|---|---|---|
| **IC1** | 2 | All four modules in one transaction, with simple test records |
| **IC2** | 4 | One material from request to payment through the real services, by API test |
| **IC3** | 5 | Several materials from request to order |
| **IC4** | 6 | Receipt, issue, use, waste and return, with correct cost |
| **IC5** | 8 | Stage A complete with its main screens, corrections and simultaneous-user tests |
| **IC6** | 10 | All 26 CRUD groups |

If a checkpoint fails, everyone stops new features and fixes it first.

**Documentation rule for every phase:** each feature's guide is updated in the same pull request. A checkpoint is passed only when the guides match the code, and each owner has explained their new features to another member.

## Phase 0: Finish the design (no code)

- [x] Requirements decisions D01 to D42 in `docs/DECISIONS.md` accepted or changed
- [x] `docs/design/00_REQUIREMENTS.md`
- [x] `docs/design/01_ARCHITECTURE.md`
- [x] `docs/design/02_STATUSES.md`: every record's statuses, who can change them, and when *(approved)*
- [x] `docs/design/03_PERMISSIONS.md`: every role, permission, scope and "cannot approve own work" rule *(approved)*
- [x] `docs/design/04_DATA_MODEL.md`: collections, fields, indexes, ER diagram *(approved)*
- [x] `docs/design/05_API_CONTRACT.md`: endpoints, request and response shapes, error codes *(approved)*
- [x] `docs/design/06_SCREENS.md` and `ui_designs.html`: all 69 screens *(approved)*
- [x] `docs/design/07_TEST_PLAN.md` *(business-critical part)*
- [x] `docs/design/08_MATERIAL_COSTING.md`
- [x] `docs/design/09_DOCUMENT_LINES.md`
- [x] `docs/design/10_REPOSITORY_STRUCTURE.md`: folders, ownership, workflow, order of work *(approved)*
- [x] `docs/design/11_IMPLEMENTATION_BREAKDOWN.md`: files, screens, workload, simplifications *(approved)*
- [x] `docs/design/12_CODING_STANDARDS.md`: code, tests, documentation, definition of done *(approved)*
- [x] `docs/design/13_DEVELOPMENT_PLAN.md`: foundation, member sequences, checkpoints *(approved)*
- [x] `docs/CLAUDE_CODE_HANDOVER.md` *(approved)*
- [x] D55 decided
- [x] `docs/DEVELOPMENT_READINESS.md`: final summary
- [x] `docs/HANDOVER_PACKAGE.md`: current, superseded and unresolved
- [x] The user approved the final review R1 to R8
- [x] D60 to D65 decided, package version 4 and first development prompt ready
- [x] The user changes "Coding allowed" to YES
- [x] `docs/guides/`: first version of the five guides, everything marked planned

**Checkpoint:** all four members agree on the design documents.

## Phase 1: Foundation (weeks 1 and 2)

Git repository, `client/` and `server/`, environment validation, MongoDB replica set, error handling, request IDs, audit log, transaction helper (D29), quantity and money helpers (D14), login, permissions, Tailwind theme, app layout, shared components, test setup. Service contracts and fakes for all four modules. `docs:check`, and the tested "Install and run" section of the master guide. Order of work: `13_DEVELOPMENT_PLAN.md`, section 2.
Read: 02 sections 2, 3, 6, 7, 8. 03 sections 2, 3. `docs/SECURITY_PLAN.md`.

**Checkpoint IC1:** a user can log in and out. A wrong role gets 403. A deactivated user is logged out. One test action calls all four modules in one transaction. A forced error in the last module leaves nothing saved in any of them.

## Phase 2: Master data and one thin flow (weeks 3 and 4)

Users, suppliers, materials, warehouses, opening stock with cost, projects, sites, phases, budgets. Then the simplest version of every step from site request to payment. The database already uses `lines` and sites.

**Checkpoint IC2:** one automated test takes one material from site request to payment through the real services. The reconciliation check finds no differences. All fakes and `server/dev` are removed. No finished screens are needed yet for the flow.

## Phase 3: Request to purchase order (week 5)

Material plans, site requests, reservation, shortage, requisitions with source and delivery warehouse (D13, D28), RFQ, quotations, scoring, purchase orders, budget check and override. Several materials and line references.

**Checkpoint IC3:** 200 bags requested, 80 reserved, order issued for 120 at LKR 1,920. Scores are 98.7 / 84.7 / 78.9. A two-material order works.

## Phase 4: Receive, issue and use (week 6)

GRN, stock movements, issue, site receipt, consumption, waste, returns, return receiving, costing, replenishment, variance.

**Checkpoint IC4:** 185 used, 5 wasted, 10 returned. Site stock is 0, warehouse stock is 10. Project cost is LKR 363,280. Posting twice changes nothing.

## Phase 5: Invoice, payment and corrections (weeks 7 and 8)

Invoices, three-way matching, approval, payments, payables aging, budget report, all Stage A corrections (D10). Stage A screens, except M3's screens for waste, returns and variance, and plan revisions, which follow in Phase 6.

**Checkpoint IC5:** 121 bags billed is blocked and 120 is approved (LKR 230,400). Paying 100,000 leaves 130,400. Overpayment is blocked. All Stage A tests in sections 2 to 9 of `07_TEST_PLAN.md` pass on a real replica set.

## Phase 6: Complete the 26 groups (weeks 9 and 10)

Stage B: supplier evaluations, warehouse transfers, stock adjustments, invoice disputes, material expenses, budget revisions, adjustable weights. M3 completes the screens for waste, returns and variance, and plan revisions. Overview, four dashboards, PDF and CSV exports.

**Checkpoint IC6:** all 26 groups work. Every number on a dashboard matches a database query. The reconciliation check still finds no differences.

## Phase 7: Hardening and submission (weeks 11 and 12)

Security checklist, access-control tests on every route, backup and restore test, responsive check, full demo run, final guide check, practice vivas with the member guides, report evidence. Stage C (file uploads, extra reports) only if IC6 passed. No new features in week 12.

**Checkpoint:** all "Must" items in `docs/SECURITY_PLAN.md` are ticked with evidence.

## Starting a phase in VS Code

Copy this and change the number:

> Read CLAUDE.md and docs/PROJECT_STATUS.md. We are starting Phase 1 in docs/BUILD_PHASES.md. Read the files it names. Show me your plan and any open decision that blocks you before writing code.
