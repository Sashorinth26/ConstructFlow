# Database schema and ERD

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).** No application code before "Coding allowed: YES".

40 collections in one MongoDB database. Each has one owner. Only the owner's code writes to it.

## 1. How to read this

| Word | Meaning |
|---|---|
| quantity | Whole number of thousandths. 1.5 m³ is saved as 1500 |
| money, or a name ending in `Cents` | Whole number of cents. LKR 1,920.00 is saved as 192000 |
| → collection | ID of a record in that collection. "optional" means it may be empty |
| line ID | ID of one line inside another document |
| calculated | Set by the server. Refused if the browser sends it |
| unique | The database refuses a second one |

**Every record also has:** `_id`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `version`.

**Every record that needs approval also has:** `submissionCount`, `submittedAt`, `submittedBy`, `lastRejection` (by, time, reason). If `submissionCount` is above 0, the record can never be deleted. The complete history, with a copy of every submission, is in `auditLogs`.

**Every record that can be posted, voided or cancelled also has:** `active` (becomes "no" when reversed, void or cancelled). **Posted records** also have `kind` (NORMAL or REVERSAL), `postedAt`, `postedBy`, `reversesId` (unique), `reversedById`, `reason`.

"Unique (active)" means only active records are compared. So an invoice number can be entered again after the wrong one was voided or cancelled.

**Document numbers** look like `PO-2026-0001`. They are taken before the transaction starts, so many users do not wait for one counter. A cancelled action can leave a gap. That is acceptable and visible in the audit log.

## 2. ERD

Six views with the same names as `01_ARCHITECTURE.md`. Ready pictures: `database_erd.html` (open in a browser). Each entity's fields appear in the view where it is mainly used. FK means it points to another record.

**View 1. Request and purchasing**

```mermaid
erDiagram
  PROJECT ||--|{ SITE : has
  SITE ||--o{ MATERIAL_PLAN : plans
  SITE ||--o{ SITE_REQUEST : makes
  MATERIAL_PLAN ||--o{ SITE_REQUEST : supports
  SITE_REQUEST |o--o{ REQUISITION : causes
  WAREHOUSE ||--o{ REQUISITION : "delivery to"
  REQUISITION ||--o{ RFQ : "sent as"
  RFQ ||--o{ QUOTATION : receives
  SUPPLIER ||--o{ QUOTATION : offers
  QUOTATION ||--o| PURCHASE_ORDER : becomes
  SUPPLIER ||--o{ PURCHASE_ORDER : supplies
  SUPPLIER ||--o{ SUPPLIER_EVALUATION : "rated by"
  PROJECT {
    id _id PK
    text code UK
    status status
  }
  SITE {
    id _id PK
    id projectId FK
    status status
  }
  MATERIAL_PLAN {
    id _id PK
    text number UK
    id siteId FK
    id projectId FK
    status status
  }
  SITE_REQUEST {
    id _id PK
    text number UK
    id materialPlanId FK
    id siteId FK
    id projectId FK
    id warehouseId FK
    status status
  }
  REQUISITION {
    id _id PK
    text number UK
    id siteRequestId FK
    id projectId FK
    id warehouseId FK
    status status
  }
  RFQ {
    id _id PK
    text number UK
    id requisitionId FK
    idList supplierIds FK
    status status
  }
  QUOTATION {
    id _id PK
    text number UK
    id rfqId FK
    id supplierId FK
    money totalCents
    status status
  }
  SUPPLIER {
    id _id PK
    text code UK
  }
  PURCHASE_ORDER {
    id _id PK
    text number UK
    id quotationId FK
    id requisitionId FK
    id supplierId FK
    id projectId FK
    id warehouseId FK
    status status
  }
  SUPPLIER_EVALUATION {
    id _id PK
    id supplierId FK
    id purchaseOrderId FK
    status status
  }
```

**View 2. Warehouse stock**

