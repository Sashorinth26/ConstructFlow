# Development readiness summary

**Date:** 2026-12-25. **Coding allowed: NO.** Only the user changes this in `PROJECT_STATUS.md`.
This page is a short overview. The linked documents contain the rules. If they differ, `DECISIONS.md` and `design/` win.

| Label | Meaning |
|---|---|
| **Approved** | The user said yes. Build it like this |
| **Superseded** | Old rule. Never follow it |
| **Future** | Not part of the required scope |

| Part | State |
|---|---|
| Scope, business rules, architecture, D01 to D65 | **Approved** (D55 without S2) |
| Costing, document lines, critical tests | **Approved** with the requirements |
| Statuses, permissions, database, API, screens, structure, standards, plan, handover | **Approved**, 2026-12-25 |
| Deadline, member names, university rules | **Unknown** |
| Application code, application tests | **None** |

## 1. Final scope

Construction materials from site request to payment, for one company with several projects, sites and warehouses. Currency LKR. No AI.

### Approved requirements: 26 CRUD groups

| Member | Groups | Special logic |
|---|---|---|
| M1 Procurement (6) | Suppliers, requisitions, RFQs, quotations, purchase orders, supplier evaluations | Weighted supplier scoring |
| M2 Inventory (7) | Materials, warehouses and stock levels, goods receipts, material issues, warehouse transfers, stock adjustments, return receipts | Replenishment suggestions |
| M3 Site (7) | Projects and sites, material plans, site requests, site receipts, consumption, waste, site returns | Planned against actual variance |
| M4 Finance (6) | Budgets, invoices, invoice disputes, payments, material expenses, budget revisions | Three-way invoice matching |

Also approved: 1 to 20 materials per document, several sites per project, stock reservation, average costing, budget check with commitments, missing-delivery decisions, linked reversals, allocation state without double release (D57), dashboards, PDF and CSV exports, and the five learning guides.

**Stages:** A (core workflow) and B (complete the 26 groups) are both required. C is optional and moves first.

### Superseded decisions

Never follow these, also when an old picture, log or reference file shows them. Full list: `DECISIONS.md`, "Superseded decisions".

| Old | Now |
|---|---|
| 23 CRUD groups | 26 |
| One material per document, one site per project | 1 to 20 materials, several sites |
| Budget uses invoices, cost comes from invoices | Cost is recorded when the site receives material |
| Correct a goods receipt with a stock adjustment | Linked reversal |
| No reservation | Reservation, with quantities on the request line (S2 rejected) |
| REJECTED status and "revise" | Back to draft, with protected history |
| `contract.js`, `CLAUDE.md` in each module, three pages for every group | `design/05` section 5, `.claude/rules/`, side panels |

### Future enhancements

| Enhancement | Condition |
|---|---|
| File uploads, extra reports (Stage C) | Only after IC6 passes |
| Second approver for large amounts, order-splitting warning, password again for big actions, two-step login, tamper-evident audit log | Suggestions in `SECURITY_PLAN.md`, section 4. Not in the plan or the hours. Each needs your decision |
| Security alerts, QR codes, supplier bank details | Commercial version only |

**Never:** AI, OCR, machine learning, full accounting, payroll, online payment, supplier portal, email or SMS.

## 2. Repository structure

Complete trees: `design/10_REPOSITORY_STRUCTURE.md`.

```text
constructflow/
  .claude/rules/     one rule file for each member
  docs/              design, decisions, guides, logs
  shared/src/        input rules, statuses, permissions, Quantity, Money
  server/src/
    common/          login, audit, errors, transactions, numbering, exports, helpers
    modules/         procurement  inventory  site  finance
  server/tests/      fakes, contracts, flows, concurrency, reconciliation
  client/src/
    app/ auth/ admin/ home/ shared/
    modules/         procurement  inventory  site  finance
  e2e/               a few full tests in a real browser
```

**Path of a request:** route, login, permission, scope, validation, controller, action service, record services, model.

## 3. Component ownership

| Owner | Module | Shared work | Hours (estimate) |
|---|---|---|---|
| M1 | `procurement` | Repository, login, permissions, audit log, `statusChange`, line editor | 200 |
| M2 | `inventory` | Docker database, `Quantity`, document numbers, demo data, exports | 202 |
| M3 | `site` | Layout, UI components, errors, validation, `crudRoutes` | 202 |
| M4 | `finance` | `TransactionRunner`, repeat protection, `Money`, server start, test database | 190 |

Each member also owns their tests, guide and viva notes. One owner per file. Names are not assigned yet.

## 4. Database and API

