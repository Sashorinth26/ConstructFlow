# API contracts

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** No application code before "Coding allowed: YES".

Two kinds of contract: the **web API** (screens to server, sections 1 to 4) and the **service contracts** (module to module, section 5).
249 endpoints. Most repeat the same list, details, create, edit and delete pattern.

## 1. Common rules

- Every address starts with `/api/v1`.
- Lists accept `page`, `pageSize` (largest 100), `sort`, `search` and named filters. Unknown filters are refused.
- Exports: lists and reports also accept `format=csv` or `format=pdf`. Same permission, scope and filters as the screen, at most 5,000 rows, and every export is written to the audit log (F019).
- Money and quantities travel as text, for example `"1920.00"` and `"1.500"`. The server converts them with the shared helpers. This avoids decimal errors in the browser.
- Dates: `2026-12-25`. Times: UTC. Screens show Asia/Colombo.
- Editing sends the `version` that was read. An old version returns 409.
- **Every submit and every decision** (approve, reject, cancel and the like) also sends the `version` the person was looking at, also where a table below does not list it (D112). Missing: 422. Old: 409 `OLD_VERSION`, and nothing changes. The status is checked first, so a repeated approval gets `WRONG_STATUS`.
- Every request that changes data needs the CSRF token.
- **Key** in the tables means the request must include an `Idempotency-Key`. Sending the same key again returns the first answer. A key is kept for 24 hours. Before a saved answer is returned, the user's current permission and the record's current scope are checked again, also before `KEY_REUSED`; the status of the record is not (D115). A saved answer holds no cost or price. After that, the status check and the unique indexes still stop a second effect. Everything that changes stock, reservations, quantities of another record, plans, budget amounts, cost, debt or payments has it.
- **Five approvals have no key** (D55 S8), because they change only a status: requisition, purchase order, material plan, budget and budget override. The status is checked inside the transaction. A repeated approval gets 409 `WRONG_STATUS`: no second approval, **no second audit entry** and no other effect. It is only noted in the technical log. Other simple status changes, such as submit or send, are protected in the same way.
- The details of a record include its `history`: submissions with their content, approvals and rejections with person, time and reason. Anybody who may read the record may read its history. Prices are removed for roles that may not see them.
- The browser never sends prices of an order, totals, scores, statuses or user IDs of an approver.

## 2. Answers and errors

```json
{ "data": { "id": "...", "number": "GRN-2026-0007", "status": "POSTED", "version": 3 }, "meta": { "requestId": "..." } }
```

```json
{ "error": { "code": "EXCEEDS_ORDER", "message": "Only 20 bags are left on this order line.",
  "fieldErrors": [{ "field": "lines.0.accepted", "message": "Largest allowed: 20" }], "requestId": "..." } }
```

| HTTP | Codes |
|---|---|
| 400 | `MALFORMED_REQUEST`: the request cannot be read, for example broken JSON (D70) |
| 401 | `NOT_LOGGED_IN`, `WRONG_LOGIN` |
| 403 | `NOT_ALLOWED`, `SAME_PERSON`, `CSRF_FAILED`, `PASSWORD_CHANGE_REQUIRED` |
| 404 | `NOT_FOUND`, also used for records outside the user's scope |
| 409 | `WRONG_STATUS`, `OLD_VERSION`, `INSUFFICIENT_STOCK`, `EXCEEDS_ORDER`, `EXCEEDS_ACCEPTED`, `EXCEEDS_REQUEST`, `EXCEEDS_BALANCE`, `BUDGET_EXCEEDED`, `MATCH_FAILED`, `HAS_DEPENDENT_RECORDS`, `ALREADY_REVERSED`, `DUPLICATE_NUMBER`, `KEY_REUSED`, `DISPUTE_OPEN`, `DISCREPANCY_OPEN`, `TRY_AGAIN` (D73) |
| 413 | `PAYLOAD_TOO_LARGE`: the request body is over 100 kB (D70) |
| 422 | `INVALID_INPUT` with `fieldErrors` |
| 429 | `TOO_MANY_ATTEMPTS` |
| 500 | `UNEXPECTED`. Only the request ID is shown |

## 3. Example

Post a goods receipt: `POST /api/v1/goods-receipts`, then `POST /api/v1/goods-receipts/:id/post`.

```json
{ "purchaseOrderId": "...", "deliveryNoteNumber": "DN-5521", "receivedDate": "2026-12-25",
  "lines": [{ "orderLineId": "...", "delivered": "120", "accepted": "118", "rejected": "2", "reason": "TORN_BAGS" }] }
```

The server adds the material, unit, warehouse, number and status by itself.

## 4. Endpoints

### M1 Procurement

**M1.1**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /suppliers` | `procurement.supplier.read` |  | List, search, filter, page |
| `GET /suppliers/:id` | `procurement.supplier.read` |  | Details |
| `POST /suppliers` | `procurement.supplier.manage` | name, contactName, phone, categories; email and address optional (D102) | Create. The server numbers the code (D98) |
| `PATCH /suppliers/:id` | `procurement.supplier.manage` | changed fields, version | Edit |
| `POST /suppliers/:id/deactivate` | `procurement.supplier.deactivate` | reason | Blocks new quotations and orders only |
| `POST /suppliers/:id/activate` | `procurement.supplier.deactivate` |  |  |
| `GET /suppliers/:id/performance` | `procurement.supplier.read` |  | On-time rate, rejection rate, rating |

**M1.2**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /requisitions` | `procurement.requisition.read` |  | List, search, filter, page |
| `GET /requisitions/:id` | `procurement.requisition.read` |  | Details |
| `POST /requisitions` | `procurement.requisition.prepare` | SITE_REQUEST: sourceType, siteRequestId, requiredDate, lines[siteRequestLineId, materialId optional, quantity]; no warehouse, the server takes the supply warehouse (D122). REPLENISHMENT: sourceType, warehouseId, requiredDate, lines[materialId, quantity] | Create draft |
| `PATCH /requisitions/:id` | `procurement.requisition.prepare` | changed fields, version | Edit draft |
| `DELETE /requisitions/:id` | `procurement.requisition.prepare` | version | Delete a draft that was never submitted |
| `POST /requisitions/:id/submit` | `procurement.requisition.prepare` |  | DRAFT to SUBMITTED. Key |
| `POST /requisitions/:id/approve` | `procurement.requisition.approve` |  | SUBMITTED to APPROVED |
| `POST /requisitions/:id/reject` | `procurement.requisition.approve` | reason | SUBMITTED to DRAFT. Key |
| `POST /requisitions/:id/cancel` | `procurement.requisition.approve` | reason | DRAFT, APPROVED to CANCELLED. Key |
| `POST /requisitions/:id/release` | `procurement.requisition.approve` | lineIds, reason | PARTLY_ORDERED: give up lines that are not ordered (D153). Key |