```mermaid
erDiagram
  SITE_REQUEST ||--o{ RESERVATION : reserves
  MATERIAL ||--o{ STOCK_BALANCE : "counted in"
  STOCK_BALANCE ||--o{ RESERVATION : "promised by"
  STOCK_BALANCE ||--o{ STOCK_MOVEMENT : "changed by"
  WAREHOUSE ||--o{ STOCK_BALANCE : holds
  PURCHASE_ORDER ||--o{ GOODS_RECEIPT : "delivered by"
  WAREHOUSE ||--o{ GOODS_RECEIPT : receives
  WAREHOUSE ||--o{ WAREHOUSE_TRANSFER : sends
  STOCK_BALANCE ||--o{ STOCK_ADJUSTMENT : "counted by"
  WAREHOUSE_TRANSFER |o--o{ TRANSIT_DISCREPANCY : "may have"
  MATERIAL {
    id _id PK
    text code UK
  }
  WAREHOUSE {
    id _id PK
    text code UK
  }
  STOCK_BALANCE {
    id _id PK
    id warehouseId FK
    id materialId FK
    quantity onHandQuantity
    quantity reservedQuantity
  }
  RESERVATION {
    id _id PK
    id stockBalanceId FK
    id siteRequestId FK
  }
  STOCK_MOVEMENT {
    id _id PK
    id stockBalanceId FK
    quantity signedQuantity
  }
  GOODS_RECEIPT {
    id _id PK
    text number UK
    id purchaseOrderId FK
    id warehouseId FK
    status status
  }
  WAREHOUSE_TRANSFER {
    id _id PK
    text number UK
    id fromWarehouseId FK
    id toWarehouseId FK
    id materialId FK
    id correctsId FK
    status status
  }
  STOCK_ADJUSTMENT {
    id _id PK
    text number UK
    id stockBalanceId FK
    status status
  }
  TRANSIT_DISCREPANCY {
    id _id PK
    text number UK
    id materialIssueId FK
    id warehouseTransferId FK
    id materialId FK
    id reportedBy FK
    id foundBy FK
    status status
  }
```

**View 3. Site use**

```mermaid
erDiagram
  SITE_REQUEST ||--o{ MATERIAL_ISSUE : "supplied by"
  WAREHOUSE ||--o{ MATERIAL_ISSUE : dispatches
  MATERIAL_ISSUE ||--o| SITE_RECEIPT : "confirmed by"
  MATERIAL_ISSUE |o--o{ TRANSIT_DISCREPANCY : "may have"
  SITE ||--o{ SITE_BALANCE : holds
  MATERIAL ||--o{ SITE_BALANCE : "counted in"
  SITE ||--o{ SITE_RETURN : returns
  SITE_RETURN ||--o| RETURN_RECEIPT : "received by"
  SITE ||--o{ MATERIAL_PLAN : plans
  MATERIAL_PLAN ||--o{ CONSUMPTION : "used against"
  MATERIAL_PLAN ||--o{ WASTE : "wasted against"
  MATERIAL_ISSUE {
    id _id PK
    text number UK
    id siteRequestId FK
    id siteId FK
    id projectId FK
    id warehouseId FK
    id replacesDiscrepancyId FK
    id correctsId FK
    status status
  }
  SITE_RECEIPT {
    id _id PK
    text number UK
    id materialIssueId FK
    id siteId FK
    id projectId FK
    status status
  }
  SITE_BALANCE {
    id _id PK
    id siteId FK
    id materialId FK
    quantity onHandQuantity
  }
  CONSUMPTION {
    id _id PK
    text number UK
    id siteId FK
    id materialPlanId FK
    id materialId FK
    status status
  }
  WASTE {
    id _id PK
    text number UK
    id siteId FK
    id materialPlanId FK
    id materialId FK
    status status
  }
  SITE_RETURN {
    id _id PK
    text number UK
    id siteId FK
    id warehouseId FK
    id materialId FK
    id correctsId FK
    status status
  }
  RETURN_RECEIPT {
    id _id PK
    text number UK
    id siteReturnId FK
    id warehouseId FK
    status status
  }
```

