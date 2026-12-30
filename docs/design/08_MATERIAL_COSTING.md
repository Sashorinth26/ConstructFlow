# Material costing and the M2-M4 contract

**Status: FINAL for the requirements stage, 2026-12-25.** Includes the user's five clarifications. Change it only through `DECISIONS.md`.

## 1. The idea

**M2 and M3 count materials. M4 counts their money.**

A material always has exactly one location. Its value is always in the same location. Value only **moves**. It is never created twice.

## 2. Who owns what

| | M2 Inventory | M3 Site | M4 Finance | M1 Procurement |
|---|---|---|---|---|
| Owns | Warehouse quantity, reservations, stock movements | Site quantity, use, waste | Value of all stock, costing rules, project cost, reports | Order price |
| May do | Change warehouse quantity | Change site quantity | Change value | Set price before the order is issued |
| Must never do | Calculate an average or a cost | Calculate a cost | Change any quantity of stock | Change a price after issue |

M4 stores values in its own two collections:

- `materialCostBalances`: location, material, quantity, value
- `costEntries`: every movement of value. Added to, never edited

M4 keeps its own copy of the quantity because the average needs it. It must always equal the M2 or M3 quantity. A reconciliation check proves this (section 11).

## 3. The contract

M2 and M3 call one M4 service, inside their own open transaction:

```text
costingService.record(event, session)

event:
  type            one of the events in section 4
  sourceType      for example GRN
  sourceId        the document
  sourceLineId    the line in that document
  materialId
  quantity        whole thousandths, already checked by M2 or M3
  from, to        locations
  projectId       only when a site is involved
  accepted, missing  only when a delivery is confirmed
  orderLineId     only for a goods receipt: where M4 reads the price
  unitCostCents   only for opening stock (D83)
```

Rules:

1. The caller sends **no price and no value**. For a goods receipt, M4 reads the order price from M1's service. **The one exception is opening stock (D83):** its unit cost is typed by the warehouse manager (D15) and exists nowhere else, so the event carries `unitCostCents`. Any other event with a price is refused.

The event types IC2 needs are `OPENING_STOCK`, `GOODS_RECEIPT`, `ISSUE_SENT` and `SITE_RECEIPT`. A place is `{ type, id }` with type `OPENING`, `SUPPLIER`, `WAREHOUSE`, `IN_TRANSIT` (id: the issue line) or `SITE` (D82).
2. The caller changes its quantity first. If that fails, costing is never called.
3. Quantity, value, document and audit entry are saved in **one transaction**. If costing fails, everything is cancelled.
4. `sourceType + sourceId + sourceLineId + type` is unique in the database. The same event can never be costed twice.
5. A reversal sends the **source document** `{ sourceType, sourceId, sourceLineId }` (D107, as `05_API_CONTRACT.md`). M4 finds the original entry and decides the value to take back.
6. Until M4's real service is ready, M2 and M3 use an agreed fake version with the same inputs and outputs.

## 4. The full lifecycle

| Step | Owner | Value moves from | To | Project cost |
|---|---|---|---|---|
| Opening stock | M2 | Opening | Warehouse | No |
| Goods receipt, accepted quantity | M2 | Supplier | Warehouse | No |
| Goods receipt, rejected quantity | M2 | Nothing moves | | No |
| Transfer sent | M2 | Warehouse A | In transit | No |
| Transfer received | M2 | In transit | Warehouse B | No |
| Issue sent to site | M2 | Warehouse | In transit | No |
| **Site receipt confirmed** | M3 | In transit | Site | **Yes, charged here once** |
| Missing or damaged on the way (D11) | M3 reports | Stays in transit until a decision | | No |
| Loss authorized (section 5) | M2 | In transit | Company loss | No |
| Found and brought back | M2 | In transit | Warehouse | No |
| Productive use | M3 | Site | Used | Already charged |
| Waste | M3 | Site | Wasted | Already charged |
| Return sent | M3 | Site | Return in transit | Still charged |
| **Return accepted by warehouse** | M2 | Return in transit | Warehouse | **Reduced here** |
| Return damaged or missing (D12, D41) | M2 | Return in transit | Return loss | Still charged |
| Count difference | M2 | Warehouse or adjustment | Adjustment or warehouse | No |
| Supplier invoice, payment | M4 | **Nothing moves** | | No |

```text
project material cost = on site + return in transit + used + wasted + return loss
```

This always equals: value received by the project's sites - value accepted back by the warehouse.

## 5. Material lost on the way (D11)

One rule: **a missing quantity stays "in transit" until someone decides.** It is never in two places.

1. The site confirms what arrived and reports the missing or damaged quantity. A reason is required.
2. The system creates a **transit discrepancy**: dispatch line, material, quantity, value at dispatch cost, reason, reporter and time.
3. The finance manager makes one decision, with a note. The person who dispatched or received it cannot decide.

