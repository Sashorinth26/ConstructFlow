# Scope review: which limits are really necessary?

> **Historical.** Do not build from this file. Current rules: `DECISIONS.md` and `design/`. Overview: `HANDOVER_PACKAGE.md`.

**Status: APPROVED by the user, 2026-12-25, with ten conditions.**
This file explains **why** the scope was chosen. The binding rules are now in `DECISIONS.md` and `design/00`, `08` and `09`. If they differ, those files win. Changed since approval: error handling moved to M3, the delivery charge comes through the invoice (D42), and value is stored by M4, not on M2's stock balance.
Requested by the user, who does not want useful features removed only because this is a university project.

## 1. Result

Most of the earlier limits are not justified. The features need ordinary JavaScript, MongoDB and school-level arithmetic.

| Feature | Earlier advice | New recommendation |
|---|---|---|
| Several materials per document | One only | **Keep in full** |
| Several sites per project | One only | **Keep in full** |
| Warehouse material value | Removed | **Keep**, weighted average cost |
| Material cost per project | Removed | **Keep** |
| Budget and purchase commitments | Partly | **Keep in full** |
| Safe saving across modules | Kept | **Keep**, unchanged |
| 26 CRUD groups | 23 | **Keep all 26** |
| Stock reservation | Optional | **Keep, simple version** |
| Budget by material category | One total | **Keep** |
| Construction phases with status | Names only | **Keep, simple version** |
| Adjustable score weights | Fixed | **Keep, controlled** |
| Discounts and delivery charges | Removed | **Keep, simple version** |
| File uploads | Optional | **Keep, built late** |
| Stored notifications | Optional | Stay limited (section 5) |

**For every feature here:** no AI, no machine learning, no training data, no advanced mathematics. All can be built with CRUD, JavaScript service classes, MongoDB references and shared helpers.

**What is still true:** each feature is manageable alone. The real risk is the total amount of work and connecting it. Section 7 controls that with build order, not by removing features.

## 2. The six features you asked about

### 2.1 Several materials per document

| Question | Answer |
|---|---|
| What makes it difficult? | Rows can be added and removed in forms. Each row has its own received, billed and remaining quantity |
| Where? | Mostly frontend forms. Some backend loops and integration |
| Advanced knowledge? | No. Arrays, loops and totals |
| Hard in a viva? | No. "An order has lines, like a shop bill" |
| Extra work for one member? | Shared by all. M1 builds the first form, the others reuse it |
| Ordinary tools enough? | Yes. A `lines` list inside each document |
| Value lost if removed | A supplier delivering cement, steel and sand would need three orders, three receipts and three invoices. Real companies would not accept this |
| Practical approach | See the rules below |

- Applies to: site request, requisition, RFQ, quotation, purchase order, goods receipt, material issue, site receipt, invoice.
- Consumption, waste, returns, transfers and adjustments stay one material per record, because that is how they happen.
- One supplier per purchase order. Every supplier must quote **all** lines of the RFQ, so totals can be compared fairly.
- The score uses the total price instead of the unit price. With one material the result is still 98.7 / 84.7 / 78.9.
- Statuses belong to the whole document. Remaining quantity belongs to each line.
- If one line fails when posting, nothing is saved.
- Maximum 20 lines per document.

### 2.2 Several sites under a project

| Question | Answer |
|---|---|
| What makes it difficult? | One more level. Stock, requests and access must point to a site, and reports add sites into a project |
| Where? | Database and access checks |
| Advanced knowledge? | No. A one-to-many relationship |
| Hard in a viva? | No. "One project has many sites" |
| Extra work for one member? | A little for M3. Included in the existing "Projects and sites" group |
| Ordinary tools enough? | Yes. A `sites` collection with `projectId` |
| Value lost if removed | A housing project with Blocks A, B and C could not see which block wastes material |
| Practical approach | See the rules below |

- Every project has at least one site.
- Plans, requests, receipts, use, waste, returns and stock belong to a **site**. Budgets, orders and invoices belong to a **project**.
- Site staff are assigned to sites. Project managers are assigned to projects and see all their sites.
- This is much cheaper to include now than to add later.

### 2.3 Warehouse material value

| Question | Answer |
|---|---|
| What makes it difficult? | The same material is bought at different prices, so stock needs one fair price. Corrections need care |
| Where? | Calculations and backend logic |
| Advanced knowledge? | No. Total value / total quantity |
| Hard in a viva? | Medium. One clear example explains it |
| Extra work for one member? | It would overload M2, so **M4 owns the costing service** and M2 calls it. It fits "Cost Management" |
| Ordinary tools enough? | Yes. Each stock balance stores quantity and value |
| Value lost if removed | The owner cannot know how much money is sitting in the warehouse |
| Practical approach | Weighted average cost, below |

