# Requirements and scope

**Status: FINAL for the requirements stage, 2026-12-25.** Change it only through `DECISIONS.md`.
Topic owner for: features, stages, ownership, balance. Costing is in `08_MATERIAL_COSTING.md`. Document lines are in `09_DOCUMENT_LINES.md`.

## 1. The 26 CRUD groups

| ID | M1 Procurement | Stage |
|---|---|---|
| M1.1 | Suppliers | A |
| M1.2 | Purchase requisitions | A |
| M1.3 | Requests for quotation (RFQ) | A |
| M1.4 | Supplier quotations | A |
| M1.5 | Purchase orders | A |
| M1.6 | Supplier evaluations | B |

| ID | M2 Inventory | Stage |
|---|---|---|
| M2.1 | Materials | A |
| M2.2 | Warehouses, opening stock, reorder levels | A |
| M2.3 | Goods receipts (GRN) | A |
| M2.4 | Material issues and reservations | A |
| M2.5 | Warehouse transfers | B |
| M2.6 | Stock adjustments | B |
| M2.7 | Warehouse return receiving | A |

| ID | M3 Site | Stage |
|---|---|---|
| M3.1 | Projects, sites and phases | A |
| M3.2 | Material plans | A |
| M3.3 | Site material requests | A |
| M3.4 | Site receipts | A |
| M3.5 | Consumption | A |
| M3.6 | Waste | A |
| M3.7 | Site returns | A |

| ID | M4 Finance | Stage |
|---|---|---|
| M4.1 | Project budgets | A |
| M4.2 | Supplier invoices | A |
| M4.3 | Invoice disputes | B |
| M4.4 | Supplier payments | A |
| M4.5 | Material expenses | B |
| M4.6 | Budget revisions | B |

"CRUD" follows business rules: posted records are reversed, not edited or deleted (D10).

## 2. Unique business logic

| Member | Main logic | Supporting logic |
|---|---|---|
| M1 | Weighted supplier scoring | Supplier performance, on-time delivery, procurement approvals |
| M2 | Replenishment suggestions | Stock posting, reservation, transfers in transit, transit discrepancies |
| M3 | Planned against actual variance | Site balance, waste rate and alerts |
| M4 | Three-way invoice matching | Costing rules, budget and commitments, payables aging, loss decisions |

## 3. Stages

- **Stage A, core workflow:** site request to payment, with several materials, several sites, reservation, costing, budget check, matching and corrections.
- **Stage B, complete the 26 groups:** items marked B, plus adjustable score weights and dashboards.
- **Stage C, enhancements:** file uploads and extra reports. The first to move if time is short.

Stages A and B are both required. The database is designed for all three from the start.

## 4. Balance between members

Shared work is given to the members whose own module has less difficult logic.

| Area | M1 | M2 | M3 | M4 |
|---|---|---|---|---|
| CRUD groups | 6 | 7 | 7 | 6 |
| Business logic | Medium | High | Medium | High |
| Frontend | High: multi-line form, comparison screen | Medium | High: many site forms, layout | Medium |
| Backend | Medium | High | Medium | High |
| Integration | Medium | High | High | High |
| Security | High: login, permissions | Medium | Medium: site-level access | Medium |
| Testing | Medium | High: concurrency | Medium | High: money |
| **Shared work** | Login, sessions, users, permissions, audit log, uploads | Quantity helper, document numbers, seed data, exports | Layout, shared UI components, error handling | Transaction helper, money helper |

These are planning estimates. At every integration checkpoint, each member reports hours and unfinished work. If someone is far ahead or behind, move **shared work**, not modules.

Every member also delivers their own frontend, API, access rules, tests, documentation and viva notes.

## 5. Not included

AI, OCR, machine learning, full accounting (ledger, journals, tax), payroll, BOQ or scheduling engine, FIFO and batches, online payment, supplier portal, email, SMS or stored notifications.
