# Test plan

**Status: business-critical tests FINAL for the requirements stage, 2026-12-25. Screen and API tests are added with the API contract.**

## 1. What has been tested so far

| Check | Result | What it does **not** prove |
|---|---|---|
| Costing model with 1,200 random histories, 600,000 steps, including reversals, losses, partial receipts and partial billing | Value always balanced | It is a small model, not the application |
| Second model with 900 random histories: reservation, missing deliveries, both decisions, replacements, returns, damaged returns | Quantity, value, project cost and request limits always correct | Same limits as above |
| Allocation model (D57): 3,000 random histories with repeated clicks, rejects, cancels, closed-short orders and reversed receipts | Shortage always correct. The same model **without** the allocation state failed in 2,456 histories | Same limits as above. One request line, no real simultaneous users |
| Allocation model with closed requests (D58): 6,000 random histories, also receipts, reversals, losses and found material **after** closing | No wrong number. With the old wording, 2,296 histories left a closed request holding quantity | Same limits as above |
| Replenishment formula | Matches the reference example and the four-step example in `09_DOCUMENT_LINES.md` | Worked examples only |
| Refusals in the model: duplicate, already reversed, already billed, already confirmed, not enough stock | All refused | It has no database, no login and no real simultaneous users |

**Not modelled:** budgets, multi-line documents, transfer in transit, permissions, real simultaneous users. The application must pass every test below on a **real MongoDB replica set**. A test with a fake database does not count for sections 2 to 4.

## 2. Reversals and dependent records

| ID | Test | Owner |
|---|---|---|
| T-R01 | Reverse a goods receipt with nothing moved since: quantity, value and PO total return exactly | M2, M4 |
| T-R02 | Reverse it after some stock left: average is used and the difference is shown | M2, M4 |
| T-R03 | Reverse a goods receipt already on an approved invoice: refused | M2, M4 |
| T-R04 | Void that invoice, then reverse the receipt: allowed | M4, M2 |
| T-R05 | Void an invoice with a payment: refused. Reverse the payment, then void: allowed. Its delivery expense is reversed too (D42) | M4 |
| T-R06 | Reverse an issue after the site confirmed: refused | M2, M3 |
| T-R07 | Reverse a site receipt after the material was used: refused | M3 |
| T-R08 | Reverse use and waste: site quantity, value and variance return | M3, M4 |
| T-R09 | Reverse the same record twice: second is refused | All |
| T-R10 | Reverse a receipt whose stock is reserved for its request: that reservation is released | M2 |
| T-R11 | Reverse without a reason, or by the person who posted it: refused | All |

## 3. At the same time

Each test sends real parallel requests and repeats at least 20 times.

| ID | Test | Expected |
|---|---|---|
| T-C01 | Two issues of 8 from 10 available | One succeeds, stock is 2 |
| T-C02 | Two receipts for the last 50 on an order | One succeeds |
| T-C03 | Two invoices for the same accepted quantity | One is approved |
| T-C04 | Two payments of 80,000 on 130,400 | One succeeds |
| T-C05 | Two orders that together pass the budget | One is issued, one is blocked |
| T-C06 | Reverse a receipt while its invoice is being approved | Only one succeeds |
| T-C07 | Two requests reserving the same last stock | Never more reserved than on hand |
| T-C08 | Reverse the same record in two windows | One succeeds |
| T-C09 | Close a site request while goods bought for it are being posted | No stock stays reserved for a closed request |
| T-C10 | Two screens approve the same document | One succeeds, the other gets 409. Exactly one audit entry and one effect |

## 4. Duplicates and failures

| ID | Test | Expected |
|---|---|---|
| T-D01 | Send the same GRN, issue, site receipt, return and payment twice with the same key | One record, one cost entry, same answer both times |
| T-D02 | Same key with different data | Refused |
| T-D03 | Force an error after each step of a transaction | Nothing is saved: quantity, value, document and audit |
| T-D04 | Force MongoDB to repeat a transaction | Everything is counted once |
| T-D05 | Invoice `LBS 2026 088` when `LBS-2026-088` exists | Refused |

## 5. Rounding

| ID | Test | Expected |
|---|---|---|
| T-N01 | 8 receipts of 0.125 at 100.03 | Total 100.03, not 100.00 |
| T-N02 | Same quantity billed in different parts | Invoice total = received value |
| T-N03 | Stock emptied after many issues | Value is exactly 0 |
| T-N04 | Delivery split into accepted and lost | Parts add up to the dispatched value |
| T-N05 | 3 decimals on a bag, zero, negative, text | Refused |
| T-N06 | Largest allowed quantity x price | No loss of accuracy, or refused by the limit |

## 6. Lines

| ID | Test | Expected |
|---|---|---|
| T-L01 | The two-material example in `09_DOCUMENT_LINES.md` | Every row matches |
| T-L02 | Second line fails | First line is not saved |
| T-L03 | Same material twice, 0 lines, 21 lines | Refused |
| T-L04 | Line ID from another order, changed price or material | Refused |
| T-L05 | Quotation without a price for one line | Cannot be compared |
| T-L06 | Close one line short, receive the other | Status is Closed short |