**View 4. Invoices and payments**

```mermaid
erDiagram
  SUPPLIER ||--o{ INVOICE : sends
  PURCHASE_ORDER ||--o{ INVOICE : "billed by"
  INVOICE ||--o{ INVOICE_DISPUTE : "questioned by"
  INVOICE ||--o{ PAYMENT : "paid by"
  INVOICE |o--o| MATERIAL_EXPENSE : "delivery charge"
  INVOICE {
    id _id PK
    text number UK
    id supplierId FK
    id purchaseOrderId FK
    id projectId FK
    money totalCents
    status status
  }
  INVOICE_DISPUTE {
    id _id PK
    text number UK
    id invoiceId FK
    status status
  }
  PAYMENT {
    id _id PK
    text number UK
    id invoiceId FK
    money amountCents
    status status
  }
  MATERIAL_EXPENSE {
    id _id PK
    text number UK
    id projectId FK
    id invoiceId FK
    money amountCents
    status status
  }
```

**View 5. Budget and cost**

```mermaid
erDiagram
  PROJECT ||--o| BUDGET : "limited by"
  BUDGET ||--o{ BUDGET_REVISION : "changed by"
  PROJECT |o--o{ MATERIAL_EXPENSE : pays
  PROJECT |o--o{ COST_ENTRY : "charged by"
  MATERIAL_COST_BALANCE ||--o{ COST_ENTRY : "changed by"
  MATERIAL ||--o{ MATERIAL_COST_BALANCE : "valued in"
  BUDGET {
    id _id PK
    id projectId FK
    money totalCents
    status status
  }
  BUDGET_REVISION {
    id _id PK
    text number UK
    id budgetId FK
    money totalCents
    status status
  }
  MATERIAL_COST_BALANCE {
    id _id PK
    id materialId FK
    money valueCents
  }
  COST_ENTRY {
    id _id PK
    text entryNumber UK
    id materialId FK
    money valueCents
    id projectId FK
    id reversesId FK
  }
```

**View 6. Users and shared records**

```mermaid
erDiagram
  USER ||--o{ SESSION : "logged in with"
  USER |o--o{ AUDIT_LOG : "recorded in"
  USER ||--o{ IDEMPOTENCY_KEY : sends
  USER ||--o{ ATTACHMENT : uploads
  USER }o--o{ PROJECT : "assigned to"
  USER }o--o{ SITE : "assigned to"
  USER }o--o{ WAREHOUSE : "assigned to"
  USER {
    id _id PK
    text email UK
    idList projectIds FK
    idList siteIds FK
    idList warehouseIds FK
  }
  SESSION {
    id _id PK
    text tokenHash UK
    id userId FK
  }
  AUDIT_LOG {
    id _id PK
    id userId FK
  }
  IDEMPOTENCY_KEY {
    id _id PK
    id userId FK
  }
  ATTACHMENT {
    id _id PK
    text storedName UK
    id uploadedBy FK
  }
```

`counters` has no relations, so it is not in a picture. A cost entry finds its cost balance by location and material, not by an ID.

### Other references

These also exist, but are left out of the pictures to keep them readable. Every business document line also points to a material.

