# Statuses

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** No application code before "Coding allowed: YES".

Every status changes only through an action on the server. The browser never sends a status.
"Reverse", "void" and "cancel" always need a reason. A permission is explained in `03_PERMISSIONS.md`.

- A **draft** can be edited or deleted by the people who may prepare it. Nothing else can.
- A record that was ever submitted can never be deleted, even when it is a draft again (F018, D55 S1).
- **Rejecting** always needs a reason and returns the record to DRAFT (D55 S1). The screen shows "Returned", who rejected it, when and why. The user edits and submits again.
- **Every submit** saves a full copy of the submitted content in the audit log. Later edits never change that copy. The history shows every submission and every rejection, not only the last one.
- A returned draft that nobody needs is **cancelled** with a reason. It stays visible.
- Only a budget override can end as REJECTED, because it is a single question. A new one can be requested.
- If submitting held something, for example quantity of a site request, rejecting or cancelling releases it once, in the same transaction. How much is held is **saved on the record** and becomes 0 at the release, so nothing can be released twice (D57, `09_DOCUMENT_LINES.md`, section 4).
- A **posted** record is never edited. It can only be reversed (D10).
- Suppliers, materials, warehouses and users are **active** or **inactive**. They are never deleted once used.
- Projects: PLANNED, ACTIVE, ON_HOLD, COMPLETED. Sites: ACTIVE, CLOSED, UNDER_CORRECTION. New requests need an active project and site.
- Phases: PLANNED, IN_PROGRESS, COMPLETED (D93). A closed or under-correction site and a completed project are read-only (D95).
- **Closing a site** (D58) is refused with `HAS_DEPENDENT_RECORDS` while one of these is true: it still holds material, a request is not DELIVERED, CLOSED or CANCELLED, a dispatched quantity is not yet received or decided, or a return is not yet received by the warehouse. The answer lists the records.
- **After a site is closed**, site receipts, use, waste and returns of that site can no longer be posted or reversed (`WRONG_STATUS`), because they would put material on a closed site. The confirmation text says so.
- **Genuine errors found later** (D59): the project manager opens the closed site **for correction**, with a reason. The status becomes UNDER_CORRECTION. Then a wrong site receipt, use, waste or return can be reversed and the correct record entered. If the warehouse already received the wrong return, the warehouse manager first reverses that return receipt. New site requests, dispatches and plan changes stay blocked. All normal rules apply: different person, reason, dependent records, validation, repeat key, transaction and audit. Closing again runs all closing checks. Refused while the project is COMPLETED: first set the project back to ACTIVE, with a reason.
- A **project** becomes COMPLETED only when all its sites are closed (D58).
- **Project status** (D62): PLANNED to ACTIVE, ACTIVE to ON_HOLD and back, ACTIVE to COMPLETED, COMPLETED back to ACTIVE. Every change needs a reason.

### New work or existing work? (D61, D62)

"New work" is blocked. "Existing work" can always be finished, reconciled and corrected. The check runs on the server, inside the transaction of the action.

| Action | Material inactive | Warehouse inactive | Project on hold |
|---|---|---|---|
| Submit or approve a material plan or plan revision | Blocked | | Blocked |
| Submit or approve a site request | Blocked | Blocked | Blocked |
| Submit or approve a requisition, send an RFQ | Blocked | Blocked | Blocked, if for this project |
| Submit, approve or issue a purchase order | Blocked | Blocked | Blocked, if for this project |
| Dispatch for an approved site request | Allowed | Allowed | Blocked |
| Dispatch a warehouse transfer | Blocked | Into it: blocked. Out of it: allowed | Not affected |
| Opening stock | Blocked | Blocked | Not affected |
| Send a return from a site | Allowed | Blocked. Choose an active warehouse | Allowed |
| Goods receipt for an issued order, with its reservation | Allowed | Allowed | Allowed |
| Confirm a dispatched delivery, receive a transfer or return | Allowed | Allowed | Allowed |
| Use, waste, count, decide about missing goods | Allowed | Allowed | Allowed |
| Invoice, dispute, payment, budget and budget revision | Allowed | Allowed | Allowed |
| Material expense, for a cost that already happened | | | Allowed |
| Reject, cancel, close, close short, reverse | Allowed | Allowed | Allowed |