**M1.3**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /rfqs` | `procurement.rfq.read` |  | List, search, filter, page |
| `GET /rfqs/:id` | `procurement.rfq.read` |  | Details |
| `POST /rfqs` | `procurement.rfq.manage` | requisitionId, supplierIds, dueDate, lineIds | Create draft. The server copies each line with its full quantity. 1 to 20 suppliers, each once; due date today or later (D127, D129, D131) |
| `PATCH /rfqs/:id` | `procurement.rfq.manage` | changed fields, version | Edit draft |
| `DELETE /rfqs/:id` | `procurement.rfq.manage` | version | Delete a draft that was never sent |
| `PUT /rfqs/:id/weights` | `procurement.rfq.setWeights` | price, delivery, quality (whole numbers, total 100), version | Before the first quotation; not for a cancelled RFQ |
| `POST /rfqs/:id/send` | `procurement.rfq.manage` |  | DRAFT to SENT |
| `POST /rfqs/:id/close` | `procurement.rfq.manage` | reason | SENT to CLOSED |
| `POST /rfqs/:id/cancel` | `procurement.rfq.manage` | reason | DRAFT, SENT to CANCELLED |
| `GET /rfqs/:id/comparison` | `procurement.quotation.read` |  | Scores and ranking, calculated |

**M1.5** (built 2026-12-29): the addresses without PDF. `issue` also takes `priceNote`, needed when the quotation has expired (D148). `issue`, `close-short` and `cancel` need the key and answer with `id`, `status` and `version` only. Prices and typed reasons are sent only to readers of D149.

**M1.4**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /quotations` | `procurement.quotation.read` |  | List, search, filter, page |
| `GET /quotations/:id` | `procurement.quotation.read` |  | Details |
| `POST /quotations` | `procurement.quotation.record` | rfqId, supplierId, supplierReference, validUntil, deliveryDays, deliveryCharge, lines[rfqLineId, unitPrice, discount] | Create draft, only for a SENT RFQ. The server copies materials and quantities and calculates net prices and totals |
| `PATCH /quotations/:id` | `procurement.quotation.record` | changed fields, version | Edit draft |
| `DELETE /quotations/:id` | `procurement.quotation.record` | version | Delete a draft that was never recorded |
| `POST /quotations/:id/record` | `procurement.quotation.record` | version | DRAFT to RECORDED |
| `POST /quotations/:id/withdraw` | `procurement.quotation.record` | version, reason | RECORDED to WITHDRAWN |
| `POST /quotations/:id/select` | `procurement.quotation.select` | version, reason if not ranked first | RECORDED to SELECTED |

**M1.5**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /purchase-orders` | `procurement.order.read` |  | List, search, filter, page |
| `GET /purchase-orders/:id` | `procurement.order.read` |  | Details |
| `POST /purchase-orders` | `procurement.order.prepare` | quotationId, promisedDate | Create draft. Prices are copied by the server |
| `PATCH /purchase-orders/:id` | `procurement.order.prepare` | changed fields, version | Edit draft |
| `DELETE /purchase-orders/:id` | `procurement.order.prepare` | version | Delete a draft that was never submitted |
| `POST /purchase-orders/:id/submit` | `procurement.order.prepare` |  | DRAFT to SUBMITTED |
| `POST /purchase-orders/:id/approve` | `procurement.order.approve` |  | SUBMITTED to APPROVED |
| `POST /purchase-orders/:id/reject` | `procurement.order.approve` | reason | SUBMITTED to DRAFT |
| `POST /purchase-orders/:id/issue` | `procurement.order.issue` |  | APPROVED to ISSUED. Key |
| `POST /purchase-orders/:id/close-short` | `procurement.order.close` | lineIds, reason | ISSUED, PARTLY_RECEIVED to CLOSED_SHORT. Key |
| `POST /purchase-orders/:id/cancel` | `procurement.order.close` | reason | DRAFT, APPROVED, ISSUED to CANCELLED. Refused once a line was closed short (D152). Key |
| `GET /purchase-orders/:id/pdf` | `procurement.order.read` |  | Print |

**M1.6**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /supplier-evaluations` | `procurement.evaluation.read` |  | List, search, filter, page |
| `GET /supplier-evaluations/:id` | `procurement.evaluation.read` |  | Details |
| `POST /supplier-evaluations` | `procurement.evaluation.record` | purchaseOrderId, quality, delivery, service, comment | Create draft |
| `PATCH /supplier-evaluations/:id` | `procurement.evaluation.record` | changed fields, version | Edit draft |
| `DELETE /supplier-evaluations/:id` | `procurement.evaluation.record` | version | Delete a draft that was never submitted |
| `POST /supplier-evaluations/:id/finalize` | `procurement.evaluation.finalize` |  | DRAFT to FINALIZED |

**Reports**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /reports/procurement/dashboard` | `procurement.order.read` |  |  |

**Login**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `POST /auth/login` | public | email, password |  |
| `POST /auth/logout` | logged in |  |  |
| `GET /auth/me` | logged in |  |  |
| `POST /auth/change-password` | logged in | currentPassword, newPassword |  |
| `GET /auth/sessions` | logged in |  |  |
| `DELETE /auth/sessions/:id` | logged in |  |  |

**Users**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /users` | `shared.user.manage` |  | List, search, filter, page |
| `GET /users/:id` | `shared.user.manage` |  | Details |
| `POST /users` | `shared.user.manage` | name, email, roles, projectIds, siteIds, warehouseIds | Create with a temporary password. Administrator is never combined with another role (D60) |
| `PATCH /users/:id` | `shared.user.manage` | changed fields, version | Edit |
| `POST /users/:id/reset-password` | `shared.user.manage` |  | Temporary password, must be changed |
| `POST /users/:id/deactivate` | `shared.user.manage` | reason | Ends all sessions. Never yourself, never the last active administrator (D60) |
| `POST /users/:id/activate` | `shared.user.manage` |  |  |

**Shared**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /audit-logs` | `shared.audit.read` |  | Amounts of a budget only for who may read that budget; otherwise removed, with `amountsHidden` (D113). A hidden typed reason of a quotation or order leaves `reasonHidden` (D146) |
| `GET /approvals/mine` | logged in |  | Waiting for my approval |
| `POST /attachments` | logged in | recordType, recordId, file | Stage C. Uses the permission of the record |
| `GET /attachments/:id` | logged in |  | Stage C |

### M2 Inventory

**M2.1**

The server gives each new material and warehouse its `code`, `MAT-0001` and `WH-0001` (D86). The details of a material, warehouse or user include `history`: who did what and when (D87). A user can be newly given only an existing, active warehouse (D88). Creating or editing with a name that another record of the same kind has is refused: 422 `INVALID_INPUT` on the field `name`, with the code of that record; for an inactive one the message says to activate it (D89).

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /materials` | `inventory.material.read` |  | List, search, filter, page |
| `GET /materials/:id` | `inventory.material.read` |  | Details |
| `POST /materials` | `inventory.material.manage` | name, category, unit, decimals | Create |
| `PATCH /materials/:id` | `inventory.material.manage` | changed fields, version | Edit |
| `POST /materials/:id/deactivate` | `inventory.material.manage` | reason | Blocks new work only (D61) |
| `POST /materials/:id/activate` | `inventory.material.manage` |  |  |

