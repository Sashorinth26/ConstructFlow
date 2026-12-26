# Development plan

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** No coding before "Coding allowed: YES".
Hours come from `11_IMPLEMENTATION_BREAKDOWN.md` and are **estimates**. The 12 weeks are provisional until the deadline is confirmed.
The rules D59 to D65 came later. They need about 10 more hours for the team by estimate, not yet in the tables below. Compare at IC1.

## 1. How we keep the full scope manageable

| Method | What it means |
|---|---|
| Foundation first | Login, errors, transactions and helpers exist before any business screen |
| One pattern, used many times | The first finished CRUD group of each kind becomes the example for the others |
| Server first, thin | Weeks 3 and 4: the simplest version of the **whole** flow. Details follow |
| Contracts and fakes | Nobody waits for another member |
| Early checkpoints | All modules work together from week 2, not week 10 |
| Guides with every feature | Learning happens during the work, not before the viva |

## 2. Shared foundation, weeks 1 and 2

| Step | Builds | Owner | Needs | Done when |
|---|---|---|---|---|
| F1 | Repository, folders, workspaces, lint, module borders, pull request rules, `.claude/rules/`, `.gitignore` with `.env`, `CLAUDE.local.md` and `handover/` | M1 | | An empty pull request passes the checks. T-A03 and T-S05 fail when a border is crossed |
| F2 | Docker database as replica set | M2 | F1 | All four laptops can start it |
| F3 | Settings check, server start, refusal without transactions | M4 | F1, F2 | T-A01 passes |
| F4 | Error classes, error handler, request ID, validation | M3 | F1 | Every error has the same shape |
| F5 | `TransactionRunner`, test database | M4 | F3 | A forced error saves nothing. A repeated transaction counts once |
| F6 | `Quantity` | M2 | F1 | 1.5 bags refused, 1.5 m³ accepted, no decimals inside |
| F7 | `Money` | M4 | F1 | Rounding tests T-N01 to T-N06 for the helper |
| F8 | Users, login, sessions, CSRF, login limit | M1 | F3, F4 | Login, logout and lock work. The setup command creates the first administrator. T-G16, T-G17 |
| F9 | Permission and scope check | M1 | F8 | Wrong role 403, wrong place 404. A route without a permission does not start |
| F10 | Audit log: success inside, refusal outside the transaction | M1 | F5 | T-A05 |
| F11 | Document numbers | M2 | F5 | Two at once never get the same number |
| F12 | Repeat protection (`Idempotency-Key`) | M4 | F5, F8 | T-D01, T-D02 with a test record |
| F13 | Website shell: theme, layout, menu, login page | M3, login page M1 | F1, F8 | A user logs in and sees only permitted menu items |
| F14 | Two shared helpers: `crudRoutes` and `statusChange` (D55 S7) | M3, M1 | F9, F10 | T-S06, T-S07. All four members reviewed them and can explain them (D69: the user, for now) |
| F15 | Service comments, fakes and contract tests for each module | Each member | F5 | Every method in `05_API_CONTRACT.md`, section 5, needed for IC2 has a fake |
| F16 | `docs:check` and "Install and run" in the master guide. Every member clones the repository or downloads the ZIP and runs the system on their own laptop. The setup guide is completed after the whole system is finished, and tested on a second laptop before the members use it | M1, M2 | F1, F2 | A member installs the project using only the guide |

**Order:** F1 to F4 in the first three days. Then F5 to F9. Then the rest at the same time.
**Together:** all four members read and explain F5, F9 and F10. Everybody uses them, and examiners may ask anyone.

## 3. Order inside every CRUD group

1. Agree the contract, if another module is involved
2. Input rules and statuses in `shared/`
3. Model with limits and indexes
4. Calculation with unit tests
5. Record service with contract tests
6. Action service with transaction and audit
7. Route and controller with API tests: success, wrong role, wrong place, wrong status
8. Screen with loading, empty, error, "not allowed" and, where it applies, "returned"
9. Guide: section, state and walkthrough
10. Review by another member, merge (D69: own review and required checks)

## 4. Sequence of each member

Work from top to bottom. **When you finish early, start the next checkpoint's work.** The hours are not spread evenly.

### M1 Procurement

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Repository, folders, checks and pull request rules | IC1 | 6 |
| 2 | Contracts and fakes for SupplierRecords, RequisitionRecords, OrderRecords | IC1 | 6 |
| 3 | Login, sessions, permission check, scope check | IC1 | 18 |
| 4 | Audit log | IC1 | 5 |
| 5 | Suppliers: server | IC2 | 5 |
| 6 | OrderRecords with quantity limits | IC2 | 8 |
| 7 | Requisition, RFQ, quotation and order: simplest server version | IC2 | 14 |
| 8 | Supplier scoring and comparison screen | IC3 | 12 |
| 9 | Requisition to order: complete rules, several materials | IC3 | 23 |
| 10 | Line items editor | IC5 | 8 |
| 11 | User and audit log screens | IC5 | 10 |
| 12 | Screens: suppliers, requisitions, RFQs, quotations, orders | IC5 | 30 |
| 13 | Supplier evaluations | IC6 | 8 |
| 14 | Supplier performance and rating | IC6 | 5 |
| 15 | Procurement dashboard | IC6 | 8 |
| 16 | File uploads (Stage C, only if IC6 passed) | Week 12 | 8 |
| 17 | Finish guide and practise viva | Week 12 | 10 |
| | Meetings, integration and reviews, every week | | 16 |
| | **Total** | | **200** |