## 7. Losses, delivery charges and replenishment

| ID | Test | Expected | Owner |
|---|---|---|---|
| T-X01 | 100 sent, 95 received | 5 stay in transit. Project is charged for 95 | M2, M3, M4 |
| T-X02 | Replacement before the decision | Refused | M2 |
| T-X03 | Loss authorized, then 5 replaced | Two movements in total: 100 and 5. Project pays for 100, company loss is 5 | M2, M4 |
| T-X04 | Second replacement for the same loss | Refused | M2 |
| T-X05 | Decision by the person who dispatched or received, without a reason, or twice | Refused | M2, M4 |
| T-X06 | Delivery charge over two invoices | Total cannot pass the ordered charge. Each invoice creates one expense | M4 |
| T-X07 | Manual expense for an order's delivery charge | Refused | M4 |
| T-X08 | Damaged return: 10 sent back, 8 usable | Project cost falls by the value of 8 | M2, M4 |
| T-X09 | Four-step replenishment example | Same numbers at every step | M2 |
| T-X10 | Goods being bought for a site request | Not counted as incoming refill | M2 |

## 8. Architecture checks

| ID | Test | Expected |
|---|---|---|
| T-A01 | Start the server on a MongoDB without a replica set | It refuses to start |
| T-A02 | Record service called without a session | Refuses to write |
| T-A03 | A module imports another module's internal file. `app.js` imports anything from a module except `routes/`. `container.js` or `container.dev.js` imports anything from a module except `actions/`, `records/`, `reports/`, `repositories/` and `index.js` (D67). A module's `index.js` imports from anywhere except its own `records/`. `server/` and `client/` import each other. `shared/` imports from `server/` or `client/`. `seeds/` imports past `index.js` | The lint check fails. The allowed imports pass |
| T-A04 | `container.js` or anything in `server/src` imports a fake | The check fails |
| T-A05 | Costing fails after stock was increased | Stock, order total, document and audit success entry are all cancelled. One refused entry remains in the audit log |
| T-A06 | Fake and real version of each record service | Pass the same contract tests |

## 9. Whole flow

| ID | Test | Expected |
|---|---|---|
| T-E01 | Main scenario | Scores 98.7 / 84.7 / 78.9. Warehouse 10, site 0. Project cost 363,280. Unpaid 130,400 |
| T-E02 | Two sites of one project | Separate stock, one budget. Staff of site A cannot see site B |
| T-E03 | Reconciliation check after every test above | No differences |
| T-E04 | Random actions through the real services | No differences |
| T-E05 | Each action with the wrong role or wrong project | 403, and it is logged |

## 10. Approved simplifications (D55)

| ID | Test | Expected | Owner |
|---|---|---|---|
| T-S01 | Submit, reject, edit, submit again. Repeat for each document that needs approval | Both submissions keep their original content. Each rejection keeps person, time and reason | All |
| T-S02 | Delete a returned draft, also by direct API call | Refused. Cancel with a reason works, and the record stays visible | All |
| T-S03 | Reject a requisition for 120 bags, then cancel the returned draft. Separately, cancel an approved one | The site request shows a shortage of 120 again, exactly once. Cancelling the draft adds nothing more | M1, M3 |
| T-S04 | Press "Approve" twice, and approve in two windows, for the five approvals without a key | One approval, one audit entry. The second gets 409 | M1, M3, M4 |
| T-S05 | Anywhere in `server/src/modules/`, also on the module's own collections: use `populate`, `$lookup`, `$unionWith`, `$graphLookup`, `$merge` or `$out`, give `model()` a collection name, look up a model by name, or call the database driver directly (D66) | The automatic check fails. Defining a model in the module's `models/` and other aggregation on the module's own collection pass | M1 |
| T-S06 | Start `crudRoutes` or `statusChange` without a permission or scope rule | The server does not start | M1, M3 |
| T-S07 | Search the two helpers for stock, cost, matching, budget or payment calls | None. Checked in review | All |
| T-S08 | Edit a matched invoice, then approve it without submitting again | Refused. The old match result is gone | M4 |
| T-S09 | Side panel: open by link, wrong input, no permission, unsaved changes, keyboard, phone width | Same behaviour as a full page | All |
| T-S10 | Close a site request in two windows, and repeat with the same key | The reservation is released once | M3, M2 |
| T-S11 | Close an order of 120 short after 70 arrived | The request shows a shortage of 50 again. A new requisition for 50 is possible, for 51 is refused | M1, M3 |
| T-S12 | Random submit, reject, cancel, order, receive, reverse and close, also twice and in two windows | Being bought always equals the sum of all claimed quantities, and is never below 0 | M1, M2, M3 |
| T-S13 | Post a receipt for 75 delivered, 70 accepted, 5 rejected. Post it twice. In another run, force an error while the bags are being reserved | Being bought falls once, from 120 to 50, and 70 are reserved. After the error, nothing has changed | M1, M2, M3 |

## 11. Corrections of the final design review (D58)

