# Document lines and partial fulfilment

**Status: FINAL for the requirements stage, 2026-12-25.** Change it only through `DECISIONS.md`. Section 4 has the allocation rules of D57 and D58.

## 1. General rules

- 1 to 20 lines. Each line has its own permanent ID.
- A material appears once per document. The server checks it.
- A line points to the **line** before it, not only to the document.
- The server copies material, unit and price from the earlier line. If the browser sends different values, the request is refused.
- Material name, code, unit and price are saved on the line, so an old document never changes when master data does.
- If one line fails, the whole document is refused, and the error names the line.
- A document status is calculated from its lines, in the same transaction.
- Lines can change only while the document is a draft.

## 2. References

```text
Material plan line
  -> Site request line
       -> Reservation
       -> Requisition line -> RFQ line -> Quotation line -> PO line -> GRN line
       |                                                      ^
       |                                      Invoice line ---+
       -> Issue line -> Site receipt line
```

A requisition for refilling the warehouse has no site request line and no project (D13).

| Line | Points to | Must also be true |
|---|---|---|
| Site request | Plan line | Same site. Total requested within the approved plan, never more (D120) |
| Requisition | Site request line, or none for refill | Not more than the part that is not covered by stock or another requisition |
| RFQ | Requisition line | Same quantity |
| Quotation | RFQ line | Supplier was invited, **every** RFQ line has a price, quotation not expired |
| Purchase order | Quotation line | One supplier, one delivery warehouse, selected quotation, price copied |
| Goods receipt | PO line | Order is issued, same warehouse |
| Issue | Site request line | Request is approved, same supply warehouse |
| Site receipt | Issue line | Same site, one confirmation for each dispatch |
| Invoice | PO line | Same supplier, same price |

Consumption, waste, returns, transfers and adjustments have one material per record and need no `lines` list.

## 3. Quantities kept on each line

| Line | Running totals | Limit |
|---|---|---|
| Site request | requisitioned, reserved, dispatched, received, lost, brought back, closed | dispatched - lost - brought back + reserved <= approved - closed |
| Requisition | ordered, claimed, allocation ended (see section 4) | ordered <= approved, claimed <= quantity |
| Purchase order | accepted, billed, closed | accepted <= ordered, billed <= accepted |
| Issue | received, missing | received + missing = dispatched |

```text
goods receipt:  accepted now <= ordered - accepted before - closed
invoice:        billed now   <= accepted - billed before
```

Delivered above the order is recorded as rejected (D18). Totals change only through the owner's service, in the same transaction, and only if nobody changed the line since it was read.

## 4. Reservation

- Approving a request reserves the stock that is available. The rest is the shortage to buy.
- When goods bought **for a request** are accepted, they are reserved for that request automatically. Otherwise another site could take them.
- Available = on hand - reserved. Dispatch uses the reservation. Cancelling or closing releases it.
- Free stock that arrives later is reserved by the warehouse manager, at most for the unclaimed shortage below (D159).
- Transfers, adjustments and new requests can use only available stock.

### Allocation state (D57)

Every quantity of a site request is in exactly **one** place: still a shortage, being bought, reserved, sent, or closed.

```text
shortage = approved - closed - (dispatched - lost - brought back) - reserved - being bought     (never below 0)
```

"Being bought" is `requisitionedQuantity` on the request line. The requisition line keeps its own part in `claimedQuantity`. This is the **allocation state**. A release always uses what is still claimed, never the original quantity. If nothing is claimed, nothing is released.

| Event | Claimed on the requisition line | Being bought on the request line |
|---|---|---|
| Submit 120 | 0 to 120 | + 120 |
| Reject, or cancel an approved requisition | to 0 | - what was claimed |
| Cancel the returned draft | already 0 | no change |
| 70 accepted by the warehouse | 120 to 50 | - 70. They become reserved |
| Order closed short, 50 never arrive | 50 to 0 | - 50. They are a shortage again and can be bought again |
| Issued order cancelled, nothing accepted | no change | no change. The same requisition can be ordered again, or cancelled |
| Goods receipt reversed, order still open | + the quantity | + the quantity |
| Goods receipt reversed, order closed short | no change | no change. The quantity is a shortage again |
| **Site request closed** | to 0, `allocationEnded` = true | to 0 |
| Goods accepted, or receipt reversed, after the request was closed | already 0, stays 0 | no change |

**Only accepted and allocated goods count.** A draft receipt or a rejected bag does not lower "being bought". While the request is open, posting the receipt lowers it by the accepted quantity and, in the same transaction, reserves these bags for the request line of the order. If the request is closed, there is no allocation left to lower. If the reservation fails, nothing is saved.

Example: order 120, delivered 75, accepted 70, rejected 5. Being bought: 120 to **50**, not 45. After closing short, the next requisition can ask for at most 50 of them.

Both numbers change in one transaction. The reconciliation check compares: being bought = sum of all claimed quantities.

Example, approved 200 and reserved 80: shortage 120. Submit: 0. Reject: 120. Cancel the draft: **still 120, not 240**.

### Order quantity and request allocation (D58)

**Two different questions (D58)**

| | Outstanding on the order | Active allocation, "being bought" |
|---|---|---|
| Question | How much must the **supplier** still deliver? | How much of that is **for this site request**? |
| Belongs to | Purchase order, M1 | Site request, M3, and the requisition line, M1 |
| Calculated | ordered - accepted - closed short | sum of `claimedQuantity` |
| Ends | Goods accepted, order cancelled or closed short | The same, **or the site request is closed** |

