<!-- Text copy of originals/ConstructFlow_Complete_ISP_Project_Blueprint.docx, converted so Claude Code can read it. Figures are only in the original. -->

PROJECT BLUEPRINT  |  DECEMBER 2026

# ConstructFlow

Integrated Construction Material & Procurement Management System

SLIIT — BSc (Hons) Information Systems Engineering
Information Systems Project (ISP)
Proposed four-member development plan

*[figure: see the original .docx]*

Figure 1. Four distinct business components working together through a centralized application.

Prepared as a project planning and team allocation document. Includes recommended feasible scope, detailed CRUD and advanced functions, UI concepts, technical design, testing, viva preparation and commercialization considerations.

Version 1.0 (proposed)  |  25 December 2026

# Contents and project decision

The team has selected ConstructFlow as the project concept. The recommended build is a focused, MERN-stack, ERP-inspired information system, not a complete construction ERP. The following plan distinguishes essential ISP features from optional improvements.

| Section | Page |
|---|---|
| Project purpose, users and expected value | 3 |
| Integrated business workflow | 4 |
| Recommended scope and priorities | 5 |
| Member 1: Supplier & Procurement Management | 6–8 |
| Member 2: Inventory & Warehouse Management | 9–11 |
| Member 3: Site Material Planning & Utilization | 12–14 |
| Member 4: Cost, Invoice & Supplier Payments | 15–17 |
| Architecture, technology and data ownership | 18–19 |
| Integration contracts, controls and tests | 20–21 |
| Team workload and development roadmap | 22 |
| Viva preparation | 23 |
| Commercial potential and requirement validation | 24 |
| Glossary and project decisions | 25 |

## Reading guide

- Members should read their three dedicated pages and the shared integration, testing and roadmap sections.

- All screenshots are original, illustrative UI mockups using sample data. They are not implemented software or evidence of a working product.

- All workload estimates and feature priorities are proposed; verify the official ISP rubric and client requirements.

# 1. Project purpose and business context

## Project aim

Design and develop an integrated web-based construction material and procurement management system that streamlines purchasing, improves inventory accuracy, monitors site material utilization and strengthens material-related financial control through rule-based automation and analytics.

The system helps small and medium construction contractors obtain the right materials at the right price, supply the right site at the right time, and limit avoidable waste and incorrect payments. It connects procurement, warehouse operations, site staff and finance within one source of truth.

| Business problem | ConstructFlow response |
|---|---|
| Unnecessary purchases or shortages | Check stock, material plans and incoming deliveries before procurement. |
| Unclear supplier selection | Compare quotations and rank them using transparent weighted scoring. |
| Stock discrepancies and lost materials | Track receipts, issues, returns and authorized corrections. |
| Over-consumption and wastage | Compare approved quantities and actual recorded use; flag variances. |
| Incorrect invoices and forgotten payments | Match purchase orders, accepted receipts and invoices; track outstanding balances. |
| Cost overruns | Monitor approved material budgets against recognized costs. |

## Intended users

| User | Operational responsibility |
|---|---|
| Procurement officer / manager | Review requisitions, quotations and purchase orders. |
| Storekeeper / warehouse manager | Receive, issue and monitor warehouse material stock. |
| Site engineer / supervisor | Plan materials, submit requests and record site use. |
| Finance officer / manager | Set budgets, verify invoices and record payments. |
| Project manager / company owner | Review site, cost and operational performance. |

# 2. End-to-end integrated business workflow

Example: Site A requires 200 cement bags. The warehouse can supply 80 bags, so the company purchases the remaining 120 bags. The overall process is a simplified Procure-to-Pay (P2P) workflow combined with warehouse-to-site distribution.

| Step | Owner | Action and result |
|---|---|---|
| 1 | M3 Site | Plan and request 200 bags for a construction activity. |
| 2 | M2 Inventory | Check 80 bags available and identify a 120-bag shortage. |
| 3 | M1 Procurement | Create requisition for 120 bags and obtain approval. |
| 4 | M4 Finance | Check the project budget; warn if estimated cost exceeds available budget. |
| 5 | M1 Procurement | Record quotations, compare suppliers, approve and issue PO for 120 bags. |
| 6 | M2 Inventory | Record supplier delivery and accepted quantities in a GRN; increase stock. |
| 7 | M2 Inventory | Issue 200 bags to the site and reduce warehouse balance. |
| 8 | M3 Site | Confirm actual site receipt and increase site balance. |
| 9 | M3 Site | Record 185 used, 5 wasted and 10 returned; closing site balance is zero. |
| 10 | M2 Inventory | Confirm receipt of 10 usable returned bags and increase warehouse balance. |
| 11 | M4 Finance | Compare PO, accepted GRN and invoice; approve when verified. |
| 12 | M4 Finance | Record external supplier payment and update outstanding amounts and budget. |