**Correcting a wrong opening stock (D101).** It is posted at once and never edited. A different warehouse manager of the same warehouse reverses it with a reason, only while it is the only movement of that warehouse and material and nothing is reserved. A new opening stock can then be posted. A reversal is existing work: it is allowed in an inactive warehouse.

- Goods that arrive for a project on hold are accepted and stay reserved in the warehouse. They are dispatched when the project is ACTIVE again.
- A replacement for lost goods is a new dispatch. It also waits.
- Editing a draft is always possible. Submitting it is the moment that is checked.
- Refill orders have no project, so a project on hold never blocks them.
- A material made inactive can still have stock. To transfer it, activate it again.

**Correct entry after a reversal.** A wrong dispatch, transfer or site return can be reversed at any time. The correct record may then be entered although new ones are blocked, if it names the reversed record in `correctsId`. The server checks: same type, really REVERSED, same site request (dispatch), same two warehouses (transfer) or same site and warehouse (return), and not corrected before. All other rules stay: permission, scope, different person for the reversal, reason, limits, repeat key, transaction and audit. The other corrections, for example of a goods receipt, use or payment, are never blocked and need no such link. For a closed site, D59 decides: no dispatch, also not with `correctsId`.

## M1 Procurement

### Requisition

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | submit | SUBMITTED | `procurement.requisition.prepare` |
| SUBMITTED | approve | APPROVED | `procurement.requisition.approve` |
| SUBMITTED | reject | DRAFT | `procurement.requisition.approve` |
| DRAFT, APPROVED | cancel | CANCELLED | `procurement.requisition.approve` |
| PARTLY_ORDERED | release lines | PARTLY_ORDERED or ORDERED | `procurement.requisition.approve` |

Submitting takes the quantity from the open shortage of the site request. Rejecting it, or cancelling an APPROVED one, gives back exactly the `claimedQuantity` in the same transaction and sets it to 0 (D57). A DRAFT claims nothing, so cancelling it gives nothing back. APPROVED becomes PARTLY_ORDERED and ORDERED by itself. Cancel is refused once something is ordered.

Releasing (D153) gives up lines that have no order that is not cancelled and no open RFQ; lines of one selected quotation go together. What they still claim goes back to the shortage once. A released line is never asked for, selected or ordered again. ORDERED means every line that was not released is ordered; cancelling orders moves the status back and released lines stay released. Releasing finishes existing work, so hold and inactive records do not block it.

### RFQ

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | send | SENT | `procurement.rfq.manage` |
| SENT | close | CLOSED | `procurement.rfq.manage` |
| DRAFT, SENT | cancel | CANCELLED | `procurement.rfq.manage` |

Weights are locked when the first quotation is recorded. A line is in at most one open RFQ, DRAFT or SENT (D127). A requisition with an open RFQ cannot be cancelled (D128). Creating and sending need an APPROVED requisition of an open site request; sending is also refused for an inactive material, warehouse or supplier and for a project on hold, while closing and cancelling stay possible. "Send" only records it (D130).

### Quotation

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | record | RECORDED | `procurement.quotation.record` |
| RECORDED | withdraw | WITHDRAWN | `procurement.quotation.record` |
| RECORDED | select | SELECTED | `procurement.quotation.select` |

The other RECORDED quotations become NOT_SELECTED and the RFQ is CLOSED, in the same transaction (D138). Selecting is possible from a SENT or CLOSED RFQ and has no undo (D139). Creating, editing and recording need a SENT RFQ (D137) and an invited, active supplier; withdrawing and deleting a draft stay possible. Selecting is new work: refused for a closed site request, an unapproved requisition, a project on hold, an inactive warehouse, material or supplier, or an expired offer. "Expired" and "Late" are calculated from dates.

### Purchase order

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | submit | SUBMITTED | `procurement.order.prepare` |
| SUBMITTED | approve | APPROVED | `procurement.order.approve` |
| SUBMITTED | reject | DRAFT | `procurement.order.approve` |
| APPROVED | issue | ISSUED | `procurement.order.issue` |
| ISSUED, PARTLY_RECEIVED | close-short | CLOSED_SHORT | `procurement.order.close` |
| DRAFT, APPROVED, ISSUED | cancel | CANCELLED | `procurement.order.close` |