### M2 Inventory

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Docker database, quantity helper, document numbers, first demo data | IC1 | 12 |
| 2 | Contracts and fakes for MaterialRecords, StockRecords, TransitRecords | IC1 | 6 |
| 3 | Materials and warehouses: server | IC2 | 13 |
| 4 | StockRecords, reservation, movements | IC2 | 16 |
| 5 | Goods receipt and issue: simplest server version | IC2 | 16 |
| 6 | Demo data for the main scenario | IC3 | 6 |
| 7 | Screens: materials, warehouses, stock | IC3 | 9 |
| 8 | Goods receipt and issue: complete rules, several materials, reversal | IC4 | 10 |
| 9 | Return receipts: server | IC4 | 8 |
| 10 | Missing deliveries and replacements: server | IC4 | 7 |
| 11 | Replenishment: calculation | IC4 | 5 |
| 12 | Screens: goods receipts, issues, returns, missing deliveries, replenishment | IC5 | 30 |
| 13 | Warehouse transfers | IC6 | 14 |
| 14 | Stock adjustments | IC6 | 8 |
| 15 | PDF and CSV exports | IC6 | 8 |
| 16 | Inventory dashboard | IC6 | 8 |
| 17 | Finish guide and practise viva | Week 12 | 10 |
| | Meetings, integration and reviews, every week | | 16 |
| | **Total** | | **202** |

### M3 Site

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Error classes, error handler, validation, common routes | IC1 | 10 |
| 2 | Website shell: layout, theme, menu | IC1 | 8 |
| 3 | Contracts and fakes for ProjectRecords, RequestRecords, SiteStockRecords, SiteReturnRecords | IC1 | 6 |
| 4 | Projects and sites: server | IC2 | 8 |
| 5 | RequestRecords and SiteStockRecords | IC2 | 12 |
| 6 | Plan, request and site receipt: simplest server version | IC2 | 17 |
| 7 | Shared screen components | IC3 | 22 |
| 8 | Plans and requests: complete rules, several materials | IC3 | 12 |
| 9 | Site receipt, use, waste and return: complete rules and reversal | IC4 | 21 |
| 10 | Variance and waste rate: calculation | IC4 | 5 |
| 11 | Screens: projects, plans, requests, deliveries, use | IC5 | 27 |
| 12 | Overview, my approvals, profile, mobile layout | IC5 | 4 |
| 13 | Screens: waste, returns, variance | IC6 | 12 |
| 14 | Plan revisions | IC6 | 4 |
| 15 | Site dashboard | IC6 | 8 |
| 16 | Finish guide and practise viva | Week 12 | 10 |
| | Meetings, integration and reviews, every week | | 16 |
| | **Total** | | **202** |

### M4 Finance

| No | Task | Ready for | Hours |
|---|---|---|---|
| 1 | Transaction helper, repeat protection, money helper | IC1 | 12 |
| 2 | Server start, connection of services, test database | IC1 | 8 |
| 3 | Contracts and fakes for CostingService, BudgetRecords | IC1 | 6 |
| 4 | CostingService: average cost | IC2 | 16 |
| 5 | Budget, invoice and payment: simplest server version | IC2 | 16 |
| 6 | Budget check, commitments, overrides | IC3 | 14 |
| 7 | Reconciliation check | IC2 | 4 |
| 8 | Costing: reversals, losses, returns | IC4 | 8 |
| 9 | Three-way matching, several materials | IC4 | 10 |
| 10 | Invoices, payments and delivery charges: complete rules and reversal | IC5 | 14 |
| 11 | Screens: budgets, invoices, matching, payments | IC5 | 21 |
| 12 | Payables aging, project cost and stock value | IC5 | 7 |
| 13 | Invoice disputes | IC6 | 8 |
| 14 | Material expenses | IC6 | 4 |
| 15 | Budget revisions | IC6 | 8 |
| 16 | Finance dashboard | IC6 | 8 |
| 17 | Finish guide and practise viva | Week 12 | 10 |
| | Meetings, integration and reviews, every week | | 16 |
| | **Total** | | **190** |

**Binding rule for closing a site (D97).** Each task below is **not done** until its check refuses to close a site (`HAS_DEPENDENT_RECORDS`, with the records named) and a test proves it (T-G07 to T-G09). Until all five exist, closing a site is only partly checked.