## Important distinction

A site material request asks for physical stock. A purchase requisition requests permission to buy missing stock. A PO orders goods from a supplier; a GRN confirms accepted goods. These are distinct records, not duplicate forms.

# 3. Recommended semester scope

The complete discussed feature set contains 26 possible CRUD feature groups, 12 characteristic automation features and four individual dashboards. To achieve a functioning system, prioritize the minimum viable academic product (MVP).

| Member | Core ISP functions | Optional extension |
|---|---|---|
| 1 Procurement | Suppliers; purchase requisitions; quotations; supplier scoring; purchase orders; dashboard. Basic RFQ document may be generated from a requisition. | Separate RFQ lifecycle; detailed supplier evaluations; complex approval levels. |
| 2 Inventory | Materials; warehouses; GRNs; material issues; return receiving; stock replenishment; dashboard. | Warehouse transfers; physical stock reconciliation; reservations and transit handling. |
| 3 Site operations | Projects; simple phase labels; material plans; requests; site receipts; consumption; wastage and returns; variance dashboard. | Detailed phase progress and formal plan revision history. |
| 4 Finance | Budgets; invoices; basic matching and mismatch handling; payment records; outstanding balances; dashboard. | Separate dispute lifecycle; additional expense register; formal budget revision and commitment accounting. |

## Intentionally excluded

- AI/ML, OCR, model training, external datasets, prediction and AI APIs.

- Full accounting or payroll, HR, CRM, banking/payment gateways, tax calculations and multi-company SaaS.

- Engineering BOQ estimation, BIM/CAD, GPS tracking, supplier mobile portal and full construction scheduling.

## Success criteria

All four modules operate together through the P2P scenario, record material quantities correctly, generate understandable reports, prevent unauthorized or invalid actions, and can be defended independently in the viva. All functions use ordinary software logic and realistic synthetic data.

# 4. Member 1 — Supplier & Procurement Management

Individual purpose: Purchase required construction materials from suitable suppliers at reasonable prices. The procurement officer manages the request-to-order workflow; warehouse staff, not procurement, confirm actual deliveries.

Primary users: Procurement officer; procurement manager; project manager (read-only).

*[figure: see the original .docx]*

Figure 2. Original ConstructFlow Supplier & Procurement Management dashboard concept. Sample data only.

## Main screens and capabilities

- Supplier catalogue and historical performance

- Purchase requisitions, review and approvals

- RFQ export and quotation recording/comparison

- Purchase order creation, PDF and status tracking

- Procurement analytics and supplier scoring

# 4.1 Individual CRUD functionality

Each row is a distinct business responsibility. Create (C), read (R), update (U) and delete (D) are implemented on the relevant records. Deletion generally applies only to drafts or unused masters; posted transactions are never silently deleted.

| Feature group | Create and read | Update and delete / business control |
|---|---|---|
| Suppliers | C: register supplier; R: search/filter and view supplier profile and purchase history. | U: contact, supplied categories, terms, rating; D: remove unused draft or deactivate. |
| Purchase requisitions | C: create a requisition for shortage; R: view quantities, required date, priority and status. | U: modify pending records; submit, approve or reject; D: cancel unprocessed request. |
| RFQs (optional separate list) | C: create RFQ from approved requisition; R: view selected suppliers, specifications and deadline. | U: edit draft details; D: cancel draft RFQ. Core: export RFQ PDF from requisition. |
| Quotations | C: record manually provided supplier quote; R: compare prices, delivery and quality. | U: edit unselected quote; D: remove incorrect draft. Calculate totals and rank on request. |
| Purchase orders | C: generate PO from approved selected quotation; R: view status and related GRNs. | U: edit draft, approve and issue; D: cancel eligible unfulfilled PO. Received status derived from GRNs. |
| Supplier evaluations (optional) | C: record approved quality observations; R: view supplier history and computed delivery performance. | U: correct draft observations; D: remove unused draft; keep finalized evaluation history. |

## Illustrative database fields

suppliers: supplierCode, name, contact, material categories, paymentTerms, qualityRating, active; requisitions: projectId, requestId, materialId, quantity, priority, status; quotations: requisitionId, supplierId, line items, unitPrice, deliveryDays; purchaseOrders: supplierId, line IDs, materialId, quantity, unitPrice, projectId, status.