**M2.2**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /warehouses` | `inventory.warehouse.read` |  | List, search, filter, page |
| `GET /warehouses/:id` | `inventory.warehouse.read` |  | Details |
| `POST /warehouses` | `inventory.warehouse.manage` | name, address | Create |
| `PATCH /warehouses/:id` | `inventory.warehouse.manage` | changed fields, version | Edit |
| `POST /warehouses/:id/deactivate` | `inventory.warehouse.manage` | reason | Refused while it holds stock. Blocks new work only (D61) |
| `POST /warehouses/:id/activate` | `inventory.warehouse.manage` |  |  |
| `GET /stock-balances` | `inventory.stock.read` |  | On hand, reserved, available. No cost or value for anybody (D103, D105) |
| `GET /stock-balances/:id` | `inventory.stock.read` |  | Details with the counting opening stock and the history |
| `PUT /stock-balances/settings` | `inventory.stock.configure` | warehouseId, materialId, reorderLevel, targetLevel, version |  |
| `POST /opening-stock` | `inventory.stock.configure` | warehouseId, materialId, quantity, unitCost | Once per warehouse and material. Key. The answer holds no cost (D103) |
| `POST /opening-stock/:id/reverse` | `inventory.stock.configure` | reason | `:id` is the opening movement. Another warehouse manager (D101). Key |
| `GET /stock-movements` | `inventory.stock.read` |  |  |

**M2.3**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /goods-receipts` | `inventory.receipt.read` |  | List, search, filter, page |
| `GET /goods-receipts/:id` | `inventory.receipt.read` |  | Details |
| `POST /goods-receipts` | `inventory.receipt.prepare` | purchaseOrderId, deliveryNoteNumber, receivedDate, lines[orderLineId, delivered, accepted, rejected, reason] | Create draft |
| `PATCH /goods-receipts/:id` | `inventory.receipt.prepare` | changed fields, version | Edit draft |
| `DELETE /goods-receipts/:id` | `inventory.receipt.prepare` | version | Delete a draft that was never submitted |
| `POST /goods-receipts/:id/post` | `inventory.receipt.post` | version | DRAFT to POSTED. Key |
| `POST /goods-receipts/:id/reverse` | `inventory.receipt.reverse` | version, reason | POSTED to REVERSED. Key |

**M2.4**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /material-issues` | `inventory.issue.read` |  | List, search, filter, page |
| `GET /material-issues/:id` | `inventory.issue.read` |  | Details |
| `POST /material-issues` | `inventory.issue.prepare` | siteRequestId, vehicleNumber, replacesDiscrepancyId, correctsId, lines[requestLineId, quantity] | Create draft |
| `PATCH /material-issues/:id` | `inventory.issue.prepare` | changed fields, version | Edit draft |
| `DELETE /material-issues/:id` | `inventory.issue.prepare` | version | Delete a draft that was never submitted |
| `POST /material-issues/:id/dispatch` | `inventory.issue.dispatch` | version | DRAFT to DISPATCHED. Key |
| `POST /material-issues/:id/reverse` | `inventory.issue.reverse` | version, reason | DISPATCHED to REVERSED. Key |
| `GET /reservations/requests/:id` | `inventory.stock.read` |  | Each line of one request: free stock, reserved, being bought, unclaimed shortage, sent (D159) |
| `POST /reservations` | `inventory.stock.reserve` | siteRequestLineId, quantity, version of the request | Reserves free stock for the unclaimed shortage (D159). Key |

**M2.4** (built 2026-12-29): without export, `replacesDiscrepancyId` and `GET /reservations` as a list. `dispatch`, `reverse` and `POST /reservations` need the key; the first two answer with `id`, `status` and `version` only, the last with `siteRequestId`, `siteRequestLineId` and `version`. No answer of these addresses holds a cost.
| `GET /transit-discrepancies` | `inventory.discrepancy.read` |  |  |
| `GET /transit-discrepancies/:id` | `inventory.discrepancy.read` |  |  |
| `POST /transit-discrepancies/:id/confirm-found` | `inventory.discrepancy.confirmFound` | note | OPEN to FOUND. Key |
| `POST /transit-discrepancies/:id/decide` | `inventory.discrepancy.decide` | decision, note | OPEN, FOUND to LOSS_AUTHORIZED or RETURNED_TO_STOCK. Key |
| `POST /transit-discrepancies/:id/reverse` | `inventory.discrepancy.reverse` | reason | LOSS_AUTHORIZED to FOUND, or to OPEN when no warehouse manager had confirmed the goods (D167). Key |

**M2.5**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /warehouse-transfers` | `inventory.transfer.read` |  | List, search, filter, page |
| `GET /warehouse-transfers/:id` | `inventory.transfer.read` |  | Details |
| `POST /warehouse-transfers` | `inventory.transfer.prepare` | fromWarehouseId, toWarehouseId, materialId, quantity, correctsId | Create draft |
| `PATCH /warehouse-transfers/:id` | `inventory.transfer.prepare` | changed fields, version | Edit draft |
| `DELETE /warehouse-transfers/:id` | `inventory.transfer.prepare` | version | Delete a draft that was never submitted |
| `POST /warehouse-transfers/:id/dispatch` | `inventory.transfer.dispatch` |  | DRAFT to DISPATCHED. Key |
| `POST /warehouse-transfers/:id/receive` | `inventory.transfer.receive` | receivedQuantity, missingQuantity, reason | DISPATCHED to RECEIVED. Key |
| `POST /warehouse-transfers/:id/reverse` | `inventory.transfer.reverse` | reason | DISPATCHED, RECEIVED to REVERSED or DISPATCHED. Key |

**M2.6**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /stock-adjustments` | `inventory.adjustment.read` |  | List, search, filter, page |
| `GET /stock-adjustments/:id` | `inventory.adjustment.read` |  | Details |
| `POST /stock-adjustments` | `inventory.adjustment.prepare` | warehouseId, materialId, countedQuantity, reason | Create draft |
| `PATCH /stock-adjustments/:id` | `inventory.adjustment.prepare` | changed fields, version | Edit draft |
| `DELETE /stock-adjustments/:id` | `inventory.adjustment.prepare` | version | Delete a draft that was never submitted |
| `POST /stock-adjustments/:id/post` | `inventory.adjustment.post` |  | DRAFT to POSTED. Key |

**M2.7**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /return-receipts` | `inventory.returnReceipt.read` |  | List, search, filter, page |
| `GET /return-receipts/:id` | `inventory.returnReceipt.read` |  | Details |
| `POST /return-receipts` | `inventory.returnReceipt.prepare` | siteReturnId, usable, unusable, missing, reason | Create draft |
| `PATCH /return-receipts/:id` | `inventory.returnReceipt.prepare` | changed fields, version | Edit draft |
| `DELETE /return-receipts/:id` | `inventory.returnReceipt.prepare` | version | Delete a draft that was never submitted |
| `POST /return-receipts/:id/post` | `inventory.returnReceipt.post` |  | DRAFT to POSTED. Key |
| `POST /return-receipts/:id/reverse` | `inventory.returnReceipt.reverse` | reason | POSTED to REVERSED. Key |