ISSUED becomes PARTLY_RECEIVED and RECEIVED by itself. Cancel is refused once something is accepted, or once a line was closed short (D152). Closing short makes the missing quantity a shortage of the site request again (D57), but only while that request is open. If the request was closed, the order stays open as an ordinary stock order (D58).

### Supplier evaluation

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | finalize | FINALIZED | `procurement.evaluation.finalize` |

Finalizing recalculates the supplier rating.

## M2 Inventory

### Goods receipt

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | post | POSTED | `inventory.receipt.post` |
| POSTED | reverse | REVERSED | `inventory.receipt.reverse` |

Posting needs an order that is Issued or Partly received, and a received date from the day of issue to today (D155). Neither posting nor reversing is done by somebody who prepared or edited the receipt, and reversing is not done by the person who posted it (D52). A delivery note number is used once for an order until its receipt is reversed (D156). A receipt where everything was rejected changes no stock, cost, order quantity or allocation (D157). Reversing is refused when the goods are billed, or when the stock that is not reserved, after releasing what this receipt reserved, is less than it added. Where some of the reserved goods were already sent to the site, only what is still reserved goes back to "being bought"; the rest is taken from free stock (D158).

### Material issue

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | dispatch | DISPATCHED | `inventory.issue.dispatch` |
| DISPATCHED | reverse | REVERSED | `inventory.issue.reverse` |

Becomes CONFIRMED when the site receipt is confirmed (not built yet).

A draft changes nothing and can be deleted. It asks for no more than is reserved for the request line, and the dispatch checks again. The vehicle number is required (D160). The storekeeper prepares, a warehouse manager dispatches, and another one reverses (D52). The goods are then on the way: not in the warehouse, not at the site, not a project cost. Reversing is only possible before the site confirmed; the goods of an open request are reserved again, those of a closed request become free stock and are given back to the material plan. A draft that names a reversed dispatch in `correctsId` may be dispatched while the project is on hold.

**Reserving free stock** (D159) is a decision on a site request line, not a status: a warehouse manager, an approved or partly delivered request, at most the smaller of the free stock and the unclaimed shortage. Blocked while the project is on hold.

### Warehouse transfer

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | dispatch | DISPATCHED | `inventory.transfer.dispatch` |
| DISPATCHED | receive | RECEIVED | `inventory.transfer.receive` |
| DISPATCHED, RECEIVED | reverse | REVERSED or DISPATCHED | `inventory.transfer.reverse` |

Reversing a received transfer puts it back in transit.

### Stock adjustment

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | post | POSTED | `inventory.adjustment.post` |

Never reversed. Do a new count.

### Return receipt

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | post | POSTED | `inventory.returnReceipt.post` |
| POSTED | reverse | REVERSED | `inventory.returnReceipt.reverse` |

### Transit discrepancy

| From | Action | To | Permission |
|---|---|---|---|
| OPEN | confirm-found | FOUND | `inventory.discrepancy.confirmFound` |
| OPEN, FOUND | decide | LOSS_AUTHORIZED or RETURNED_TO_STOCK | `inventory.discrepancy.decide` |
| LOSS_AUTHORIZED | reverse | FOUND if a warehouse manager had confirmed the goods, otherwise OPEN (D167) | `inventory.discrepancy.reverse` |

Created by the system. RETURNED_TO_STOCK is possible only from FOUND, and only with the warehouse manager who confirmed the goods on record (D167). A record cancelled with its site receipt stays visible as CANCELLED (D162, D163).

## M3 Site

### Material plan

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | submit | SUBMITTED | `site.plan.prepare` |
| SUBMITTED | approve | APPROVED | `site.plan.approve` |
| SUBMITTED | reject | DRAFT | `site.plan.approve` |
| APPROVED | request-revision | APPROVED (revision waiting) | `site.plan.prepare` |
| APPROVED (revision waiting) | decide-revision | APPROVED | `site.plan.approve` |
| DRAFT | cancel | CANCELLED | `site.plan.prepare` |

A revision keeps line IDs and can never go below the quantity already requested.