# 4.2 Unique business logic, analytics and deliverables

Weighted supplier scoring: Normalize price and delivery against the best comparable offer; score = 50 × (lowest price / offer price) + 30 × (fastest delivery / delivery days) + 20 × (quality / 5). Require positive values and comparable order terms. Rank descending; buyer makes the final selection.

Supplier performance: On-time delivery rate = on-time completed deliveries / completed deliveries × 100; report average delay and rejected quantity by material, with no-data states.

Approval and status workflow: Draft → submitted → approved → ordered → partially received / completed. Rejections require a reason. Require approved requisition and valid supplier before issuing a PO. Only M2 confirmed GRNs change received quantities.

## Example outputs

- A: 1,950 LKR/bag, 5 days, quality 4.5/5 → 84.7

- B: 1,900 LKR/bag, 7 days, quality 4.0/5 → 78.9

- C: 1,920 LKR/bag, 3 days, quality 4.8/5 → 98.7 (recommended)

## Dashboard, reports and individual technical work

Analytics: Monthly approved purchase value (LKR), purchase order status distribution, pending requisitions, delivery performance. Export purchase orders, supplier comparison and purchasing reports.

Tests: Test missing supplier, invalid quotation price, selecting a cheaper but slower supplier, approval denial, duplicate PO creation and partial GRN status.

Deliverables: Supplier, requisition, quote and order pages; optional RFQ and evaluation pages; Express controllers, Mongoose models, scoring service, reports, tests and documentation.

Estimated difficulty: Approx. 6/10 core scope; procurement terminology and approval transitions are the main challenge.

# 5. Member 2 — Inventory & Warehouse Management

Individual purpose: Maintain accurate physical material quantities at warehouses, manage supplier deliveries and issue available materials to construction sites. This is the owner of material master records and warehouse stock balances.

Primary users: Storekeeper; warehouse manager.

*[figure: see the original .docx]*

Figure 3. Original ConstructFlow Inventory & Warehouse Management dashboard concept. Sample data only.

## Main screens and capabilities

- Standard material master and warehouse locations

- GRN creation with accepted/rejected material quantities

- Issue notes against approved site requests

- Return receiving and stock movement history

- Replenishment recommendations, low-stock alerts and analytics

# 5.1 Individual CRUD functionality

Each row is a distinct business responsibility. Create (C), read (R), update (U) and delete (D) are implemented on the relevant records. Deletion generally applies only to drafts or unused masters; posted transactions are never silently deleted.

| Feature group | Create and read | Update and delete / business control |
|---|---|---|
| Materials | C: register material with code/category/unit; R: search/filter catalogue. | U: descriptions, category and reorder/target thresholds; D: deactivate referenced material. |
| Warehouses | C: create storage location; R: view location and stock levels. | U: edit location/capacity/contact; D: deactivate only after stock and pending movements cleared. |
| Goods receipts (GRN) | C: record received and accepted quantities against PO; R: view receipt history. | U: correct draft receipt; D: remove draft only. Confirmed acceptance posts stock once. |
| Material issues | C: create issue note for approved site request; R: track dispatch history. | U: edit before dispatch; D: cancel unissued note. Dispatch reduces warehouse stock. |
| Warehouse transfers (optional) | C: create transfer between warehouses; R: view dispatch/receipt status. | U: edit draft, dispatch and confirm destination; D: cancel unshipped transfer. |
| Stock adjustment (optional) | C: record physical count and reason; R: view discrepancy logs. | U: modify and authorize pending correction; D: cancel draft. Approved correction posts movement. |
| Warehouse returns | C: record returned site materials received; R: view receipt and return history. | U: correct draft accepted quantity; D: remove draft. Only confirmed usable returns replenish stock. |

## Illustrative database fields

materials: materialCode, name, category, unit; warehouses: warehouseCode, location, storekeeper; stockBalances: warehouseId, materialId, onHand, reorderLevel, targetLevel; goodsReceipts: purchaseOrderId, lineId, deliveredQty, acceptedQty, rejectedQty; materialIssues: siteRequestId, projectId, warehouseId, quantity; movements: referenceId, movementType, quantity, status.

# 5.2 Unique business logic, analytics and deliverables

Replenishment calculation: Projected stock = available stock + confirmed incoming quantity. When projected stock ≤ reorder level, suggest max(0, target level − projected stock). Inventory officer reviews before creating a purchase requisition. Do not count the same PO twice.