| Record | Also points to |
|---|---|
| REQUISITION | MATERIAL, PROJECT |
| RFQ | MATERIAL, SUPPLIER |
| QUOTATION | MATERIAL |
| PURCHASE_ORDER | MATERIAL, PROJECT, REQUISITION, WAREHOUSE |
| SUPPLIER_EVALUATION | PURCHASE_ORDER |
| GOODS_RECEIPT | MATERIAL |
| MATERIAL_ISSUE | MATERIAL, PROJECT, SITE |
| WAREHOUSE_TRANSFER | MATERIAL |
| RETURN_RECEIPT | WAREHOUSE |
| TRANSIT_DISCREPANCY | MATERIAL, USER |
| MATERIAL_PLAN | MATERIAL, PROJECT |
| SITE_REQUEST | MATERIAL, PROJECT, WAREHOUSE |
| SITE_RECEIPT | MATERIAL, PROJECT, SITE |
| CONSUMPTION | MATERIAL, SITE |
| WASTE | MATERIAL, SITE |
| SITE_RETURN | MATERIAL, WAREHOUSE |
| INVOICE | MATERIAL, PROJECT |
| COST_ENTRY | MATERIAL |

## 3. Collections

### M1 Procurement

**suppliers**

| Field | Type |
|---|---|
| code | text, **unique** |
| name | text |
| contactName, phone, email, address | text |
| categories | list |
| ratingHundredths | number, calculated |
| ratingCount | number |
| active | yes/no |

Unique and search indexes: code.

**requisitions**

| Field | Type |
|---|---|
| number | text, **unique** |
| sourceType | SITE_REQUEST or REPLENISHMENT |
| siteRequestId | → siteRequests, optional |
| projectId | → projects, optional |
| warehouseId | → warehouses |
| requiredDate | date |
| status | status |
| approval | by, time, reason |
| **lines** | siteRequestLineId, only for a site request; materialId → materials; materialSnapshot code, name, unit; quantity; claimedQuantity, active allocation for the site request (D57); allocationEnded, true once the site request is closed (D58); orderedQuantity; releasedAt, releasedBy, releaseReason, when the line was given up (D153) |

Unique and search indexes: number; status + warehouse.

**rfqs**

| Field | Type |
|---|---|
| number | text, **unique** |
| requisitionId | → requisitions |
| supplierIds | list of → suppliers |
| dueDate | date |
| weights | price, delivery, quality |
| weightsLockedAt | time. Set when the first quotation is recorded |
| quoteLock | counter, written by every change of its quotations |
| status | status |
| **lines** | requisitionLineId; materialId → materials; materialSnapshot code, name, unit; quantity |

Unique and search indexes: number; requisition; requisition line, unique among DRAFT and SENT (D127). The requisition keeps a counter, `rfqLock`, written by every change of its RFQs.

**quotations**

| Field | Type |
|---|---|
| number | text, **unique** |
| rfqId | → rfqs |
| requisitionId | → requisitions |
| supplierId | → suppliers |
| supplierReference | text |
| validUntil | date |
| deliveryDays | number |
| ratingHundredths, ratingCount | the supplier rating on the day of recording |
| submittedAt | time of recording |
| withdrawal | by, at, reason |
| deliveryChargeCents | money |
| totalCents | money, calculated |
| status | status |
| selection | score, its parts, rank, number compared, by, at, reason |
| **lines** | rfqLineId; requisitionLineId; materialId → materials; materialSnapshot code, name, unit; quantity; unitPriceCents; discountHundredths; netUnitPriceCents and lineTotalCents, calculated |

Unique and search indexes: number; RFQ + supplier (not withdrawn); requisition line among SELECTED.

**purchaseOrders**

| Field | Type |
|---|---|
| number | text, **unique** |
| quotationId | → quotations |
| requisitionId | → requisitions |
| supplierId | → suppliers |
| projectId | → projects, optional |
| warehouseId | → warehouses |
| promisedDate | date |
| deliveryChargeCents | money |
| billedDeliveryCents | money |
| totalCents | money, copied from the quotation |
| priceConfirmation | by, at, note; only when issued from an expired quotation (D148) |
| status | status |
| approval | by, time, reason |
| issuedAt | time |
| **lines** | quotationLineId; requisitionLineId; siteRequestLineId, only for a site request; materialId → materials; materialSnapshot code, name, unit; orderedQuantity; netUnitPriceCents; lineTotalCents; acceptedQuantity; billedQuantity; closedQuantity |