| Decision | Quantity | Value |
|---|---|---|
| **Loss authorized** | Leaves transit | Moves to company loss. Not a project cost |
| **Found, back in warehouse** | Returns to warehouse stock, after the warehouse manager confirms it | Returns at its original value |

**Replacement dispatch**

- Allowed only after the decision. Until then, the request still counts the missing quantity as dispatched.
- It is a **new** issue with its own number, stock movement and cost entry. The old dispatch is never sent again or edited.
- Limit: dispatched - lost - brought back + reserved can never be more than the requested quantity of the approved request (D65). So a second replacement for the same loss is refused.
- Only the replacement that arrives becomes project cost. The lost material is a company loss. The project never pays twice.

The same steps apply to warehouse transfers. Discrepancies belong to M2 (issues and transfers). They are not an extra CRUD group.

## 6. Delivery charges (D42)

**Decision: a separate material expense. Never part of the material's value.**

| Moment | What happens |
|---|---|
| Order issued for a project | The charge is a commitment |
| Supplier invoice approved | The charge becomes an expense **once**, and part of what is owed to the supplier. The commitment ends |
| Invoice paid | Only the debt falls. No new cost |
| Invoice voided | The expense is reversed and the commitment returns |

- One expense per invoice, enforced by a unique key. Several invoices together cannot pass the ordered charge.
- Nobody can type a manual expense for a purchase order's delivery charge. Manual expenses are for other costs, such as a hired lorry between warehouse and site.
- For refill orders, it is a general company expense, not a project expense.
- **The charge always belongs to the project written on the order** (D63), also when the site request was closed before the goods arrived. The order was made for this project, and its budget was checked for it. The project on an order never changes.
- **Only the charge, never the goods.** Goods of a closed request become free company stock. They cost the first project nothing. If another project receives them later, that project pays their average material cost, and not the delivery charge.
- **Its commitment ends** when the order is cancelled, or when nothing more can be billed: nothing is outstanding and everything accepted is billed. This is calculated, not saved, so voiding an invoice brings it back correctly.

**Why not include it in the material value?** It would have to be divided between materials and between partial deliveries, and the invoice often arrives after the material is used. A separate expense is exact and easy to explain. The limit to state honestly: the average material price does not include transport.

## 7. The money figures

Each figure has one meaning, one owner and one source. All are calculated by M4.

| Figure | Meaning | Increases when | Is it a project cost? |
|---|---|---|---|
| **Allocated material cost** | Value delivered to the project's sites | Site receipt confirmed | Yes, before returns |
| **Usable return value** | Value accepted back by the warehouse | Return received in good condition | Reduces it |
| **Net material cost** | Allocated - usable returns | | **Yes. This is the project's material cost** |
| Consumption cost | Part of net cost used in work | Use recorded | A part, not extra |
| Waste cost | Part of net cost wasted | Waste recorded | A part, not extra |
| Return loss | Part of net cost damaged or missing on return | Return receipt | A part, not extra |
| On site, return in transit | Part of net cost not used yet | | A part, not extra |
| **Material expenses** | Delivery and other approved costs | Expense approved | **Yes, added to net cost** |
| Company loss | Lost on the way to a site or between warehouses | Loss authorized | No |
| Warehouse value | Stock not yet given to a project | Goods receipt | No |
| **Supplier liability** | Approved invoices - payments | Invoice approved | No, it is debt |
| **Payments** | Money paid | Payment posted | No, it reduces debt |
| Commitment | Approved but not delivered | Request approved, order issued | Not yet. Used only for the budget |

```text
net material cost  = allocated - usable returns
                   = on site + return in transit + consumption + waste + return loss
project total cost = net material cost + material expenses
supplier liability = approved invoices - payments
```

Never add figures from different groups, for example net material cost + invoices.

**Usable returns:** value leaves the site at the site's average cost and reduces the **same project** when the warehouse accepts it. Damaged or missing returns stay in that project's cost as return loss (D12, D41), with a reason.

## 8. Preventing double cost

| Risk | Prevention |
|---|---|
| Cost at purchase and again at delivery | A purchase goes into warehouse value, never directly to a project |
| Cost at delivery and again at use | Use and waste only change the **type** of cost |
| Cost at invoice or payment | Invoices and payments create supplier debt only. They create no material cost entries |
| Same button pressed twice | Unique event key |
| Lost material charged with its replacement | Loss goes to the company. Only the replacement reaches the project |
| Same goods counted as commitment and cost | A quantity stops being a commitment in the same transaction that charges it |
| Delivery charge recorded twice (D42) | Created only by the approved invoice, once per invoice. A manual expense cannot be linked to an order's delivery charge |

## 9. Calculation rules