- Goods receipt: add quantity and add quantity x order price.
- Anything leaving: take out quantity x average cost.
- When the last unit leaves, take out all remaining value, so no cents are left behind.
- Opening stock needs a unit cost.
- **Hardest detail:** reversing a goods receipt. If nothing of that material has left the warehouse since, remove the original value. Otherwise remove the current average value and show the difference on the correction.

Not included: FIFO, batches, serial numbers, accounting journals.

### 2.4 Material cost per project

| Question | Answer |
|---|---|
| What makes it difficult? | The cost must travel with the material: warehouse, site, use, waste, return |
| Where? | Calculations and integration between M2, M3 and M4 |
| Advanced knowledge? | No |
| Hard in a viva? | Medium. "The cost follows the bag" |
| Extra work for one member? | M4 owns the calculation. M2 and M3 call it when posting |
| Ordinary tools enough? | Yes. The same costing service |
| Value lost if removed | The main scenario would report LKR 230,400 when the real material cost was LKR 363,280 |
| Practical approach | See the example below |

Example, using the main scenario and an existing stock price of LKR 1,900:

| Step | Quantity | Value (LKR) |
|---|---|---|
| Already in warehouse | 80 at 1,900 | 152,000 |
| Bought | 120 at 1,920 | 230,400 |
| Average price | 200 bags | 1,912 each |
| Delivered to site | 200 | 382,400 |
| Used | 185 | 353,720 |
| Wasted | 5 | 9,560 |
| Returned to warehouse | 10 | 19,120 |
| **Project material cost** (used + wasted) | 190 | **363,280** |

- Project material cost = delivered value - returned value = used + wasted + still on site.
- The company can now see that waste cost LKR 9,560, not only "5 bags".
- Material lost between warehouse and site is shown as a separate company loss, not a project cost.
- Invoices and payments show what is **owed to suppliers**. They are never added to project cost.

### 2.5 Project budget and purchase commitments

| Question | Answer |
|---|---|
| What makes it difficult? | The same money must not be counted twice: once when ordered and again when delivered |
| Where? | Calculations and integration |
| Advanced knowledge? | No. Subtraction, with one clear rule |
| Hard in a viva? | Medium. "Every bag is either not delivered yet or delivered, never both" |
| Extra work for one member? | M4, as their second main feature |
| Ordinary tools enough? | Yes. Calculated from existing records |
| Value lost if removed | Managers discover overspending only after ordering |
| Practical approach | See the rule below |

```text
available = approved budget
          - project material cost (delivered - returned)
          - approved material expenses
          - commitments (approved but not yet delivered quantity x expected price)
```

- Expected price is the latest purchase price. When the order is issued, it becomes the order price.
- Checked when a site request is approved and again when the order is issued.
- Over budget: blocked until the finance manager approves with a reason.
- Cancelled or closed quantities stop counting.
- Stock bought to refill the warehouse affects no project until it is delivered to a site.
- Open purchase orders are also shown as their own figure.

With a budget of LKR 1,000,000: after the order, 616,000 is available. After delivery 617,600. After the return 636,720.

### 2.6 Safe saving across modules

| Question | Answer |
|---|---|
| What makes it difficult? | Several records must all be saved, or none. Two people may act at the same moment |
| Where? | Backend and database |
| Advanced knowledge? | Intermediate backend knowledge |
| Hard in a viva? | The hardest topic here, but one bank-transfer example explains it |
| Extra work for one member? | M4 writes the shared helper once. The others follow the same six steps |
| Ordinary tools enough? | Yes. Built into MongoDB and Mongoose, with a replica set |
| Value lost if removed | Wrong stock and wrong money. Users stop trusting the system |
| Practical approach | The accepted D29 pattern. No change |

## 3. The original 26 CRUD groups

The three groups left out were:

| Group | Difficulty | Where | Viva | Value lost if removed | Practical approach |
|---|---|---|---|---|---|
| Supplier evaluations (M1) | Low | Ordinary CRUD | Easy | Quality rating is only an opinion | The rating becomes the average of finalized evaluations. This also stops anyone changing a rating by hand (D34) |
| Warehouse transfers (M2) | Medium | Backend, stock in transit | Easy | Company buys material it already has elsewhere | Reuses the issue and receipt logic: dispatch, then receive |
| Material expenses (M4) | Low | Ordinary CRUD | Easy | Transport and unloading costs are missing from project cost | Approved expense adds to project cost. Linked to an order when it is a delivery charge |