Unique and search indexes: number; quotation (active); supplier + status.

**supplierEvaluations**

| Field | Type |
|---|---|
| supplierId | → suppliers |
| purchaseOrderId | → purchaseOrders |
| quality, delivery, service | 1 to 5 |
| averageHundredths | number, calculated |
| comment | text |
| status | status |

Unique and search indexes: purchase order.

### M2 Inventory

**materials**

| Field | Type |
|---|---|
| code | text, **unique** |
| name | text |
| category | fixed list: CEMENT_CONCRETE, AGGREGATES, STEEL, MASONRY, TIMBER, PLUMBING, ELECTRICAL, FINISHES, OTHER (D85) |
| unit | fixed list |
| decimals | 0 to 3 |
| firstUsedAt | time, locks unit and decimals |
| useCount | number, raised by each use so that a use and an edit at the same moment conflict (F055) |
| active | yes/no |

Unique and search indexes: code; name, without regard to capital letters (D89). The name is saved without spaces at the start and end.

**warehouses**

| Field | Type |
|---|---|
| code | text, **unique** |
| name, address | text |
| active | yes/no |
| stockActivity | number, raised by each posting so that a posting and a deactivation at the same moment conflict (F054) |

Unique and search indexes: code; name, without regard to capital letters (D89). The name is saved without spaces at the start and end.

**stockBalances**

| Field | Type |
|---|---|
| warehouseId | → warehouses |
| materialId | → materials |
| onHandQuantity | quantity |
| reservedQuantity | quantity |
| reorderLevel | quantity |
| targetLevel | quantity |
| version | number, for two people editing |

Unique and search indexes: warehouse + material.

**reservations**

| Field | Type |
|---|---|
| stockBalanceId | → stockBalances |
| siteRequestId | → siteRequests |
| siteRequestLineId | line |
| quantity | quantity |

Unique and search indexes: request line + balance.

**stockMovements**

| Field | Type |
|---|---|
| stockBalanceId | → stockBalances |
| type | fixed list |
| signedQuantity | quantity |
| quantityAfter | quantity |
| sourceType, sourceId, sourceLineId | source |
| occurredAt | time |
| postedBy | → users |
| active | no for a reversal and for a reversed movement |
| reversesId, reversedById | → stockMovements, the two sides of a reversal (D10) |

Unique and search indexes: source + line + type + balance; balance + time; one active opening stock for each balance; one reversal for each movement.

**goodsReceipts**

| Field | Type |
|---|---|
| number | text, **unique** |
| purchaseOrderId | → purchaseOrders |
| warehouseId | → warehouses |
| deliveryNoteNumber | text. noteKey (without case and extra spaces) is unique with the order while noteActive, which is false once reversed (D156) |
| receivedDate | date |
| status | status |
| **lines** | orderLineId; materialId → materials; materialSnapshot code, name, unit; deliveredQuantity; acceptedQuantity; releasedQuantity, accepted for the site request (D58); rejectedQuantity; rejectReason |

Unique and search indexes: number; order and delivery note.

**materialIssues**

| Field | Type |
|---|---|
| number | text, **unique** |
| siteRequestId | → siteRequests |
| siteId | → sites |
| projectId | → projects |
| warehouseId | → warehouses |
| vehicleNumber | text |
| replacesDiscrepancyId | → transitDiscrepancies, optional |
| correctsId | → materialIssues, optional |
| status | status |
| active | false once reversed, so another issue may correct the same record |
| postedBy, postedAt, reversedBy, reversedAt | user and time |
| **lines** | requestLineId; materialId → materials; materialSnapshot code, name, unit, decimals; dispatchedQuantity; receivedQuantity; missingQuantity |

Unique and search indexes: number; request; site + status; corrected record (active).

**warehouseTransfers**