- **Average:** value taken out = balance value x quantity / balance quantity, rounded half up to a cent.
- **Last unit:** taking everything takes all remaining value. No cents are left on empty stock.
- **Partial goods receipts:** value = round(price x total accepted so far) - value already recorded. Rounding each delivery separately loses cents: 8 deliveries of 0.125 at LKR 100.03 give 100.00 instead of 100.03.
- **Partial invoices:** the same rule, so receipts and invoices end at the same total.
- **Split deliveries:** calculate the missing part, and give the rest to the accepted part. The two always add up.
- **Transfers:** value arrives exactly as it left.
- **Count surplus:** uses the current average. If stock is empty, uses the last known unit cost.
- **Price:** always the net order price. An invoice must match it, so no price difference can appear later.
- Delivery charges are **never** part of the stock average (section 6).

## 10. Authorized corrections

D10 applies: a linked reversal, a reason, a permitted approver, only once.

| Reversed record | Value taken back | Refused when |
|---|---|---|
| Goods receipt | Original value if none of that material has left the warehouse since. Otherwise the current average, and the difference is shown as **purchase correction difference** | Remaining accepted would be below billed, or not enough unreserved stock |
| Issue or transfer sent | Original value | Already confirmed at the destination |
| Site receipt | Goes back to "in transit", using the same rule as a goods receipt | Site no longer holds the quantity, or its missing quantity already has a decision |
| Authorized loss | Original value goes back to "in transit". The missing record returns to its state before the decision: found only if a warehouse manager had confirmed the goods, otherwise open (D167) | Already reversed, or the goods were meanwhile replaced, reserved, bought or planned again |
| Use or waste | Original value goes back to the site | Already reversed |
| Return sent | Original value | Warehouse already received it |
| Return or transfer received | Same rule as a goods receipt | Not enough unreserved stock |
| Count adjustment | Not reversed. Do a new count | |

The correction difference is a company figure. It never changes a project's cost.

## 11. Reconciliation check

Runs after every integration test, and on demand for the finance manager:

1. M4 quantity = M2 or M3 quantity, for every location and material
2. Total value in = total value in all locations
3. No location has zero quantity with value left, or a negative number
4. Value in transit = deliveries still unconfirmed + missing quantities still without a decision

## 12. Example

Existing 80 bags at 1,900. Buy 120 at 1,920.

| After | Warehouse | Site | Used | Wasted | Project cost |
|---|---|---|---|---|---|
| Goods receipt | 382,400 | 0 | 0 | 0 | 0 |
| Site receipt, 200 bags | 0 | 382,400 | 0 | 0 | 382,400 |
| 185 used | 0 | 28,680 | 353,720 | 0 | 382,400 |
| 5 wasted | 0 | 19,120 | 353,720 | 9,560 | 382,400 |
| 10 returned | 19,120 | 0 | 353,720 | 9,560 | **363,280** |

The supplier invoice is LKR 230,400. That is debt to the supplier, not project cost.

## 13. Budget and commitments (M4)

```text
available = approved budget
          - project material cost
          - approved material expenses
          - commitments

commitments = approved, not yet received at site, not closed quantity x expected price
            + delivery charges ordered for the project but not yet billed (D42)
```

- Expected price = latest purchase price. Until a material was ever bought, the cost of its latest opening stock that was not reversed (D119). After the order is issued, the order price.
- Checked when a site request is approved and when an order is issued. Both update a version number on the budget record, so two approvals at the same moment cannot use the same money.
- Over budget is blocked until the finance manager approves with a reason.
- Blocking uses the project total. Reports also show each material category.
- **No approved budget** (D64): approving a site request and issuing a project order are refused. An override cannot replace a missing budget.
- **Budget revision** (D64): refused when the new total is below project material cost + approved expenses + commitments. Approval raises the same version number, so it cannot pass at the same moment as a request or an order.
- **Buying for general stock** uses no project budget. The server decides this from the requisition source (D13), never from the browser. Such orders have no project. Reports show them separately as "General stock purchasing".

**Each amount is counted in one place only (D64):**

| Situation of a quantity or charge | Counted as |
|---|---|
| Request in draft or submitted | Nothing yet |
| Approved, not yet received: reserved, being bought, ordered, on the way, or missing without a decision | Commitment, once, at the expected price |
| Purchase order issued for it | The **same** commitment. Only its price is replaced. The check at issue adds only the price difference and the delivery charge |
| Received at the site | Project material cost. The commitment ends in the same transaction |
| Usable return accepted by the warehouse | Project cost falls |
| Request closed | The commitment ends |
| Delivery charge ordered, not yet billed | Commitment |
| Delivery charge on an approved invoice | Approved expense. The commitment falls by the same amount |
| Material value of an invoice, any payment | Not counted. It is debt, not cost |
| Refill order, free warehouse stock | Not counted for any project |

**Example:** Budget 1,000,000. Cost 363,280, approved expenses 12,000, commitments 324,720. Used: 700,000. A revision to 500,000 is refused. The smallest possible new total is 700,000.