| Event | Outstanding | Allocation | Reserved | Free stock |
|---|---|---|---|---|
| Order of 120 issued | 120 | 120 | 0 | 0 |
| **Site request closed** | 120 | **0** | 0 | 0 |
| 70 accepted | 50 | 0 | 0 | 70 |
| Order closed short | 0 | 0 | 0 | 70 |

The allocation ended **once**, when the request was closed. The receipt finds nothing left to release. While the request is open, both numbers move together: after 70 accepted, both are 50 and 70 are reserved.

**One number for everything.** When a receipt is posted, M1 returns `released`: the smaller of the accepted quantity and what is still claimed. M2 passes **this same number** to M3, reserves exactly this number, and saves it on the receipt line as `releasedQuantity`. The rest becomes free stock. A reversal uses the saved number, so it can never give back more than was taken.

**What closing a site request does, in one transaction:**

1. M1 ends the active allocation of its requisitions and returns the quantity.
2. M3 lowers "being bought" by exactly this quantity, to 0.
3. M2 releases what is still reserved. It becomes free stock.
4. M3 sets `closedQuantity`, so that the shortage is 0, and gives it back to the material plan.

**After closing:**

- Issued orders do not change. The procurement manager sees "request closed" and decides: wait for the goods as stock, close the order short, or cancel it if nothing arrived.
- A requisition or order that was **not issued yet** can no longer be approved, ordered or issued (`WRONG_STATUS`). It can be rejected or cancelled.
- The outstanding quantity counts as incoming stock in the replenishment calculation, once.
- A closed request never opens again. If a missing quantity is found, a loss is authorized or a dispatch is reversed, the quantity is added to `closedQuantity`. Material that comes back is free stock.

**The same idea for every other allocation:**

| Allocation | State is kept in | Released |
|---|---|---|
| Reserved stock | `reservations`, one record for each request line and warehouse balance | Only what that record still holds |
| Quantity on an order | `orderedQuantity` on the requisition line, set when the order is **issued** | Once, when the issued order is cancelled |
| Quantity of the material plan | `requestedQuantity` on the plan line, set when the request is **submitted** (D117) | Once: all of it on reject or cancel, `closedQuantity` on close |
| Budget commitment | Not stored. Always calculated from open documents | Cannot be released twice |

### Replenishment (M2)

```text
available = on hand - reserved
incoming  = refill quantity still to arrive, counted at one stage only:
              approved refill requisition, not yet ordered
            + issued order, not yet accepted and not closed
            + transfer on the way to this warehouse
projected = available + incoming
suggest   = projected <= reorder level ? target - projected : 0
```

Calculated for each warehouse and material. To avoid counting twice:

- When a requisition is ordered, the quantity leaves "requisition" and joins "order". When accepted, it leaves "order" and joins "on hand".
- Goods being bought **for a site request** are not counted as incoming, because they will be reserved when they arrive. After the site request is closed, they count: incoming = outstanding on orders - active allocation (D58).
- A transfer already left the sending warehouse, so only the receiving warehouse counts it. A missing quantity is not counted.
- Shortages of site requests are shown beside the suggestion. They are bought through their own requisition, not added to the refill.

Example, reorder level 150 and target 300:

| Moment | On hand | Reserved | Available | Incoming | Projected | Suggest |
|---|---|---|---|---|---|---|
| Now | 200 | 120 | 80 | 20 | 100 | **200** |
| Refill of 200 approved | 200 | 120 | 80 | 220 | 300 | 0 |
| Ordered | 200 | 120 | 80 | 220 | 300 | 0 |
| Received | 420 | 120 | 300 | 0 | 300 | 0 |

## 5. Partial fulfilment example

One order: cement 120 at 1,920 and steel 600 kg at 315. Total LKR 419,400.

| Step | Cement accepted / billed | Steel accepted / billed | Order status | Invoice |
|---|---|---|---|---|
| Issued | 0 / 0 | 0 / 0 | Issued | |
| Receipt 1 | 120 / 0 | 400 / 0 | Partly received | |
| Invoice 1 | 120 / 120 | 400 / 400 | Partly received | 356,400 |
| Invoice for 1 more kg of steel | | **Refused** | | |
| Receipt 2 | 120 / 120 | 600 / 400 | Received | |
| Invoice 2 | 120 / 120 | 600 / 600 | Received | 63,000 |

The two invoices add up to 419,400. If the last 200 kg never arrives, the order is closed short (D09).

## 6. Order status

| Status | When |
|---|---|
| Issued | Nothing accepted |
| Partly received | Some accepted, some still open |
| Received | Every line is fully accepted |
| Closed short | Nothing still open, and at least one line was closed before it was complete |

Billing and payment are shown separately. They are not part of this status.

## 7. Matching an invoice

Each line is matched alone: same supplier, same order line, same price, quantity within what is accepted and not billed. The delivery charge is within the unbilled ordered amount (D42). One failing line blocks the whole invoice. Matching runs again inside the approval transaction.

## 8. Scoring with several materials

Price score uses the full total: all lines after discount, plus the delivery charge. Days and rating are unchanged. With one material the example is still 98.7 / 84.7 / 78.9.