**Reports**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /reports/inventory/replenishment` | `inventory.stock.read` |  | Suggestions. The screen opens a prefilled requisition |
| `GET /reports/inventory/dashboard` | `inventory.stock.read` |  |  |

### M3 Site

**M3.1**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /projects` | `site.project.read` |  | Only assigned projects |
| `GET /projects/:id` | `site.project.read` |  |  |
| `POST /projects` | `site.project.create` | name, client, location, dates, first site | Create |
| `PATCH /projects/:id` | `site.project.manage` | changed fields, version |  |
| `POST /projects/:id/change-status` | `site.project.manage` | status, reason | PLANNED to ACTIVE. ACTIVE to ON_HOLD and back (D62). ACTIVE to COMPLETED only when all sites are closed (D58). COMPLETED to ACTIVE |
| `GET /projects/:id/sites` | `site.project.read` |  |  |
| `POST /projects/:id/sites` | `site.project.manage` | name, address |  |
| `PATCH /sites/:id` | `site.project.manage` | name, address, phases, version | Phases: name, status, progress (D93). Only an ACTIVE site of a project that is not COMPLETED (D95) |
| `POST /sites/:id/close` | `site.project.manage` | reason | ACTIVE or UNDER_CORRECTION to CLOSED. Refused while it holds material, or a request, delivery, missing quantity or return is unfinished (D58) |
| `POST /sites/:id/open-for-correction` | `site.project.manage` | reason | CLOSED to UNDER_CORRECTION. Refused while the project is COMPLETED (D59) |

**M3.2**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /material-plans` | `site.plan.read` |  | List, search, filter, page |
| `GET /material-plans/:id` | `site.plan.read` |  | Details |
| `POST /material-plans` | `site.plan.prepare` | siteId, lines[phaseId, materialId, quantity, wasteLimit] | Create draft |
| `PATCH /material-plans/:id` | `site.plan.prepare` | changed fields, version | Edit draft |
| `DELETE /material-plans/:id` | `site.plan.prepare` | version | Delete a draft that was never submitted |
| `POST /material-plans/:id/submit` | `site.plan.prepare` |  | DRAFT to SUBMITTED |
| `POST /material-plans/:id/approve` | `site.plan.approve` |  | SUBMITTED to APPROVED |
| `POST /material-plans/:id/reject` | `site.plan.approve` | reason | SUBMITTED to DRAFT |
| `POST /material-plans/:id/request-revision` | `site.plan.prepare` | lines, reason | APPROVED to APPROVED (revision waiting) |
| `POST /material-plans/:id/decide-revision` | `site.plan.approve` | approve or reject, reason | APPROVED (revision waiting) to APPROVED. Key |
| `POST /material-plans/:id/cancel` | `site.plan.prepare` | reason | DRAFT to CANCELLED |

**M3.3**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /site-requests` | `site.request.read` |  | List, search, filter, page |
| `GET /site-requests/:id` | `site.request.read` |  | Details |
| `POST /site-requests` | `site.request.prepare` | materialPlanId, warehouseId, priority, requiredDate, lines[planLineId, quantity] | Create draft |
| `PATCH /site-requests/:id` | `site.request.prepare` | changed fields, version | Edit draft |
| `DELETE /site-requests/:id` | `site.request.prepare` | version | Delete a draft that was never submitted |
| `POST /site-requests/:id/submit` | `site.request.prepare` |  | DRAFT to SUBMITTED |
| `POST /site-requests/:id/approve` | `site.request.approve` | estimated price, only for a material never bought (D54) | SUBMITTED to APPROVED. Key |
| `POST /site-requests/:id/reject` | `site.request.approve` | reason | SUBMITTED to DRAFT |
| `POST /site-requests/:id/close` | `site.request.close` | reason | APPROVED, PARTLY_DELIVERED to CLOSED. Key |
| `POST /site-requests/:id/cancel` | `site.request.prepare` | reason | DRAFT, SUBMITTED to CANCELLED |

**M3.4**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /site-receipts` | `site.receipt.read` |  |  |
| `GET /site-receipts/:id` | `site.receipt.read` |  |  |
| `POST /site-receipts` | `site.receipt.confirm` | materialIssueId, receivedDate, lines[issueLineId, accepted, missing, reason] | Confirms and posts in one step. Key |
| `POST /site-receipts/:id/reverse` | `site.receipt.reverse` | reason | POSTED to REVERSED. Key |
| `GET /site-balances` | `site.stock.read` |  |  |

**M3.5**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /consumptions` | `site.usage.read` |  | List, search, filter, page |
| `GET /consumptions/:id` | `site.usage.read` |  | Details |
| `POST /consumptions` | `site.usage.post` | planLineId, quantity, usedDate, activity | Create draft |
| `PATCH /consumptions/:id` | `site.usage.post` | changed fields, version | Edit draft |
| `DELETE /consumptions/:id` | `site.usage.post` | version | Delete a draft that was never submitted |
| `POST /consumptions/:id/post` | `site.usage.post` |  | DRAFT to POSTED. Key |
| `POST /consumptions/:id/reverse` | `site.usage.reverse` | reason | POSTED to REVERSED. Key |

**M3.6**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /wastes` | `site.usage.read` |  | List, search, filter, page |
| `GET /wastes/:id` | `site.usage.read` |  | Details |
| `POST /wastes` | `site.usage.post` | planLineId, quantity, wasteDate, reason | Create draft |
| `PATCH /wastes/:id` | `site.usage.post` | changed fields, version | Edit draft |
| `DELETE /wastes/:id` | `site.usage.post` | version | Delete a draft that was never submitted |
| `POST /wastes/:id/post` | `site.usage.post` |  | DRAFT to POSTED. Key |
| `POST /wastes/:id/reverse` | `site.usage.reverse` | reason | POSTED to REVERSED. Key |

**M3.7**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /site-returns` | `site.return.read` |  | List, search, filter, page |
| `GET /site-returns/:id` | `site.return.read` |  | Details |
| `POST /site-returns` | `site.return.dispatch` | siteId, warehouseId, materialId, quantity, reason, correctsId | Create draft |
| `PATCH /site-returns/:id` | `site.return.dispatch` | changed fields, version | Edit draft |
| `DELETE /site-returns/:id` | `site.return.dispatch` | version | Delete a draft that was never submitted |
| `POST /site-returns/:id/dispatch` | `site.return.dispatch` |  | DRAFT to DISPATCHED. Key |
| `POST /site-returns/:id/reverse` | `site.return.reverse` | reason | DISPATCHED to REVERSED. Key |