| | |
|---|---|
| Database | One MongoDB replica set, 40 collections, one owner each. Lines are stored inside the document |
| Numbers | Whole thousandths for quantities, whole cents for money |
| Transactions | Opened only by action services. Record services receive the session |
| API | `/api/v1`, 249 endpoints, 93 permissions, one error format |
| Between modules | 24 written connections, 7 of them read only, checked by contract tests |
| Repeat protection | Key on everything that changes stock, cost, debt, budget amounts or payments. Five status-only approvals use the status check |
| Database queries | Seven repositories. No access to another module's data |

Details: `design/04_DATA_MODEL.md`, `design/05_API_CONTRACT.md`. Pictures: `design/database_erd.html`, `design/architecture_diagrams.html`.

## 5. Screens

69 screens: M1 15, M2 17, M3 17, M4 13, shared 7. Complete list: `design/06_SCREENS.md`.

| Design source | Use it for |
|---|---|
| `reference/ui/`, nine original pictures | Style |
| `design/ui_designs.html`, 15 added designs | Several materials, sites, costing, returned documents, side panels, phone |

## 6. Security and coding requirements

**Security, all required.** Full list: `SECURITY_PLAN.md`, sections 1 to 3.

- Argon2id passwords, server sessions, CSRF protection, login limit
- Permission **and** place are checked on the server for every request
- Nobody approves their own work
- The server calculates every price, total, score and status
- Submitted records are never deleted. Posted records are only reversed
- Audit log without edit or delete, including refused access

**Code.** Full list: `design/12_CODING_STANDARDS.md`.

- Business rules only in service classes and `domain/` calculations. Services arrive through the constructor
- Typed errors and one central error handler
- `crudRoutes` and `statusChange` only for general work
- Real API data on screens. No invented numbers
- A feature is done only with tests, review and an **updated learning guide**

## 7. Phases and checkpoints

**Provisional: 12 weeks, until the real deadline is confirmed.** Details: `design/13_DEVELOPMENT_PLAN.md`.

| Phase | Weeks | Checkpoint |
|---|---|---|
| 1 Foundation | 1, 2 | **IC1:** one test action through all four modules. An error leaves nothing |
| 2 Thin flow | 3, 4 | **IC2:** one material from request to payment, real services only |
| 3 Request to order | 5 | **IC3:** several materials, scoring, budget check |
| 4 Receive and use | 6 | **IC4:** correct stock and cost, losses, reversals |
| 5 Invoice and payment | 7, 8 | **IC5:** Stage A with its main screens |
| 6 Complete the 26 groups | 9, 10 | **IC6:** all groups, dashboards, exports |
| 7 Hardening | 11, 12 | Security, backup, demonstration, practice vivas |

Average need: about 17 hours a week for each member, up to about 22 in the first half. The estimates can be wrong by 30%.

## 8. Claude Code handover

Full instructions: `CLAUDE_CODE_HANDOVER.md`.

1. Start Claude Code in the main folder. `CLAUDE.local.md` says which member you are.
2. Claude Code reads `CLAUDE.md`, `PROJECT_STATUS.md` and only the design files for the task.
3. It shows a plan and waits for your yes.
4. One small step at a time. Run the tests. Write down real results.
5. Update the guide in the same pull request, from real code only.
6. It stops when a decision is missing, a contract must change or a file belongs to another member.
7. It never changes "Coding allowed".

## 9. Still needed from you and your team

| Needed | Who | Blocks coding? |
|---|---|---|
| "Coding allowed: YES" | User | **Yes** |
| Who is M1, M2, M3, M4 | Team | **Yes**, ownership depends on it |
| SLIIT rules about AI tools | User | Confirmed by the user, 2026-12-25. The form of declaration is still to be added |
| Real deadline | Team | No, the plan stays provisional. But the scope may not fit a shorter time |
| Free hours of each member per week | Team | No, but check it now. 10 hours a week is not enough |
| Individual marking, required report format | Team, supervisor | No |
| Supervisor approval of title and scope | Supervisor | Strongly recommended before coding |
| Interview with a contractor or storekeeper | Team | No, but do it before Phase 3 |
| Public GitHub repository (created 2026-12-25), four accounts | M1 | Needed for the first task |
| Four laptops that can run Docker | Everyone | Needed for the second task |

## 10. First tasks in VS Code

Only after "Coding allowed: YES".

| Order | Task | Owner | Finished when |
|---|---|---|---|
| 1 | F1 Repository, folders, checks, `.claude/rules/` | M1 | An empty pull request passes. Crossing a module border fails |
| 2 | F2 Docker database | M2 | It runs on all four laptops |
| 3 | F3 Server start | M4 | It refuses a database without transactions |
| 4 | F4 Errors and validation | M3 | Every error has the same shape |
| 5 | F8 Login and sessions | M1 | Login, logout and lock work |

F2, F3 and F4 can be prepared at the same time after F1. The remaining steps, F5 to F16, are in `design/13_DEVELOPMENT_PLAN.md`, section 2.

**First message to Claude Code, for M1:** see `FIRST_DEVELOPMENT_PROMPT.md`.
