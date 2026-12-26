# Project status

**Updated:** 2026-12-26
**Current phase:** Phase 2. F1 to F16, F036, F037, IC1, users, materials, warehouses, projects, sites, phases, suppliers, opening stock, stock levels, the stock value report and project budgets (without overrides) are Implemented (pull requests 1 to 13). **Closing a site is only partly checked** (F058, F060 to F062, D97)
**Application code:** login, users, permissions, audit log, website shell, shared helpers and components, materials, warehouses, projects, sites, suppliers, stock, budgets. No purchasing, receiving, site use or payment feature
**Coding allowed: YES.** Only the user changes this to YES
**Manual review:** waits until the complete system is built (D114). Automated tests and GitHub checks continue
**Next step:** finish material plans and site requests (M3.2, M3.3, with F046 and F059) on `m3/plans-requests`: **work in progress**, no pull request yet. See "Continue here"

## Continue here (stopped 2026-12-26)

**Done:** server, screens and tests for material plans and site requests; D116 to D120; guides, manual tests (all Not Tested) and other documents. Lint passes. `npm test`: 1078 passed, 1 failed, 2 skipped. Browser tests passed 30 of 30 before the switch-off run.

**Still to do, in this order:**

1. Guide line numbers: `npm run docs:check` reports 39 problems (M2: 1, M3: 22, M4: 15, master: 1). New walkthrough rows still have `:1` as a placeholder.
2. Switch-off checks. Caught: 1 to 7 (plan hold at submit; plan limit at submit; plan limit at create; plan given back on reject/cancel; plan given back on close; nothing reserved; reserve more than available). **Not run:** 8 reservation not released on close; 9 no budget check; 10 budget checks do not conflict; 11 approval without a budget; 12 commitments not counted; 13 estimate allowed for a known price; 14 estimate not required; 15 request approved by its preparer; 16 plan approved by its preparer; 17 inactive material not blocked; 18 project status not checked; 19 planned projects cannot plan; 20 site closes with open requests; 21 site closing and new requests do not conflict; 22 request prices sent to everyone; 23 budget figures sent to every reader; 24 repeat of approve not checked; 25 repeat of close not checked; 26 waste limit over 100 allowed; 27 material twice in a plan; 28 plan line twice in a request; 29 submitted request deleted; 30 submitted plan deleted; 31 request from an unapproved plan; 32 request read outside own places; 33 opening cost is not a price.
3. Two entries in `fixes/FIXES_NEEDED.md` have the ID F069: give the requisitions one a free ID and correct the references to it.
4. Update `AUTOMATED_TEST_RESULTS.md` with the real results.
5. Final checks: lint, `docs:check`, all tests, build, package audit, browser tests.
6. Only then: move F046 and F059 to `FIXED.md`, open the pull request, wait for the GitHub checks. Do not merge it.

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
| 2 Master data and one thin flow | In progress: users, materials, warehouses, projects, sites, suppliers and opening stock done; budgets done; material plans and site requests on a branch |
| 3 Request to purchase order | Not started |
| 4 Receive, issue and use | Not started |
| 5 Invoice, payment and corrections | Not started |
| 6 Complete the 26 groups | Not started |
| 7 Hardening and submission | Not started |