Stock movement and controls: Warehouse stock = opening + accepted GRNs + confirmed usable returns − dispatched issues ± approved adjustments (and optional transfers). Store an immutable movement entry per event. Reject negative quantities and repeat posting.

Stock discrepancy detection (optional): Compare physical count with system balance and require a reason for differences. Confirm transfer dispatch and receipt separately; materials in transit must not count as destination stock.

## Example outputs

- Available cement 80 bags + confirmed incoming 20 = projected 100.

- Reorder level 150; target stock 300. Suggested additional purchase = 200 bags.

- PO 120 bags; delivery 120, accepted 115, rejected 5. Post only 115 to stock.

## Dashboard, reports and individual technical work

Analytics: Available stock by warehouse, low/no-stock materials, receipts vs issues for a chosen material, stock valuation (simple agreed valuation method), stock movement and damage reports. Do not sum kilograms with bags.

Tests: Test rejected delivery, partial receipt, overreceipt, issue exceeding stock, repeated submission, stock correction and return linked to dispatch.

Deliverables: Material/warehouse/receipt/issue/return/replenishment pages; inventory models, posting service and APIs; stock movement report and dashboard; optional transfer/adjustment.

Estimated difficulty: Approx. 6.5/10 core scope; stock consistency and duplicate/negative movement prevention need care.

# 6. Member 3 — Site Material Planning & Utilization

Individual purpose: Manage material requirements and consumption at individual construction sites, not engineering design or purchasing. Member 3 owns construction project data, site material plans, site request/receipt records and usage balances.

Primary users: Site engineer; site supervisor; project manager.

*[figure: see the original .docx]*

Figure 4. Original ConstructFlow Site Material Planning & Utilization dashboard concept. Sample data only.

## Main screens and capabilities

- Construction projects and optional simple phase labels

- Approved material requirement plans (manual quantities)

- Material requests and warehouse dispatch tracking

- Site receiving, consumption, wastage and unused returns

- Planned vs actual, site balance and wastage analytics

# 6.1 Individual CRUD functionality

Each row is a distinct business responsibility. Create (C), read (R), update (U) and delete (D) are implemented on the relevant records. Deletion generally applies only to drafts or unused masters; posted transactions are never silently deleted.

| Feature group | Create and read | Update and delete / business control |
|---|---|---|
| Projects and sites | C: register project, site, responsible staff and dates; R: view/search sites. | U: edit metadata/status; D: delete unused draft or archive site after close. |
| Material planning | C: enter material, phase label and approved estimated quantity; R: view requirements. | U: modify drafts or authorize revision; D: remove unapproved material plan lines. |
| Site material requests | C: submit material request against plan; R: view request and fulfillment status. | U: edit pending requests, approve/reject; D: cancel unprocessed requests. Flag excess plan. |
| Site receipts | C: confirm actual received quantity against issued note; R: view receipt history. | U: correct unconfirmed receipt; D: remove draft. Log shortages or damage; post accepted receipt once. |
| Consumption records | C: record date, material, quantity and construction activity; R: review usage. | U: correct draft; D: remove incorrect draft. Confirmed usage reduces available site balance. |
| Wastage records | C: record unusable material quantity/reason/date; R: view causes and history. | U: correct pending data; D: remove incorrect draft. Confirmed waste reduces site balance. |
| Material returns | C: create unused-material return against site balance; R: track status. | U: edit pending return/confirm dispatch; D: cancel unprocessed return. M2 confirms warehouse receipt. |

## Illustrative database fields

projects: projectCode, name, location, dates, manager, status; materialPlans: projectId, phaseLabel, materialId, plannedQty, approved; siteRequests: projectId, materialId, quantity, requiredDate, status; siteReceipts: issueId, receivedQty, acceptedQty; consumptionRecords, wastageRecords, materialReturns: projectId, materialId, qty, date, activity/reason/reference.

# 6.2 Unique business logic, analytics and deliverables

Site material balance: Balance = accepted site receipts − productive consumption − recorded waste − dispatched returns. Validate all deduction quantities against available site stock. Corrections to posted records use reversals.

Planned vs actual variance: Actual depletion used for analysis = productive consumption + waste. Variance = actual depletion − approved plan; percentage = variance / plan × 100 when plan > 0. Warn when above plan; zero plan is a special case.

Wastage analysis and alerts: Wastage rate = waste / (productive consumption + waste) × 100 if denominator > 0. Compare against a configured material threshold. Plan request checks consider already requested/fulfilled quantities without counting cancelled requests.

## Example outputs