**Reports**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /reports/site/variance` | `site.usage.read` |  | Plan against use and waste |
| `GET /reports/site/dashboard` | `site.usage.read` |  |  |

**Shared**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /health` | public |  | Server and database are working |

### M4 Finance

**M4.1**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /budgets` | `finance.budget.read` |  | List, search, filter, page |
| `GET /budgets/:id` | `finance.budget.read` |  | Details |
| `POST /budgets` | `finance.budget.prepare` | projectId, categories[category, amount] | Create draft |
| `PATCH /budgets/:id` | `finance.budget.prepare` | changed fields, version | Edit draft |
| `DELETE /budgets/:id` | `finance.budget.prepare` | version | Delete a draft that was never submitted |
| `POST /budgets/:id/submit` | `finance.budget.prepare` | version | DRAFT to SUBMITTED |
| `POST /budgets/:id/approve` | `finance.budget.approve` | version | SUBMITTED to APPROVED |
| `POST /budgets/:id/reject` | `finance.budget.approve` | version, reason | SUBMITTED to DRAFT |
| `POST /budgets/:id/cancel` | `finance.budget.prepare` | version, reason | DRAFT to CANCELLED |
| `GET /projects/:id/budget-position` | `finance.budget.read` |  | Budget, cost, commitments, available. **Not built** until costs and commitments exist (D111) |
| `GET /budget-overrides` | `finance.budget.read` |  |  |
| `POST /budget-overrides` | `finance.override.request` | sourceType, sourceId, reason | The server calculates the shortfall |
| `POST /budget-overrides/:id/approve` | `finance.override.decide` |  | REQUESTED to APPROVED |
| `POST /budget-overrides/:id/reject` | `finance.override.decide` | reason | REQUESTED to REJECTED |

**M4.2**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /invoices` | `finance.invoice.read` |  | List, search, filter, page |
| `GET /invoices/:id` | `finance.invoice.read` |  | Details |
| `POST /invoices` | `finance.invoice.record` | supplierId, supplierInvoiceNumber, purchaseOrderId, dates, deliveryCharge, lines[orderLineId, quantity, unitPrice] | Create draft |
| `PATCH /invoices/:id` | `finance.invoice.record` | changed fields, version | Edit. A matched or mismatched invoice becomes DRAFT and its match result is cleared |
| `DELETE /invoices/:id` | `finance.invoice.record` | version | Delete a draft that was never submitted |
| `POST /invoices/:id/submit` | `finance.invoice.record` |  | DRAFT, MISMATCH to MATCHED or MISMATCH. Key |
| `POST /invoices/:id/cancel` | `finance.invoice.record` | reason | DRAFT, MATCHED, MISMATCH to CANCELLED |
| `POST /invoices/:id/approve` | `finance.invoice.approve` |  | MATCHED to APPROVED. Key |
| `POST /invoices/:id/void` | `finance.invoice.void` | reason | APPROVED to VOID. Key |

**M4.3**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /invoice-disputes` | `finance.invoice.read` |  |  |
| `GET /invoice-disputes/:id` | `finance.invoice.read` |  |  |
| `POST /invoice-disputes` | `finance.dispute.manage` | invoiceId, reasonCode, description | Opens the dispute |
| `PATCH /invoice-disputes/:id` | `finance.dispute.manage` | description, version | While open |
| `POST /invoice-disputes/:id/resolve` | `finance.dispute.resolve` | result, note | OPEN to RESOLVED |
| `POST /invoice-disputes/:id/cancel` | `finance.dispute.manage` | reason | OPEN to CANCELLED |

**M4.4**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /payments` | `finance.payment.read` |  | List, search, filter, page |
| `GET /payments/:id` | `finance.payment.read` |  | Details |
| `POST /payments` | `finance.payment.prepare` | invoiceId, amount, paidDate, method, reference | Create draft |
| `PATCH /payments/:id` | `finance.payment.prepare` | changed fields, version | Edit draft |
| `DELETE /payments/:id` | `finance.payment.prepare` | version | Delete a draft that was never submitted |
| `POST /payments/:id/post` | `finance.payment.post` |  | DRAFT to POSTED. Key |
| `POST /payments/:id/reverse` | `finance.payment.reverse` | reason | POSTED to REVERSED. Key |

**M4.5**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /material-expenses` | `finance.expense.read` |  | List, search, filter, page |
| `GET /material-expenses/:id` | `finance.expense.read` |  | Details |
| `POST /material-expenses` | `finance.expense.record` | projectId, type, amount, expenseDate, description | Create draft |
| `PATCH /material-expenses/:id` | `finance.expense.record` | changed fields, version | Edit draft |
| `DELETE /material-expenses/:id` | `finance.expense.record` | version | Delete a draft that was never submitted |
| `POST /material-expenses/:id/submit` | `finance.expense.record` |  | DRAFT to SUBMITTED |
| `POST /material-expenses/:id/approve` | `finance.expense.approve` |  | SUBMITTED to APPROVED. Key |
| `POST /material-expenses/:id/reject` | `finance.expense.approve` | reason | SUBMITTED to DRAFT |
| `POST /material-expenses/:id/reverse` | `finance.expense.reverse` | reason | APPROVED to REVERSED. Key |
| `POST /material-expenses/:id/cancel` | `finance.expense.record` | reason | DRAFT to CANCELLED |

**M4.6**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /budget-revisions` | `finance.budget.read` |  | List, search, filter, page |
| `GET /budget-revisions/:id` | `finance.budget.read` |  | Details |
| `POST /budget-revisions` | `finance.budget.prepare` | budgetId, categories, reason | Create draft |
| `PATCH /budget-revisions/:id` | `finance.budget.prepare` | changed fields, version | Edit draft |
| `DELETE /budget-revisions/:id` | `finance.budget.prepare` | version | Delete a draft that was never submitted |
| `POST /budget-revisions/:id/submit` | `finance.budget.prepare` |  | DRAFT to SUBMITTED |
| `POST /budget-revisions/:id/approve` | `finance.budget.approve` |  | SUBMITTED to APPROVED. Key |
| `POST /budget-revisions/:id/reject` | `finance.budget.approve` | reason | SUBMITTED to DRAFT |
| `POST /budget-revisions/:id/cancel` | `finance.budget.prepare` | reason | DRAFT to CANCELLED |

**Reports**

| Endpoint | Permission | Sends | Notes |
|---|---|---|---|
| `GET /projects/:id/cost-summary` | `finance.cost.read` |  | All figures in 08, section 7 |
| `GET /reports/finance/aging` | `finance.invoice.read` |  |  |
| `GET /reports/finance/stock-value` | `finance.cost.read` |  |  |
| `GET /reports/finance/reconciliation` | `finance.reconciliation.run` |  |  |
| `GET /reports/finance/dashboard` | `finance.invoice.read` |  |  |