| Feature (task) | Its check, added to its definition of done | Fix |
|---|---|---|
| Site stock and site receipts (M3 task 6 and 9) | The site still holds material | F058 |
| Site requests (M3 task 6 and 8) | A request of the site is not delivered, closed or cancelled | F059 |
| Material issues (M2 tasks 5 and 8) | A delivery to the site is on the way | F060 |
| Missing deliveries (M2 task 10) | A missing quantity of the site has no decision | F061 |
| Site returns and return receipts (M3 task 9, M2 task 9) | A return of the site is not yet received by the warehouse | F062 |

**Dependencies to watch**

| Who waits | For what | Until it is ready |
|---|---|---|
| Everybody's screens | M3's shared components (week 5) | Server work first |
| M2, M3 | M4's `CostingService` | Fake, until week 4 |
| M1, M3 | M4's budget check | Fake, until week 4. Complete rules by IC3 |
| M2 | M1's `OrderRecords` | Fake, until week 4 |
| M1's forms with lines, M3's request form | `LineItemsEditor` (M1) | M1 builds it first after IC3 |
| M4's delivery charge | Expense model, already needed for IC5 | M4 builds the model with invoices. The expense screens follow in IC6 |

## 5. Is the calendar possible?

Average hours a week that each member needs, from week 1 until each checkpoint:

| Checkpoint | End of week | M1 | M2 | M3 | M4 |
|---|---|---|---|---|---|
| IC1 | 2 | 19 | 10 | 13 | 14 |
| IC2 | 4 | 17 | 17 | 17 | 16 |
| IC3 | 5 | 21 | 17 | 20 | 17 |
| IC4 | 6 | 18 | 19 | 22 | 17 |
| IC5 | 8 | 19 | 19 | 20 | 18 |
| IC6 | 10 | 18 | 19 | 19 | 18 |
| Submission | 12 | 17 | 17 | 17 | 16 |

**Honest result:** the whole project needs about 17 hours a week, but keeping the early checkpoints needs up to **22 hours a week in the first half**. In return, weeks 11 and 12 are lighter and stay free for problems.

**Plan B, if a checkpoint is missed:** move IC3 to week 6, IC4 to 7, IC5 to 9 and IC6 to 11. The highest need falls to 19 hours, but only one week remains for hardening. Use it once. If it is not enough, move Stage C first, then discuss the deadline. Never skip tests, security or guides.

**Change to the earlier plan:** M3 has no Stage B group, so M3 had too much work before IC5 and little after it. M3's screens for waste, returns and variance, and plan revisions, are now ready for IC6. Their server side stays in IC4, except plan revisions.

## 6. Integration and testing checkpoints

A checkpoint is passed when **all** rows are true. One failed row means: stop new features and fix it.

| | Must work together | Tests | Demonstrated by |
|---|---|---|---|
| **IC1**, week 2 | Login. One test action through all four modules. Forced error leaves nothing | T-A01 to T-A05, T-G16, T-G17, T-D01, T-D02 with test records | M4 |
| **IC2**, week 4 | One material from request to payment through the API, real services only. Fakes and `server/dev` removed | T-E03, T-A06, T-X01, main numbers of T-E01 | M2 |
| **IC3**, week 5 | Several materials from request to order. Scoring. Budget blocks | T-L01 (order part), T-L03 to T-L05, T-C05, T-C07, T-C10, T-S01 to T-S04, T-S10, T-S11, T-G23, T-G25 | M1 |
| **IC4**, week 6 | Receive, send, confirm, use, waste, return, with cost, losses and reversals | T-R01, T-R02, T-R06 to T-R11, T-C01, T-C02, T-C08, T-C09, T-X01 to T-X05, T-X08 to T-X10, T-S12, T-S13, T-G01 to T-G10, T-G13 to T-G15, T-G21, T-N01, T-N03 to T-N06 | M3 |
| **IC5**, week 8 | Stage A with screens, except the M3 screens named in section 5. Invoices, payments, corrections | All tests in sections 2 to 8, T-L02, T-L06, T-S08, T-S09, T-G18 to T-G20, T-G22, T-G24, T-E01, T-E02 | M4 |
| **IC6**, week 10 | All 26 CRUD groups, dashboards, exports | T-E03 to T-E05, T-G11, T-G12, transfers, disputes, expenses, exports with permissions | All |
| **Submission**, week 12 | Security checklist, backup and restore, full demonstration, practice vivas | Everything again on a fresh installation | All |

**The same routine at every checkpoint, about two hours:**

1. Fresh copy of `main`, fresh database, demo data
2. Run all tests and write down the real results
3. Show the flow. Each member shows one refused action
4. Run the reconciliation check
5. Run `docs:check`. Compare each changed guide section with the code
6. Each member explains one feature of **another** member
7. Compare real hours with the estimate and update `11_IMPLEMENTATION_BREAKDOWN.md`
8. Update `PROJECT_STATUS.md`, tag `main`

**Every week:** one 30-minute integration check of the complete flow.
**Every pull request:** lint, module borders, tests of the changed module, contract tests, build, secret scan, guides.