- Site receives 500 bags; 350 used, 20 wasted, 30 returned. Balance = 100 bags.

- Approved plan 500, actual depletion 550: variance +50 bags (+10%).

- 30 wasted, 520 productively used: wastage rate = 30 / 550 × 100 = 5.45%.

## Dashboard, reports and individual technical work

Analytics: Active projects, pending site requests, request fulfillment (received / requested for the same material), cement planned vs actual by site, wastage rate by material and disposition pie chart for one unit. Export material use/variance reports.

Tests: Test over-plan request, partial receipt, consumption exceeding balance, duplicate receipt, wastage threshold and unused return reconciliation.

Deliverables: Project, plan, request, receiving, use, wastage, return and analytics screens; backend models/services; validation, charts and reports.

Estimated difficulty: Approx. 6/10 core scope; the most approachable component, but accurate stock and warehouse handoffs remain essential.

# 7. Member 4 — Cost, Invoice & Supplier Payments

Individual purpose: Control construction material budgets, verify supplier charges and track payments. This is a simplified procurement finance component, not full accounting, tax calculation or banking software.

Primary users: Finance officer; finance manager; project manager.

*[figure: see the original .docx]*

Figure 5. Original ConstructFlow Cost, Invoice & Supplier Payments dashboard concept. Sample data only.

## Main screens and capabilities

- Approved project material budgets

- Manual invoice entry and optional document attachment

- Automatic three-way invoice matching and discrepancy flags

- Full/partial external payment recording and outstanding balances

- Budget variance and payables analytics

# 7.1 Individual CRUD functionality

Each row is a distinct business responsibility. Create (C), read (R), update (U) and delete (D) are implemented on the relevant records. Deletion generally applies only to drafts or unused masters; posted transactions are never silently deleted.

| Feature group | Create and read | Update and delete / business control |
|---|---|---|
| Project budgets | C: allocate project or material-category budget; R: view approved allocations and usage. | U: revise draft or authorize changes; D: remove unapproved budget. |
| Supplier invoices | C: enter invoice details, number, PO lines, due date and attachment; R: view/filter status. | U: correct before approval; D: remove draft. No OCR. Verify supplier and duplicate numbers. |
| Invoice discrepancies | C: create mismatch flag/reason from matching result; R: view issues. | U: record correction and resolution; D: remove erroneous draft. Core: embedded mismatch with retry, optional separate dispute workflow. |
| Supplier payments | C: record external full/partial payment with invoice/date/ref; R: view payments. | U: correct unconfirmed record; D: remove draft. Prevent amount exceeding approved outstanding balance. |
| Material expenses (optional) | C: register separate transport, handling or unloading cost; R: view category/project expenses. | U: modify unapproved amount; D: remove draft. Prevent amounts already on invoice being counted again. |
| Budget revisions (optional) | C: submit additional budget request with reason; R: view budget history. | U: revise pending request or approve; D: cancel unapproved request; approved revision updates budget. |

## Illustrative database fields

budgets: projectId, category, approvedAmount, status; supplierInvoices: supplierId, invoiceNumber, purchaseOrderId, lineId, quantity, unitPrice, dueDate, status; payments: invoiceId, amount, paymentDate, method, reference; optional expenses, budgetRevisions, invoiceDiscrepancies. Money stored as integer cents or Decimal128; consistent LKR.

# 7.2 Unique business logic, analytics and deliverables

Three-way matching: Compare supplier, material/PO line, invoice quantity and unit price against approved PO and accepted GRNs. Billed quantity must not exceed accepted quantity minus prior approved billed quantity, or PO limit. Require matching agreed price; flag exceptions for resolution before approval.

Accounts payable controls: Outstanding = approved invoice total − sum of confirmed payments. Prevent duplicates, negative payments and overpayments. Determine overdue status using due date and unpaid balance; group aging by 1–30, 31–60 and 61+ days.

Budget monitoring: Use a simplified approved-invoice cost basis by project plus separately approved expenses if enabled; remaining budget = approved budget − recognized costs. Do not subtract paid amounts again. Optional open PO commitment calculation must exclude costs already recognized.

## Example outputs

- PO 300 bags at LKR 1,920; accepted 290; invoice 300. Discrepancy 10 bags × 1,920 = LKR 19,200. Hold approval.

- Corrected 290-bag invoice: LKR 556,800. Payment LKR 300,000 → outstanding LKR 256,800.

- Approved budget LKR 4,000,000; recognized material cost LKR 2,200,000 → remaining LKR 1,800,000 (before optional commitments).

