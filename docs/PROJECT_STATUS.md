# Project status

**Updated:** 2026-12-25
**Current phase:** Phase 1, foundation. F1 to F7 and F036 are Implemented (pull requests 1 to 5). F10, F8 and F9 are written and tested, and wait for pull request 6 to be merged
**Application code:** no business features yet. Server start, error handling, transaction, quantity and money helpers. On `m1/login-permissions`: audit log, login, users, permissions and scope (no screens)
**Coding allowed: YES.** Only the user changes this to YES
**Next step:** review and merge pull request 6. Add `APP_ORIGIN` to your own `.env` (see `.env.example`). Before the first model in a module: F037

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
| Learning guides | First version | `guides/`. Features are planned. F1 is described in the master and M1 guides |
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
| 1 Foundation | In progress: F1 to F7 done; F8 to F10 waiting for merge |
| 2 Master data and one thin flow | Not started |
| 3 Request to purchase order | Not started |
| 4 Receive, issue and use | Not started |
| 5 Invoice, payment and corrections | Not started |
| 6 Complete the 26 groups | Not started |
| 7 Hardening and submission | Not started |
