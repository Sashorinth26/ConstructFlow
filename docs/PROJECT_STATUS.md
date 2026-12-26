# Project status

**Updated:** 2026-12-26
**Current phase:** Phase 2. F1 to F16, F036, F037, checkpoint IC1, and the users page, materials and warehouses are Implemented (pull requests 1 to 10)
**Application code:** login, users, permissions, audit log, website shell, shared helpers and components, materials and warehouse records. No stock, purchasing or finance feature
**Coding allowed: YES.** Only the user changes this to YES
**Next step:** projects, sites and phases (M3.1) on `m3/projects-sites`, as pull request 11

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
| 2 Master data and one thin flow | In progress: users, materials, warehouses done; projects and sites next |
| 3 Request to purchase order | Not started |
| 4 Receive, issue and use | Not started |
| 5 Invoice, payment and corrections | Not started |
| 6 Complete the 26 groups | Not started |
| 7 Hardening and submission | Not started |