## Dashboard, reports and individual technical work

Analytics: Approved invoice value, confirmed payments, outstanding amount, disputes, budget vs recognized costs (LKR), invoice status pie and payables aging. Export budget, payment and invoice reports.

Tests: Test duplicate supplier invoice number, partial GRN, previous invoice quantity, price mismatch, missing approval, partial payments, overpayment and budget totals.

Deliverables: Budget, invoice, match, payment and payables screens; finance APIs, Mongoose models, matching service, dashboards, PDF reports, tests and documentation.

Estimated difficulty: Approx. 6.5/10 core scope; matching and avoiding double-counted amounts are the main challenges.

# 8. System architecture and technology

*[figure: see the original .docx]*

Figure 6. Modular architecture with a shared REST API and MongoDB database.

Use a modular monolith: one React application and one Express API divided into the four business modules, deployed together for the ISP. Each member owns their code, routes and data models; shared services provide authentication, authorization and common UI. The architecture avoids the coordination cost of microservices.

| Technology | Recommended use |
|---|---|
| React.js | Frontend routes, reusable forms, tables, status badges and charts. |
| Node.js / Express | REST APIs, controllers, authorization middleware and service logic. |
| MongoDB / Mongoose | Document collections, references, validation, indexes and transactional updates where needed. |
| Recharts | Editable application charts based on real database aggregates. |
| JWT / bcrypt | Authenticated sessions and password hashing; secure configuration. |
| Multer / PDFKit or jsPDF | Controlled attachment uploads and printable business reports. |
| GitHub / Postman | Branch-based collaboration, source history and API testing. |

External training datasets are not needed. Seed fictitious suppliers, materials, projects, transactions and invoices for development and demonstration. Do not use sensitive real client data without authorization.

# 9. Data design, ownership and application navigation

Maintain one authoritative record for each domain. Other modules reference IDs or fetch via the owning service rather than storing conflicting independent copies; historical commercial documents can contain intentional snapshots of agreed prices and descriptions.

| Domain owner | Proposed MongoDB collections / source of truth |
|---|---|
| M1 Procurement | suppliers, purchaseRequisitions, quotations, purchaseOrders; optional rfqs, supplierEvaluations. Owns supplier and PO line details. |
| M2 Inventory | materials, warehouses, stockBalances, goodsReceipts, materialIssues, stockMovements, warehouseReturnReceipts; optional stockTransfers, stockAdjustments. Owns material IDs and warehouse balances. |
| M3 Site operations | projects, materialPlans, siteRequests, siteReceipts, consumptionRecords, wastageRecords, materialReturns. Owns project and site balances. |
| M4 Finance | budgets, supplierInvoices, supplierPayments; optional invoiceDiscrepancies, materialExpenses, budgetRevisions. Owns invoices and payment balances. |
| Shared | users, roles, notifications, auditLogs. Define status enums and ID conventions before coding. |

## Navigation and shared UI

| Module | Main navigation |
|---|---|
| Procurement | Suppliers / Requisitions / Quotations / Purchase orders / Performance |
| Inventory | Materials / Warehouses / Goods receipts / Issues / Returns / Replenishment |
| Site operations | Projects / Plans / Requests / Site receipts / Consumption & wastage / Returns |
| Finance | Budgets / Invoices / Invoice matching / Payments / Payables |
| Shared | Overview, notifications, role-specific settings, logout. |

Filters, search, paging, responsive forms and accessible labels are common conventions. The shown UI mockups are one proposed visual direction (navy, teal, light gray).

# 10. Cross-component integration contracts

Agree on the following handoffs before independent development. Members may use seeded sample records initially, but integrate the real services early enough to test the complete workflow. These endpoints are illustrative proposals, not implemented APIs.

| Handoff | Expected data / behavior |
|---|---|
| M3 → M2<br>Site request | GET /api/site/requests?status=approved. Includes requestId, projectId, materialId, approvedQty, requiredDate; inventory checks availability. |
| M2 → M1<br>Shortage | POST /api/procurement/requisitions. Includes sourceRequestId, projectId, materialId, shortageQty and unit; require approval before purchase. |
| M1 → M2<br>Purchase order | GET /api/procurement/orders/:id. Includes supplierId, projectId, PO line IDs, material IDs, ordered quantities and price. M2 receives against line ID. |
| M2 → M1<br>Receipt status | GET /api/inventory/receipts?poId=...; aggregate confirmed acceptedQty by PO line. Do not let both modules post receipt quantities. |
| M2 → M3<br>Material issue | GET /api/inventory/issues?requestId=...; issueId, projectId, materialId, dispatchedQty. M3 confirms accepted site receipt. |
| M3 → M2<br>Return note | GET /api/site/returns?status=dispatched; returnId, materialId, qty, destinationWarehouseId. M2 marks accepted return once. |
| M1/M2 → M4<br>Matching | Read approved PO and confirmed accepted GRN lines; invoice stores linked IDs, quantities, price and matching result. |
| M4 → M1<br>Budget check | GET /api/finance/budgets?projectId=...; compare estimated order amount with available approved budget; alert/review as defined. |