### Site request

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | submit | SUBMITTED | `site.request.prepare` |
| SUBMITTED | approve | APPROVED | `site.request.approve` |
| SUBMITTED | reject | DRAFT | `site.request.approve` |
| APPROVED, PARTLY_DELIVERED | close | CLOSED | `site.request.close` |
| DRAFT, SUBMITTED | cancel | CANCELLED | `site.request.prepare` |

Becomes PARTLY_DELIVERED and DELIVERED by itself. Approval is for the **full requested quantity** of every line, or not at all (D65). To allow less, reject with a reason. The site engineer changes the quantity and submits again. Both submissions and the reason stay in the history. Approval reserves stock and checks the budget. Closing releases what is still reserved and ends the active allocation of its requisitions, once (D58). Orders already issued stay open. A closed request never opens again.

### Site receipt

| From | Action | To | Permission |
|---|---|---|---|
| POSTED | reverse | REVERSED | `site.receipt.reverse` |

Created as POSTED when the site confirms a dispatch.

### Consumption

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | post | POSTED | `site.usage.post` |
| POSTED | reverse | REVERSED | `site.usage.reverse` |

### Waste

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | post | POSTED | `site.usage.post` |
| POSTED | reverse | REVERSED | `site.usage.reverse` |

### Site return

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | dispatch | DISPATCHED | `site.return.dispatch` |
| DISPATCHED | reverse | REVERSED | `site.return.reverse` |

Becomes RECEIVED when the warehouse posts the return receipt.

## M4 Finance

### Budget

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | submit | SUBMITTED | `finance.budget.prepare` |
| SUBMITTED | approve | APPROVED | `finance.budget.approve` |
| SUBMITTED | reject | DRAFT | `finance.budget.approve` |
| DRAFT | cancel | CANCELLED | `finance.budget.prepare` |

Changed later only by a budget revision.

- One budget per project that is not cancelled: after a cancel, a new one may be made (D108).
- Whoever created, edited or submitted a budget cannot approve it (D108).
- Submit needs a total above 0. A category may be 0, or left out (D109).
- Create, submit and approve: project PLANNED, ACTIVE or ON_HOLD (D110). Editing a draft, reject and cancel: always.

### Budget revision

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | submit | SUBMITTED | `finance.budget.prepare` |
| SUBMITTED | approve | APPROVED | `finance.budget.approve` |
| SUBMITTED | reject | DRAFT | `finance.budget.approve` |
| DRAFT | cancel | CANCELLED | `finance.budget.prepare` |

Approval replaces the amounts of the budget. Refused with `BUDGET_EXCEEDED` if the new total is below cost + expenses + commitments (D64).

### Budget override

| From | Action | To | Permission |
|---|---|---|---|
| REQUESTED | approve | APPROVED | `finance.override.decide` |
| REQUESTED | reject | REJECTED | `finance.override.decide` |

Valid for one document and one amount.

### Invoice

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT, MISMATCH | submit | MATCHED or MISMATCH | `finance.invoice.record` |
| DRAFT, MATCHED, MISMATCH | cancel | CANCELLED | `finance.invoice.record` |
| MATCHED | approve | APPROVED | `finance.invoice.approve` |
| APPROVED | void | VOID | `finance.invoice.void` |

Editing a MATCHED or MISMATCH invoice makes it DRAFT and clears the match result, so it must be submitted again. Unpaid, partly paid, paid and overdue are calculated. An open dispute blocks approval and cancelling.

### Invoice dispute

| From | Action | To | Permission |
|---|---|---|---|
| OPEN | resolve | RESOLVED | `finance.dispute.resolve` |
| OPEN | cancel | CANCELLED | `finance.dispute.manage` |

### Payment

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | post | POSTED | `finance.payment.post` |
| POSTED | reverse | REVERSED | `finance.payment.reverse` |

Records a payment made outside the system. No money is moved.

### Material expense

| From | Action | To | Permission |
|---|---|---|---|
| DRAFT | submit | SUBMITTED | `finance.expense.record` |
| SUBMITTED | approve | APPROVED | `finance.expense.approve` |
| SUBMITTED | reject | DRAFT | `finance.expense.approve` |
| APPROVED | reverse | REVERSED | `finance.expense.reverse` |
| DRAFT | cancel | CANCELLED | `finance.expense.record` |

A delivery-charge expense is created as APPROVED by the invoice.