| Field | Type |
|---|---|
| number | text, **unique** |
| fromWarehouseId | → warehouses |
| toWarehouseId | → warehouses |
| materialId | → materials |
| quantity | quantity |
| receivedQuantity | quantity |
| missingQuantity | quantity |
| correctsId | → warehouseTransfers, optional |
| status | status |

Unique and search indexes: number; corrected record (active); to warehouse + status.

**stockAdjustments**

| Field | Type |
|---|---|
| number | text, **unique** |
| stockBalanceId | → stockBalances |
| systemQuantity | quantity |
| countedQuantity | quantity |
| differenceQuantity | quantity, calculated |
| reason | text |
| status | status |

Unique and search indexes: number.

**returnReceipts**

| Field | Type |
|---|---|
| number | text, **unique** |
| siteReturnId | → siteReturns |
| warehouseId | → warehouses |
| usableQuantity | quantity |
| unusableQuantity | quantity |
| missingQuantity | quantity |
| reason | text |
| status | status |

Unique and search indexes: number; site return (active).

**transitDiscrepancies**

| Field | Type |
|---|---|
| number | text, **unique** |
| materialIssueId | → materialIssues, optional |
| warehouseTransferId | → warehouseTransfers, optional |
| sourceLineId | line |
| materialId | → materials |
| missingQuantity | quantity |
| reasonCode, note | text |
| reportedBy | → users |
| foundBy | → users, optional |
| decision | type, by, time, note |
| status | status |

Unique and search indexes: number; source + line (active); status.

### M3 Site

**projects**

| Field | Type |
|---|---|
| code | text, **unique** |
| name, clientName, location | text |
| startDate, endDate | date |
| status | status |
| siteCounter | number of the last site code given (D90) |
| activityVersion | number, raised by every change of its sites |
| financeActivity | number, raised when a budget is created, submitted or approved, so that it conflicts with a completion at the same moment |

Unique and search indexes: code; name, without regard to capital letters (D91).

**sites**

| Field | Type |
|---|---|
| projectId | → projects |
| code | text |
| name, address | text |
| status | status |
| activityVersion | number |
| phases | list of ID, name, status (PLANNED, IN_PROGRESS, COMPLETED), progress 0 to 100 (D93) |

Unique and search indexes: project + code; project + name, without regard to capital letters (D91).

**materialPlans**

| Field | Type |
|---|---|
| number | text, **unique** |
| siteId | → sites |
| projectId | → projects |
| status | status |
| pendingRevision | lines, reason, by |
| history | earlier versions |
| **lines** | phaseId; materialId → materials; materialSnapshot code, name, unit; plannedQuantity; wasteLimitPercent, in hundredths; requestedQuantity |

Unique and search indexes: number; site.

**siteRequests**

| Field | Type |
|---|---|
| number | text, **unique** |
| materialPlanId | → materialPlans |
| siteId | → sites |
| projectId | → projects |
| warehouseId | → warehouses |
| priority | fixed list |
| requiredDate | date |
| status | status |
| approval | by, time, reason |
| **lines** | planLineId; materialId → materials; materialSnapshot code, name, unit; requestedQuantity; planHeldQuantity, what it holds of the plan now (D117); expectedUnitPriceCents; requisitionedQuantity, being bought now (D57); reservedQuantity; dispatchedQuantity; receivedQuantity; lostQuantity; broughtBackQuantity; closedQuantity |

Unique and search indexes: number; site + status.

**siteReceipts**

| Field | Type |
|---|---|
| number | text, **unique** |
| materialIssueId | → materialIssues |
| siteId | → sites |
| projectId | → projects |
| receivedDate | date |
| status | status |
| **lines** | issueLineId; materialId → materials; materialSnapshot code, name, unit; acceptedQuantity; missingQuantity; missingReason |

Unique and search indexes: number; issue (active).

**consumptions**