**Recommendation: keep all 26.** This gives M1 6, M2 7, M3 7, M4 6, as in your original allocation.

## 4. Other limits reconsidered

| Feature | What is difficult | Where | Viva | Member | Value lost if removed | Practical approach |
|---|---|---|---|---|---|---|
| Stock reservation | Holding stock without moving it | Backend | Easy | M2, small | Another site can take the 80 bags already promised | One `reserved` number on the stock balance. Reserve for an approved request, use on dispatch, release on cancel. Available = on hand - reserved |
| Budget by category | Totals per category | Calculation | Easy | M4, small | Cannot see that steel is over budget | Amounts per material category. Blocking uses the total, the report shows each category |
| Phases | Another small list | Frontend | Easy | M3, small | No progress by stage | A list on each site: name, status, progress entered by staff. No scheduling |
| Adjustable weights | Preventing unfair changes | Security | Easy | M1, small | Urgent orders cannot favour delivery speed | Procurement manager sets weights on the RFQ, total 100. Locked when the first quotation is recorded. Default 50/30/20 |
| Discounts, delivery charges | Matching and sharing charges across materials | Calculation, integration | Easy | M1 and M4, small | Unfair price comparison | Line discount gives a net unit price, used everywhere. Delivery charge counts in the score and is later recorded as an expense, up to the ordered amount |
| File uploads | Unsafe files | Security | Medium | M1, medium | No proof of quotation or invoice | One shared upload service. PDF, JPG and PNG, 5 MB, private storage, permission to download |

None needs AI, training data or advanced mathematics.

## 5. What should stay limited

| Item | Reason | Business value kept by |
|---|---|---|
| Stored notifications, email, SMS | Needs events in every module for little extra value | "Waiting for my approval" list |
| One supplier per order | Splitting an order makes scoring and matching much harder | Create two orders |
| One site confirmation per dispatch | Several partial confirmations add many states | Missing quantity is recorded and sent again |
| FIFO, batches, accounting journals | Real accounting complexity | Weighted average |
| Tax engine, payroll, BOQ, AI, OCR, forecasting, supplier portal, online payment | Excluded in your original plan | Not needed for the workflow |

## 6. Balance between members

| | M1 Procurement | M2 Inventory | M3 Site | M4 Finance |
|---|---|---|---|---|
| CRUD groups | 6 | 7 | 7 | 6 |
| Main logic | Weighted scoring, supplier performance | Replenishment, reservation | Site balance, variance, waste alerts | Three-way matching, costing and budget |
| Shared work | Login, permissions, audit log, uploads | Quantity helper, document numbers | Layout, shared components, exports | Transaction helper, money helper, error handling |
| Hardest topic | Fair comparison and approvals | Stock movements | Connecting plan to real use | Cost and matching |

M2 and M4 remain slightly harder. M1 and M3 carry the larger shared work to compensate. Real effort is compared after each phase.

## 7. How to keep it manageable

All features stay in the plan. They are built in this order:

- **Stage A, the working system:** the full flow from site request to payment, with several materials, several sites, reservation, costing, budget check, matching and safe saving. These shape the database, so they come first.
- **Stage B, complete the 26 groups:** supplier evaluations, transfers, expenses, budget revisions, invoice disputes, stock adjustments, adjustable weights.
- **Stage C:** file uploads and extra reports.

Stage B and C are planned work, not "optional". If Stage A is not working by about week 8 of 12, the team decides together what to move, starting with Stage C. The database is designed for everything from the beginning, so nothing must be rebuilt.

## 8. Decisions that would change

| Decision | Change if approved |
|---|---|
| D02 | 26 CRUD groups instead of 23, built in stages |
| D06 | Budget by project **and** material category |
| D13 | Refill stock adds project cost when delivered to a site, not never |
| D15 | Opening stock also needs a unit cost |
| D16 | Simple reservation is included |
| D17 | Uses the budget rule in 2.5 |
| D19 | Several materials per document |
| D20 | Shared work as in section 6 |
| D25 | Weights adjustable under control |
| D26 | Discount and delivery charge included |
| D27 | Uploads included in Stage C |
| D30 | Several sites per project |
| D34 | Rating comes from evaluations |
| D38 | Solved. Warehouse stock now adds project cost |

The conditions on D10, D14 and D29 stay. D10 gains the costing rule in 2.3.

## 9. How the calculations were checked

A small planning test, not application code, ran 300 random histories of 400 movements each: receipts, dispatches, losses, use, returns and transfers. Every time, money in equalled money accounted for. No balance went negative, and no value stayed on empty stock. Reversals were not part of this test and need their own tests during development.