## Shared integration rules

Use MongoDB ObjectIds consistently, stable document numbers for display, unique indexes for transaction references, shared enums, and line-level material IDs. Return clear HTTP status codes and validation errors. Use an atomic update/transaction or equivalent concurrency-safe posting method for multi-record stock updates; never allow repeated submission to post twice.

# 11. Common functional requirements and testing

| Common requirement | Implementation approach |
|---|---|
| Authentication & authorization | Login/logout; roles and server-side permission checks for every protected API. Settings and users are shared, not a fifth epic. |
| Validation and errors | Validate mandatory fields, positive quantities and prices, date ranges, ID references and allowed statuses on backend; friendly UI errors and try-catch handling. |
| Auditability | Record actor, timestamp, operation, reference and reason for approvals/corrections. Prevent hard deletion of posted documents. |
| Reports & analytics | Each member owns at least one bar chart, one pie/status chart and downloadable report; use appropriate units and aggregated records. |
| OOP / programming | Service classes encapsulate calculations and validation; use composition or inheritance only if meaningful. Loops, conditions, arrays, sorts, exception handling. |
| Data privacy and uploads | Least-privilege roles, protected invoice attachments, file type/size checks, secret configuration and no sensitive seed data. |

## High-priority acceptance tests

| Test | Expected outcome |
|---|---|
| Approved requisition → PO → partial GRN | Correct outstanding PO quantity; only accepted goods enter stock. |
| Issue exceeds warehouse stock | Rejected without negative balance or partial write. |
| Site receipt/usage/return | Site and warehouse quantities reconcile; return received only once. |
| Invoice quantity exceeds accepted quantity | Mismatch, held for correction; no approval or payment. |
| Partial payment exceeds outstanding balance | Rejected; invoice balance remains unchanged. |
| Unauthorized approval / duplicate submission | Access denied or duplicate rejected; no state changes. |

Each member documents positive, negative and integration tests and demonstrates one full workflow with realistic sample records. Include API tests and a team end-to-end demonstration.

# 12. Team contribution and semester roadmap

Target 25% contribution per member, not four exactly identical workloads. The full possible allocation is 6/7/7/6 CRUD groups, respectively. The core scope can be more balanced by postponing the optional functions on page 5.

| Member | Unique value | Core difficulty / viva estimate |
|---|---|---|
| M1 Procurement | Weighted scoring; approval workflow; supplier performance. | 6 / 6 |
| M2 Inventory | Replenishment; stock posting; optional reconciliation. | 6.5 / 6.5 |
| M3 Site | Site balance; plan variance; waste thresholds. | 6 / 5 |
| M4 Finance | Three-way matching; overdue balances; budget variance. | 6.5 / 6.5 |

## Suggested 12-week delivery schedule

| Weeks | Team milestone |
|---|---|
| 1–2 | Validate customer problems, confirm rubric, define requirements and use cases. |
| 2–3 | Agree entity/ID contracts, roles/status enums, common design and Git repo layout. |
| 3–5 | Build module CRUD, mock/sample data, individual frontend/backend/API tests. |
| 5–7 | Implement workflows and integrations; verify stock and finance rules. |
| 7–9 | Build independent algorithms, validation and reports; integrate with real data. |
| 9–10 | Add dashboards, document exports and complete core screens. |
| 10–11 | End-to-end integration, security/error handling, fix inconsistencies and regressions. |
| 11–12 | Freeze MVP; finalize diagrams, test evidence, report and viva practice. |

Estimated 11–13 weeks at approximately 8–12 hours per member weekly, assuming basic MERN skills. Estimates are subjective; strongest backend student should handle inventory; finance needs careful arithmetic; procurement suits business/ERP interests; site is relatively approachable.

# 13. Viva preparation and individual explanation

The simplified scope is estimated to be around 5.5–6/10 in viva difficulty. Every member must explain the business problem, feature behavior, implementation, database design and validation, instead of memorizing AI-generated code.