| Field | Type |
|---|---|
| number | text, **unique** |
| siteId | → sites |
| materialPlanId | → materialPlans |
| planLineId | line |
| materialId | → materials |
| quantity | quantity |
| usedDate | date |
| activity | text |
| status | status |

Unique and search indexes: number; plan line.

**wastes**

| Field | Type |
|---|---|
| number | text, **unique** |
| siteId | → sites |
| materialPlanId | → materialPlans |
| planLineId | line |
| materialId | → materials |
| quantity | quantity |
| wasteDate | date |
| reason | text |
| status | status |

Unique and search indexes: number; plan line.

**siteReturns**

| Field | Type |
|---|---|
| number | text, **unique** |
| siteId | → sites |
| warehouseId | → warehouses |
| materialId | → materials |
| quantity | quantity |
| reason | text |
| correctsId | → siteReturns, optional |
| status | status |

Unique and search indexes: number; warehouse + status; corrected record (active).

**siteBalances**

| Field | Type |
|---|---|
| siteId | → sites |
| materialId | → materials |
| onHandQuantity | quantity |

Unique and search indexes: site + material.

### M4 Finance

**budgets**

| Field | Type |
|---|---|
| projectId | → projects |
| categories | list of category and amount |
| totalCents | money, calculated |
| checkNumber | number, changes at every budget check |
| overrides | list of source, shortfall, reason, status, by. Not built |
| status | status |
| open | no once cancelled |
| version | number |
| createdBy, editedBy, submittedBy | → users. None of them may approve (D108) |
| submissionCount, submittedAt, approval, lastRejection | submission facts |

Unique and search indexes: project, among budgets that are not cancelled.

**budgetRevisions**

| Field | Type |
|---|---|
| number | text, **unique** |
| budgetId | → budgets |
| categories | list of category and amount |
| totalCents | money, calculated |
| reason | text |
| status | status |

Unique and search indexes: number; one waiting per budget.

**invoices**

| Field | Type |
|---|---|
| number | text, **unique** |
| supplierId | → suppliers |
| purchaseOrderId | → purchaseOrders |
| projectId | → projects, optional |
| supplierInvoiceNumber | text |
| cleanInvoiceNumber | text, calculated |
| invoiceDate, dueDate | date |
| deliveryChargeCents | money |
| totalCents | money, calculated |
| paidCents | money, calculated |
| matchResult | result of each check |
| status | status |
| **lines** | orderLineId; materialId → materials; materialSnapshot code, name, unit; quantity; unitPriceCents; amountCents, calculated; matchResult |

Unique and search indexes: supplier + clean number (active); due date + status.

**invoiceDisputes**

| Field | Type |
|---|---|
| number | text, **unique** |
| invoiceId | → invoices |
| reasonCode | fixed list |
| description | text |
| resolution | result, note, by, time |
| status | status |

Unique and search indexes: number; invoice + status.

**payments**

| Field | Type |
|---|---|
| number | text, **unique** |
| invoiceId | → invoices |
| amountCents | money |
| paidDate | date |
| method | fixed list |
| reference | text |
| cleanReference | text, calculated |
| status | status |

Unique and search indexes: method + clean reference (active); invoice.

**materialExpenses**

| Field | Type |
|---|---|
| number | text, **unique** |
| type | DELIVERY_CHARGE or other |
| projectId | → projects, optional |
| invoiceId | → invoices, optional |
| amountCents | money |
| expenseDate | date |
| description | text |
| status | status |

Unique and search indexes: invoice, for delivery charges (active); project.

**materialCostBalances**

| Field | Type |
|---|---|
| locationType | WAREHOUSE, SITE or IN_TRANSIT |
| locationId | warehouse or site; for IN_TRANSIT the line of the material issue |
| materialId | → materials |
| quantity | quantity |
| valueCents | money |
| lastUnitCostCents | money |
| lastOutNumber | number, used by reversals |

Unique and search indexes: location + material.

**costEntries**