## 5. Service contracts between modules

Rules for all of them:

- Every method that writes takes the `session` of the open transaction as its last input. It **never** opens or finishes a transaction itself.
- Without a session, it refuses to write.
- Inputs use whole thousandths and whole cents.
- A broken rule throws one of the errors in section 2. It never returns "false".
- **This section is the written contract.** There are no separate contract files (D55 S3). A comment above each method repeats its inputs, result and errors, and contract tests prove that the fake and the real service follow it.
- A module never reaches another module's data by a side road: no import of its models, no `populate` or `$lookup` into its collections, no `mongoose.model("...")` with its model name (D55 S5).
- A change to a contract needs approval from its owner and every user of it.

### M1 OrderRecords, RequisitionRecords, SupplierRecords

| Method | Gives back | Can refuse with | Used by |
|---|---|---|---|
| `OrderRecords.getLine(lineId, session)` | Net price, quantities, request line, project | `NOT_FOUND` | M2, M4 |
| `OrderRecords.getForReceipt(orderId, session)` (added with M2.3) | Number, status, warehouse, day of issue, supplier and lines with quantities. No price. Read only | `NOT_FOUND` | M2 |
| `OrderRecords.lockForReceipt(orderId, session)` (added with M2.3) | The same. Writes the order, so that cancel and close short at the same moment conflict with a receipt | `NOT_FOUND`, `WRONG_STATUS` | M2 |
| `OrderRecords.addAccepted(lineId, quantity, session)` | New accepted total, and `released`: how much active allocation ended with it. 0 for refill, or when the request is closed (D58) | `EXCEEDS_ORDER`, `WRONG_STATUS` | M2 |
| `OrderRecords.removeAccepted(lineId, quantity, released, session)` | New accepted total, and `restored`: how much allocation is active again. 0 when the order or the request is closed (D58) | `HAS_DEPENDENT_RECORDS` if already billed | M2 |
| `OrderRecords.addBilled(lineId, quantity, session)`, `removeBilled` | New billed total | `EXCEEDS_ACCEPTED` | M4 |
| `OrderRecords.addBilledDelivery(orderId, cents, session)`, `removeBilledDelivery` | Unbilled charge | `MATCH_FAILED` | M4 |
| `OrderRecords.getUnbilledDelivery(projectId, session)` | Cents for the orders of this project, also when their site request is closed (D63). An order counts from issue until it is cancelled, or until nothing more can be billed: nothing outstanding and everything accepted is billed | | M4 |
| `OrderRecords.getOrderedPrices(projectId, session)` (added with M1.5, widened with M2.3) | `lines`: request line, quantity and order price of what was bought for site requests and has not reached the site: still to be delivered by an issued order, or accepted into the warehouse for the request. Read only | | M4 |
| `OrderRecords.projectOf(orderId)` (added with M1.5) | Project ID, or null. Read only | | Audit log |
| `RequestRecords.getCommitted` | Its third argument `ordered` (added with M1.5) is the answer of `getOrderedPrices`: that quantity counts at the order price | | M4 |
| `OrderRecords.getOpenRefill(warehouseId, materialId)` | Outstanding on issued orders **minus** the active allocation of site requests | | M2 |
| `RequisitionRecords.endClaims(requestLineIds, session)` | For each line, the active allocation that ended. A second call gives 0 (D58) | | M3 |
| `OrderRecords.getCheckFigures()`, `RequisitionRecords.getCheckFigures()` | Accepted and billed for each order line, claimed for each request line. Read only | | M4 |
| `ProcurementApprovals.getWaitingApprovals(user)` | Read only, see below | | Shared page |
| `RequisitionRecords.getUnorderedRefill(warehouseId, materialId)` | Quantity approved but not ordered | | M2 |
| `SupplierRecords.requireActive(supplierId)` | Supplier | `NOT_FOUND`, `WRONG_STATUS` | M1 |

### M2 MaterialRecords, StockRecords, TransitRecords

| Method | Gives back | Can refuse with | Used by |
|---|---|---|---|
| `MaterialRecords.requireActive(materialId)` | Code, name, unit, decimals. **Only for new work** (D61) | `NOT_FOUND`, `WRONG_STATUS` | M1, M3 |
| `MaterialRecords.get(materialId)` | The same, also for an inactive material. For finishing and correcting existing work. Read only (D61) | `NOT_FOUND` | M1, M3, M4 |
| `StockRecords.getAvailable(warehouseId, materialId)` | On hand, reserved, available | | M1, M3 |
| `StockRecords.requireActiveWarehouse(warehouseId)` | Code and name. **Only for new work** (D61). Read only (D58) | `NOT_FOUND`, `WRONG_STATUS` | M1, M3 |
| `StockRecords.getReceiptFacts(orderIds)` | For each order: received dates, accepted and rejected quantity. No prices, no people. Read only (D58) | | M1 |
| `StockRecords.getCheckFigures()`, `TransitRecords.getCheckFigures()` | On hand, reserved and accepted. Quantity on the way. Read only (D58) | | M4 |
| `InventoryApprovals.getWaitingApprovals(user)` | Read only, see below | | Shared page |
| `StockRecords.reserve(requestLine, quantity, session)` | Quantity really reserved, may be less | | M3 |
| `StockRecords.release(requestLine, quantity, session)` | What the line still holds | `EXCEEDS_REQUEST` (more than it holds) | M3 |
| `StockRecords.receive(event, session)` | New balance | `DUPLICATE_NUMBER` | M2 |
| `StockRecords.reverseReceipt(source, session)` (added with M2.3) | New balance. Takes back what one receipt line added, never reserved stock | `NOT_FOUND`, `ALREADY_REVERSED`, `INSUFFICIENT_STOCK` | M2 |
| `StockRecords.getWarehouse(warehouseId)` | Code and name, also inactive. Read only | `NOT_FOUND` | M2, M4 |
| `StockRecords.lockWarehouse(warehouseId, session)` | Nothing. Call before posting into a warehouse | `WRONG_STATUS` | M2 |
| `StockRecords.reverseOpening(movementId, userId, session)` | What was reversed | `NOT_FOUND`, `ALREADY_REVERSED`, `HAS_DEPENDENT_RECORDS` | M2 |
| `MaterialRecords.markUsed(materialId, session)` | The material. Locks unit and decimals (D14) | `WRONG_STATUS` | M2, later M1 and M3 |
| `CostingService.getStockValues(places)` | Quantity and value of warehouse stock. Read only | | M4 |
| `StockRecords.dispatch(event, session)` | New balance and `releasedReservation`. Uses the reservation of the request line first, then free stock | `INSUFFICIENT_STOCK`, `DUPLICATE_NUMBER` | M2 |
| `StockRecords.reverseDispatch(source, session)` (added with M2.4) | New balance. Brings one dispatched line back as free stock | `NOT_FOUND`, `ALREADY_REVERSED` | M2 |
| `TransitRecords.confirmIssue(issueId, lines, session)` | Discrepancies created | `WRONG_STATUS`, `EXCEEDS_REQUEST` | M3 |
| `TransitRecords.undoConfirm(issueId, session)` | Nothing. Cancels the missing-delivery records without a decision (D162, D163) | `HAS_DEPENDENT_RECORDS` | M3 |
| `TransitRecords.getIssue(issueId, session)` (added with M3.4) | Status, places, dispatcher and lines. Read only | `NOT_FOUND` | M3 |
| `TransitRecords.getReported(siteReceiptId)` (added with M3.4) | The missing-delivery records of one site receipt. Read only | | M3 |
| `SiteStockRecords.reverseReceipt(event, session)` (added with M3.4) | New site balance | `HAS_DEPENDENT_RECORDS` | M3 |
| `ProjectRecords.lockOpenSite(siteId, session)` (added with M3.4) | The site. For finishing or correcting what is on the way: project active or on hold, site active or under correction. Conflicts with closing | `NOT_FOUND`, `WRONG_STATUS` | M2, M3 |