| ID | Test | Expected | Owner |
|---|---|---|---|
| T-G01 | Order 120 for a request. Close the request. Accept 70 | At closing: allocation 120 to 0, once. At the receipt: 0 reserved, 70 free, 50 outstanding, allocation stays 0 | M1, M2, M3 |
| T-G02 | Reverse the receipt of T-G01. Repeat after 10 of the 70 free bags were sent elsewhere | First: free stock 0, outstanding 120, allocation still 0. Second: refused | M1, M2, M3 |
| T-G03 | Close a request that has one submitted, one approved and one issued purchase | Submitted and approved ones cannot continue, only be rejected or cancelled, and release nothing. The issued order is unchanged | M1, M3 |
| T-G04 | Replenishment before and after closing, with 120 outstanding | Before: 0 of them count as incoming. After: 120, once | M1, M2 |
| T-G05 | After closing: authorize a loss, find missing material, reverse a dispatch | Shortage and reservation stay 0. Closed quantity rises. Found material is free stock | M2, M3 |
| T-G06 | Close a request twice, with and without the same key. Force an error in the last step | The allocation ends once. After the error, nothing changed in M1, M2 or M3 | M1, M2, M3 |
| T-G07 | Close a site that has, one at a time: material, an open request, a delivery on the way, an undecided missing quantity, a return on the way | Refused each time, with the record named. Allowed when nothing is left | M3 |
| T-G08 | Submit a request and close its site at the same moment | Exactly one succeeds | M3 |
| T-G09 | After closing a site: post or reverse a site receipt, use, waste, return or return receipt. Complete a project with an open site | All refused | M2, M3 |
| T-G10 | Each reversal of connection I20: normal, twice, by the same person, with a later dependent record, with a forced error in the last step | Only the normal one changes data. Quantity, value and request line return exactly | M2, M3, M4 |
| T-G11 | Each read-only method: wrong role, other place, own document | Refused or empty. No price where the contract gives none. The database is unchanged | All |
| T-G12 | Change one number directly in the test database, then run the reconciliation check | The difference is found and named, for each pair of numbers kept twice | M4 |
| T-G13 | Open a closed site for correction. Reverse use of 185, enter use 180 and waste 5, close again | Works. At site: 0. The wrong record, reversal, new records, both closings, names and reasons are all visible | M3, M4 |
| T-G14 | While a site is under correction: new request, dispatch, plan change. Close while 5 bags remain. Then correct a return that the warehouse already received | The first four are refused. The return works in the right order: return receipt first, then the return | M2, M3 |
| T-G15 | Open for correction without a reason, without permission, for another project, twice, or while the project is COMPLETED | All refused, nothing changes | M3 |

## 12. Last rules before development (D60 to D65)

| ID | Test | Expected | Owner |
|---|---|---|---|
| T-G16 | Direct API calls: change own roles or places, deactivate yourself, combine administrator with finance manager, deactivate the last administrator | All refused, nothing changes, each refusal is logged | M1 |
| T-G17 | Two administrators deactivate each other at the same moment. Repeat by removing each other's role | Exactly one succeeds. One active administrator stays | M1 |
| T-G18 | Order 120, then make the material inactive. New plan, request, requisition, RFQ, order and transfer. Then receipt, reservation, dispatch, site receipt, use, return, count, invoice, payment and a reversal with correct entry | The new ones are refused. All others work | All |
| T-G19 | The same with an inactive warehouse. Also a transfer into it, a transfer out of it, and a new site return to it | Into it and the new return are refused. Out of it works | M1, M2, M3 |
| T-G20 | Put a project on hold with 100 on the way and 120 ordered. Confirm the delivery, receive the order, use, return, invoice, pay. Then approve a request, issue an order, dispatch. Issue a refill order | The first group and the refill order work. The project's request, order and dispatch are refused | All |
| T-G21 | On hold: reverse a wrong dispatch of 100 and enter 90 with `correctsId`. Then: a second correction of the same record, a normal dispatch, another site request, a record that is not reversed | The first works, stock and value are exact. All others are refused | M2, M3, M4 |
| T-G22 | Order 120 at 1,920 with delivery charge 15,000. Close the request. Accept 120. Approve the invoice, void it, enter and approve it again. Then send the 120 to project B | Project A: material 0, expense 15,000 once, commitment 0. Project B: material 230,400, no delivery charge | M1, M2, M4 |
| T-G23 | Approve a request and issue an order without an approved budget, also with an override. Used 700,000: revision to 500,000, to 699,999.99 and to 700,000. A revision and an order at the same moment. A refill order | Refused, except the revision to 700,000 and the refill order. Of the two at the same moment, the total is never below what is used | M4, M1, M3 |
| T-G24 | Order 120 with charge 15,000. Accept 70 and bill them with 10,000 charge. Close the order short. Then void the invoice | Commitment for the charge: 5,000 while 50 are outstanding, 0 after closing short, 15,000 after voiding | M1, M4 |
| T-G25 | Request 200. Reject with "please ask for 150". Submit 150 and approve. Send an approved quantity in the approval | Request is 150. History shows 200, the reason and 150. The extra field is refused | M3 |