| Field | Type |
|---|---|
| entryNumber | number, **unique** |
| type | event type |
| sourceType, sourceId, sourceLineId | source |
| materialId | → materials |
| from, to | location type and ID |
| quantity | quantity |
| valueCents | money |
| projectId | → projects, optional |
| orderLineId | line, for goods receipts |
| reversesId | → costEntries, optional |
| differenceCents | money, for corrections |

Unique and search indexes: source + line + type; project + type; order line.

### Shared

**users**

| Field | Type |
|---|---|
| name | text |
| email | text, **unique** |
| passwordHash | secret, never returned |
| roles | list |
| projectIds | list of → projects |
| siteIds | list of → sites |
| warehouseIds | list of → warehouses |
| mustChangePassword | yes/no |
| failedLogins, lockedUntil | login protection |
| active | yes/no |

Unique and search indexes: email.

**sessions**

| Field | Type |
|---|---|
| tokenHash | text, **unique** |
| userId | → users |
| csrfHash | text |
| lastUsedAt | time |
| expiresAt | time |
| device | text |

Unique and search indexes: token; automatic delete after expiry.

**auditLogs**

| Field | Type |
|---|---|
| time | time |
| userId | → users, optional |
| action | text |
| recordType, recordId | source |
| result | SUCCESS, REFUSED or FAILED |
| reason | text |
| requestId | text |
| changes | before and after, no secrets |
| submissionNumber | number, only for a submit |
| submittedContent | full copy of the record and its lines, only for a submit |

Unique and search indexes: record + time; user + time.

**counters**

| Field | Type |
|---|---|
| name | text, **unique** |
| next | number |

Unique and search indexes: name.

**idempotencyKeys**

| Field | Type |
|---|---|
| userId | → users |
| action | text |
| key | text |
| requestHash | text |
| savedAnswer | result |
| expiresAt | time |

Unique and search indexes: user + action + key; automatic delete after expiry.

**attachments**

| Field | Type |
|---|---|
| recordType, recordId | source |
| fileName | text |
| storedName | text, **unique** |
| fileType | text |
| sizeBytes | number |
| uploadedBy | → users |

Unique and search indexes: stored name; record.

## 4. Rules the database itself enforces

1. Unique indexes stop duplicate postings, invoice numbers and payment references, even if the code has a mistake.
2. Model validation refuses negative stock, decimals in money, and documents with 0 or more than 20 lines.
3. A balance is updated only if its `version` is unchanged and the result is not below zero.
4. MongoDB does not check references. The services check that every referenced record exists, is active and is in scope.
5. Stock movements, cost entries and audit entries have no update or delete function.

## 5. Same quantity in two places

Some numbers are kept twice on purpose, for speed or for clear ownership. They are always changed in one transaction, and the reconciliation check compares them.

| Number | Kept in | Must equal |
|---|---|---|
| Stock quantity | stockBalances, siteBalances (M2, M3) | materialCostBalances (M4) |
| On hand | stockBalances | Sum of stockMovements |
| Reserved | stockBalances, siteRequests line | Sum of reservations |
| Being bought | siteRequests line (`requisitionedQuantity`) | Sum of `claimedQuantity` on requisition lines |
| Requested | materialPlans line | Sum of what the lines of its submitted and approved site requests hold (D117) |
| Accepted | purchaseOrders line | Sum of active goodsReceipts |
| Billed | purchaseOrders line | Sum of active approved invoices |
| Paid | invoices | Sum of active payments |

## 6. Transactions in development and testing

MongoDB transactions need a **replica set**. A normal single installation refuses them.

| Place | How |
|---|---|
| Each laptop | Docker starts one MongoDB node as a replica set |
| Automatic tests | A separate database on the same kind of replica set, also on GitHub |
| Demo | MongoDB Atlas, which is always a replica set |

The server checks this at startup and **refuses to start** without transaction support. So nobody can develop on a wrong database by accident.