### M3 ProjectRecords, RequestRecords, SiteStockRecords, SiteReturnRecords

| Method | Gives back | Can refuse with | Used by |
|---|---|---|---|
| `ProjectRecords.requireActiveSite(siteId, { allowCorrection, allowOnHold })` | Site and project. Without options: site ACTIVE and project ACTIVE, for a normal dispatch. `allowCorrection`: also a site UNDER_CORRECTION, only to post or reverse a return receipt, never for a dispatch (D59). `allowOnHold`: also a project ON_HOLD, for a return receipt, a reversal, or a dispatch with a valid `correctsId` (D62) | `NOT_FOUND`, `WRONG_STATUS` | M2 |
| `ProjectRecords.requireActiveProject(projectId, { allowOnHold })` | Code and name. Read only (D58). M1 calls it before new purchasing for a project. M4 uses `allowOnHold` for an expense that already happened (D62) | `NOT_FOUND`, `WRONG_STATUS` | M1, M4 |
| `RequestRecords.getCheckFigures()`, `SiteStockRecords.getCheckFigures()` | Being bought and reserved for each request line. Quantity by site and material. Read only (D58) | | M4 |
| `SiteApprovals.getWaitingApprovals(user)` | Read only, see below | | Shared page |
| `ProjectRecords.getSite(siteId, session)` | Site, project and phases. Read only | `NOT_FOUND` | M3 |
| `ProjectRecords.lockActiveSite(siteId, session, { allowPlanned, allowOnHold })` | The same. Call before adding or submitting work for a site: it conflicts with closing the site (F059). `allowPlanned` for a material plan (D119), `allowOnHold` for a correct dispatch (M2.4) | `NOT_FOUND`, `WRONG_STATUS` | M3 |
| `ProjectRecords.requireAssignableProject(projectId)`, `requireAssignableSite(siteId)` | The project or site, when it may be given to a user (D94). Read only | `NOT_FOUND`, `WRONG_STATUS` | Shared users |
| `ProjectRecords.sitesOfProjects(projectIds)`, `projectsOfSites(siteIds)` | IDs, for `ScopeService` (D92). Read only | | Shared scope |
| `RequestRecords.getLine(lineId, session)` | All quantities, site, project, request version | `NOT_FOUND` | M1, M2 |
| `RequestRecords.getLines(siteRequestId, session)` (added with M2.4) | Every line of one request, as `getLine` | `NOT_FOUND` | M2 |
| `RequestRecords.addRequisitioned(lineId, quantity, session)`, `removeRequisitioned` | Open shortage. Remove gets `released`, add gets `restored` or the submitted quantity, never the original one (D57, D58) | `EXCEEDS_REQUEST`, `WRONG_STATUS` if the request is closed | M1, M2 |
| `RequestRecords.addReserved(lineId, quantity, session)`, `removeReserved` | Open quantity. M2 reserves exactly `released`. Rejected goods and goods for a closed request are never reserved. Same transaction as `addAccepted` | `EXCEEDS_REQUEST` | M2 |
| `RequestRecords.addDispatched(lineId, quantity, session)`, `removeDispatched` | Open quantity | `EXCEEDS_REQUEST`, `DISCREPANCY_OPEN` | M2 |
| `RequestRecords.addReceived(lineId, quantity, session)`, `removeReceived` | Open quantity | `EXCEEDS_REQUEST` | M3 |
| `RequestRecords.addLost(lineId, quantity, session)`, `removeLost`, `addBroughtBack`, `removeBroughtBack` | Open quantity. If the request is closed, a quantity that comes back is added to `closedQuantity` and never becomes a shortage (D58) | | M2 |
| `RequestRecords.setExpectedPrice(lineId, cents, session)` | Not called today. Issuing an order does **not** call it: the budget position prices the ordered quantity from `OrderRecords.getOrderedPrices` (D154) | | |
| `RequestRecords.getCommitted(projectId, session)` | Undelivered quantity x expected price; of a closed request only what is still on the way | | M4 |
| `SiteStockRecords.receive / use / waste / sendBack(event, session)` | New site balance | `INSUFFICIENT_STOCK` | M3 |
| `SiteReturnRecords.markReceived(returnId, session)`, `undoReceived` | Return details | `WRONG_STATUS` | M2 |

### M4 CostingService, BudgetRecords

| Method | Gives back | Can refuse with | Used by |
|---|---|---|---|
| `CostingService.record(event, session)` | Cost entry ID | `DUPLICATE_NUMBER`, `INSUFFICIENT_STOCK` | M2, M3 |
| `CostingService.reverse(source, session)` | New cost entry ID | `ALREADY_REVERSED`, `HAS_DEPENDENT_RECORDS` | M2, M3 |
| `CostingService.getProjectFigures(projectId, session)` | All figures in `08_MATERIAL_COSTING.md`, section 7 | | M4 |
| `CostingService.getExpectedPrice(materialId)` | Latest purchase price, or no value | | M3 |
| `BudgetRecords.requireApprovedBudget(projectId, session)` | Budget ID and total of the APPROVED budget. Read only | `WRONG_STATUS` without one (D64) | M1, M3, later |
| `ProjectRecords.get(projectId)` | Code, name, status. Read only | `NOT_FOUND` | M4 |
| `ProjectRecords.lockOpenProject(projectId, session)` | Nothing. Marks the project as used, refuses a completed one (D110) | `NOT_FOUND`, `WRONG_STATUS` | M4 |
| `BudgetRecords.checkAndHold(projectId, extraCents, source, session)` | Available amount. Never called for a refill order (D64) | `BUDGET_EXCEEDED` with the shortfall. `WRONG_STATUS` if the project has no approved budget. This cannot be overridden (D64) | M1, M3 |
| `BudgetRecords.getPosition(projectId, session)` | Total, committed, used and available of the approved budget. Read only (D118) | `WRONG_STATUS` without one | M3, M4 |
| `FinanceApprovals.getWaitingApprovals(user)` | Read only, see below | | Shared page |