| Potential question | Short professional answer |
|---|---|
| M1: Why not choose the cheapest supplier? | The weighted scoring algorithm compares price, delivery and quality; a cheaper quotation can rank lower if delivery performance is poor. The buyer selects the supplier. |
| M2: What is a GRN and how is stock updated? | A Goods Received Note records actual accepted quantities against a purchase order. Our posting logic increases stock only once for accepted goods. |
| M3: How is material variance calculated? | Actual consumption including waste minus the approved plan provides quantity variance. Divide by plan and multiply by 100 for percentage, when plan is positive. |
| M4: Explain three-way matching. | We compare approved purchase order lines, accepted goods receipts and invoice lines. Invoiced quantities must not exceed uninvoiced accepted goods and prices must agree. |
| Why MongoDB? | Documents fit multi-line operational records and flexible domain data; references and indexes link modules. Cross-document updates need consistent validation and transactions. |
| Is the project AI-based? | No. It uses deterministic rules, calculations, database aggregation, workflow validation and decision support. No training data, OCR or ML models are required. |

## Individual evidence checklist

- Demonstrate personal CRUD operations and at least one advanced feature using sample data.

- Show the React form, REST controller, service logic, Mongoose schema and database record; explain exceptions and authorization.

- Show analytical data source, one failure test and one meaningful integration handoff.

These are practice prompts, not confirmed questions from SLIIT lecturers.

# 14. Commercial potential and requirement validation

ConstructFlow can become a commercially useful MVP for a small contractor. Its strongest benefits are avoiding unnecessary purchases, improving stock visibility, managing site utilization and preventing incorrect supplier payments. It is not automatically production-ready or guaranteed to sell.

| Potential customer | Why they may benefit |
|---|---|
| Small residential contractors | Track multiple builds and material spending rather than disconnected spreadsheets. |
| Civil, renovation and interior contractors | Coordinate site requests, inventory, damage and returns. |
| Procurement-heavy multi-site businesses | Compare quotations, monitor supplier performance and invoice controls. |

## Before selling the product

- Interview real construction staff and validate their requisition, stock, receiving, invoice and budget workflows; identify approval limits and required reports.

- Add robust authorization, security reviews, backups/restore tests, audit records, data import, reliable concurrent transaction handling, uptime monitoring and customer support.

- Agree team ownership, licensing and revenue sharing, and check university policies before commercializing.

## Illustrative revenue models (not market-verified)

| Model | Example pricing idea (LKR) |
|---|---|
| Small contractor subscription | 3,000–7,500 per month |
| Medium contractor subscription | 8,000–20,000 per month |
| Custom installation | 75,000–250,000 one-time, plus support as agreed |

Prices are brainstorming assumptions from the earlier discussion only; validate willingness to pay, support costs, hosting and customer acquisition before deciding. No market research has been conducted.

## Required validation before locking the academic scope

Confirm the official ISP marking rubric, whether any AI feature is actually mandatory, client process requirements and team ability. Define measurable success criteria with the client; no claim of realized savings is made.

# 15. Glossary and final project decisions

| Term | Meaning in ConstructFlow |
|---|---|
| ERP | Enterprise Resource Planning: integrated cross-department processes and data. ConstructFlow is a limited ERP-inspired MIS, not a full ERP. |
| P2P | Procure-to-Pay, from a purchasing requirement through PO, receipt, invoice verification and supplier payment. |
| PR | Purchase Requisition — internal request to buy a material. |
| RFQ | Request for Quotation — request for supplier price and delivery terms. |
| PO | Purchase Order — authorized order sent to a supplier. |
| GRN | Goods Received Note — evidence of goods delivered and quantities accepted into stock. |
| Three-way matching | Verification of invoice material lines and prices against an approved PO and accepted goods receipts. |
| Reorder level | Threshold for reviewing stock replenishment. |
| Material variance | Difference between actual material depletion and planned quantity. |
| CRUD | Create, Read, Update, Delete, with state-based rules for operational documents. |
| MVP | Minimum Viable Product — a functional core system with validated scope. |

## Decisions and assumptions

- The proposed project name is ConstructFlow; final name and branding can be agreed with the team.

- The plan uses one company, several sites/warehouses, manual data entry and LKR. Site budgets are material-specific; the software does not replace formal accounting.

- Optional features preserve the larger plan for future growth; the core is the recommended achievable semester scope.

This document consolidates the team’s project discussions as a proposed blueprint. UI data, difficulty ratings and commercial pricing are illustrative. No external client or SLIIT rubric has yet been verified.
