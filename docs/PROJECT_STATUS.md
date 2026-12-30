# Project status

**Updated:** 2026-12-30
**Current phase:** Phase 2. F1 to F16, F036, F037, IC1, users, materials, warehouses, projects, sites, phases, suppliers, opening stock, stock levels, the stock value report and project budgets (without overrides) are Implemented (pull requests 1 to 14, with material plans and site requests). Purchase requisitions are Implemented (pull request 15, merged as `4b24eef`, checks on `main` passed). Requests for quotation are Implemented (pull request 16, merged as `a5937b0`, checks on `main` passed). Supplier quotations and their comparison are Implemented (pull request 17, merged as `c6dea89`, checks on `main` passed). Purchase orders are Implemented (pull request 18, merged as `446a8fe`). Goods receipts are Implemented (pull request 19, merged as `57fdd30`, checks on `main` passed). Material issues are Implemented (pull request 20, merged as `ff585f7`, checks on `main` passed). Site receipts, missing deliveries and replacements are built on `m3/site-receipts`, not merged. A review fix (D167) was made on 2026-12-30; not every check has run since (see `AUTOMATED_TEST_RESULTS.md`). **Closing a site is only partly checked** (F062, returns, D97)
**Application code:** login, users, permissions, audit log, website shell, shared helpers and components, materials, warehouses, projects, sites, suppliers, stock, budgets, material plans, site requests, requisitions, requests for quotation, supplier quotations, purchase orders, goods receipts, material issues, reserving free stock, and (on a branch) site receipts, site stock and missing deliveries. No site use, waste, returns, invoice or payment feature
**Coding allowed: YES.** Only the user changes this to YES
**Manual review:** waits until the complete system is built (D114). Automated tests and GitHub checks continue
**Next step:** review of the pull request of `m3/site-receipts` (M3.4 and the rest of M2.4). Not merged: the user approves every merge. Conditions for later features: F090 (transfers and adjustments), F093 (use and waste). F077 (one test failed once, cause not proven) and F091 are open

## Readiness

| Area | State | Notes |
|---|---|---|
| Review of all supplied files | Done | Findings in `DECISIONS.md` and `fixes/FIXES_NEEDED.md` |
| Idea, scope, exclusions | Approved | 26 CRUD groups in three stages |
| Costing and document lines | Final for requirements | `design/08` and `design/09` |
| Test plan | Business-critical part ready | None run on the application |
| Member allocation | One developer for now | M1 to M4 are module ownership. D69 |
| Business rules and formulas | Ready | Prototype's 46 checks pass |
| Visual style | Ready | Colours, components, nine mockups |
| Security requirements | Ready | `SECURITY_PLAN.md` |
| Requirements decisions | Done | D01 to D69 accepted. S2 of D55 rejected |
| Architecture | Approved | D43 to D50 |
| Repository and ownership | Approved | `design/10` |
| Files, screens and workload | Approved | `design/11`. Estimates only |
| Coding and documentation standards | Approved | `design/12` |
| Learning guides | First version | `guides/`. Features are planned. The foundation steps are described in the guides |
| Schedule | Provisional | 12 weeks until the deadline is confirmed |
| Statuses | Approved | `design/02`. All modules |
| Permissions | Approved | `design/03`. 10 roles, 93 permissions |
| Database design | Approved | `design/04`. 40 collections, six ERD views |
| API contract | Approved | `design/05`. 249 endpoints and service contracts |
| Screens | Approved | `design/06`: 69 screens. Nine original pictures and 15 added designs |
| Development plan | Approved | `design/13`. Up to about 22 hours a week in the first half |
| Claude Code handover | Approved | `CLAUDE_CODE_HANDOVER.md` |
| Consistency review | Done | `CONSISTENCY_REVIEW.md` |
| Readiness summary | Done | `DEVELOPMENT_READINESS.md` |
| Final design review | Approved | `FINAL_DESIGN_REVIEW.md`. R0 to R8 and D59 to D65 |
| First development prompt | Used | `FIRST_DEVELOPMENT_PROMPT.md` |
| Handover package | Version 4, accepted by the user | `HANDOVER_PACKAGE.md` |
| Rubric, supervisor, client interview | Not started | Only the team can do this |

## Phases

| Phase | State |
|---|---|
| 0 Finish the design | Done |
| 1 Foundation | Done: F1 to F16 and IC1 |
| 2 Master data and one thin flow | In progress: users, materials, warehouses, projects, sites, suppliers and opening stock done; budgets done; material plans and site requests done (pull request 14); requisitions done (pull request 15) |
| 3 Request to purchase order | Requests for quotation and quotations merged; purchase orders in a pull request |
| 4 Receive, issue and use | Not started |
| 5 Invoice, payment and corrections | Not started |
| 6 Complete the 26 groups | Not started |
| 7 Hardening and submission | Not started |