`CostingService.record` follows the event in `08_MATERIAL_COSTING.md`, section 3.

### Read-only methods (D58)

These methods let a module **see** what it needs. They never change data, never open a transaction, and return plain values, never a database document.

| Method | Who may cause the call | How ownership and permission are kept |
|---|---|---|
| `requireActiveWarehouse`, `requireActiveProject`, `MaterialRecords.get` | Anybody who may save the form | The calling action has already checked the user's places with `ScopeService`. Only code and name come back |
| `getReceiptFacts` | Users with `procurement.supplier.read` | M1 sends only orders of its own supplier. The page shows rates for the supplier, no single receipt |
| `getCheckFigures` | Users with `finance.reconciliation.run` only | Each owner calculates its own numbers and first checks its own totals. M4 only compares |
| `getWaitingApprovals(user)` | Every logged-in user | The **owner** filters: only documents the user may approve, in the user's places, and not prepared by the same user. Gives type, number, date and link |

An automatic test (T-G11) will check that none of them writes. A permission is checked on the route, and again by the owner where a `user` is given.

### Methods IC2 needs, and their fields (F15, D82)

**Accepted by the user, 2026-12-26 (D82).**

The 35 methods of the forward flow, from site request to payment, have a fake and contract tests. Reversals, cancel, close, returns, transfers, replenishment and dashboards are not among them.

Names: `...Id` is an ID, `...Quantity` and `quantity` are whole thousandths, `...Cents` is whole cents. An event's source is `sourceType`, `sourceId`, `sourceLineId`.

| Method | Takes | Gives back |
|---|---|---|
| `OrderRecords.getLine` | orderLineId | orderLineId, orderId, orderStatus, supplierId, projectId (null for refill), warehouseId, requisitionLineId, siteRequestLineId, materialId, netUnitPriceCents, orderedQuantity, acceptedQuantity, billedQuantity, closedQuantity |
| `OrderRecords.addAccepted` | orderLineId, quantity | acceptedQuantity, released |
| `OrderRecords.addBilled` | orderLineId, quantity | billedQuantity |
| `OrderRecords.addBilledDelivery` | orderId, cents | unbilledCents of the order |
| `OrderRecords.getUnbilledDelivery` | projectId | unbilledCents |
| `OrderRecords.getCheckFigures` | | orderLines: orderLineId, acceptedQuantity, billedQuantity |
| `RequisitionRecords.getCheckFigures` | | requestLines: siteRequestLineId, claimedQuantity |
| `SupplierRecords.requireActive` | supplierId | supplierId, code, name |
| `MaterialRecords.get`, `requireActive` | materialId | materialId, code, name, unit, decimals |
| `StockRecords.requireActiveWarehouse` | warehouseId | warehouseId, code, name |
| `StockRecords.reserve` | requestLine: siteRequestId, siteRequestLineId, warehouseId, materialId; quantity | reservedQuantity: what was reserved now |
| `StockRecords.receive` | event: source, warehouseId, materialId, quantity, orderLineId (goods receipt) | onHandQuantity, reservedQuantity |
| `StockRecords.dispatch` | event: source, warehouseId, materialId, quantity, siteRequestLineId | onHandQuantity, reservedQuantity, releasedReservation |
| `StockRecords.reverseDispatch` | source: sourceType, sourceId, sourceLineId, userId | onHandQuantity, reservedQuantity |
| `StockRecords.getCheckFigures` | | balances: warehouseId, materialId, onHandQuantity, reservedQuantity. acceptedLines: orderLineId, acceptedQuantity |
| `TransitRecords.confirmIssue` | issueId; lines: issueLineId, acceptedQuantity, missingQuantity, missingReason. Every line of the issue, accepted + missing = dispatched | discrepancies: issueLineId, materialId, missingQuantity |
| `TransitRecords.getCheckFigures` | | onTheWay: materialId, quantity |
| `ProjectRecords.requireActiveProject` | projectId, { allowOnHold } | projectId, code, name |
| `ProjectRecords.requireActiveSite` | siteId, { allowCorrection, allowOnHold } | siteId, projectId, siteName, projectName |
| `RequestRecords.getLine` | siteRequestLineId | the line's fields in `04_DATA_MODEL.md` with its material, siteRequestId, requestNumber, requestStatus, siteId, projectId, warehouseId, and shortageQuantity |
| `RequestRecords.addRequisitioned`, `removeRequisitioned`, `addReserved`, `removeReserved` | siteRequestLineId, quantity | shortageQuantity |
| `RequestRecords.addDispatched`, `removeDispatched` | siteRequestLineId, quantity | openQuantity: still to be sent |
| `RequestRecords.addReceived` | siteRequestLineId, quantity | openQuantity: still on the way |
| `RequestRecords.setExpectedPrice` | siteRequestLineId, cents | nothing |
| `RequestRecords.getCommitted` | projectId | committedCents |
| `RequestRecords.getCheckFigures` | | requestLines: siteRequestLineId, requisitionedQuantity, reservedQuantity |
| `SiteStockRecords.receive` | event: source, siteId, materialId, quantity | onHandQuantity |
| `SiteStockRecords.getCheckFigures` | | balances: siteId, materialId, onHandQuantity |
| `CostingService.record` | event: `08_MATERIAL_COSTING.md`, section 3 | costEntryId |
| `CostingService.getExpectedPrice` | materialId | unitPriceCents, or null |
| `CostingService.getProjectFigures` | projectId | allocatedMaterialCostCents, usableReturnCents, netMaterialCostCents, consumptionCents, wasteCents, returnLossCents, materialExpenseCents, projectTotalCostCents, supplierLiabilityCents, paymentCents |
| `BudgetRecords.checkAndHold` | projectId, extraCents, source: sourceType, sourceId | availableCents left after it. `BUDGET_EXCEEDED` carries shortfallCents |

### Shared

| Method | Owner | Meaning |
|---|---|---|
| `TransactionRunner.run(work)` | M4 | Opens the transaction, gives `session`, repeats on a temporary conflict, commits or cancels everything |
| `AuditService.write(entry, session)` | M1 | Success, inside the transaction |
| `AuditService.writeRefused(entry)` | M1 | Refusal or failure, saved separately, so it survives a rollback (F008). Not used for a repeated click (`WRONG_STATUS`, `OLD_VERSION`) |
| `ScopeService.requireProject / requireSite / requireWarehouse(user, id)` | M1 | `NOT_FOUND` when outside the user's scope |
| `NumberService.next(type)` | M2 | Next document number |
| `Quantity`, `Money` | M2, M4 | Read, check, calculate, display |
