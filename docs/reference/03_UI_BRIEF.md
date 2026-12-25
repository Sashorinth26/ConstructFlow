# ConstructFlow — UI implementation brief for Claude

## Copy/paste task prompt

You are developing **ConstructFlow**, a semester-level integrated construction material and procurement management system for a four-member SLIIT ISP team. Implement an original, professional, consistent industrial construction-themed React frontend using the attached nine PNG reference designs. These are **static UI mockups**, not executable screens or an additional feature specification.

First inspect the current repository and read `ConstructFlow_Full_Development_Plan.md`, `ConstructFlow_Security_OOP_Error_Handling.docx` (or an extracted text copy), and the working prototype / demo backend if provided. The project plan and security requirements are the source of truth for business rules. The reference images are the source of truth for visual layout, style and information hierarchy. If any image's sample status, dates, or field labels differ from the approved requirements, follow the requirements and explain the discrepancy. Do not overwrite existing unrelated code. Do not expand scope, train an AI model, introduce OCR, or add an external payment gateway.

### 1. Screen map

| Image | Route suggestion | Owner / purpose |
|---|---|---|
| 01_ConstructFlow_Overview.png | /dashboard | Shared integrated overview |
| 02_ConstructFlow_Procurement.png | /procurement | M1 supplier and procurement dashboard |
| 03_ConstructFlow_Quotation_Comparison.png | /procurement/requisitions/:id/quotations | M1 deterministic quotation comparison and approval |
| 04_ConstructFlow_Inventory_Warehouse.png | /inventory | M2 warehouse stock dashboard |
| 05_ConstructFlow_Site_Planning.png | /site | M3 site material planning and utilization dashboard |
| 06_ConstructFlow_Finance.png | /finance | M4 costs, invoices and supplier payments dashboard |
| 07_ConstructFlow_Invoice_Matching.png | /finance/invoices/:id/matching | M4 three-way matching with discrepancy state |
| 08_ConstructFlow_Goods_Receipt_Form.png | /inventory/receipts/new | M2 receipt form and preview of posting impacts |
| 09_ConstructFlow_Site_Consumption_Form.png | /site/consumption/new | M3 productive consumption entry and stock/variance preview |

Use these reusable layouts for all other CRUD screens in the approved plan: list, create/edit draft, detail, approval, cancel, and export. Routes are suggestions; preserve established repository route conventions.

### 2. Visual design tokens

- Brand: ConstructFlow. Clean industrial style, not a generic colorful admin template.
- Sidebar: #182B3A. Selected row #243E4C + amber left marker. Secondary navigation text #BECED4.
- Main page: #F3F5F5. Card/table surfaces #FFFFFF. Primary text #182C38, muted text #61727D. Borders #DEE5E7.
- Primary action: #E8A32D safety amber with dark text. Teal #16877D for positive results, selected filters and data links. Steel blue #427EAA, warning foreground #9B6918, danger #BA4A47.
- Status tint backgrounds: #E5F3EF positive, #FFF3DA warning, #FBECEB danger, #E9F1F8 info. Status must always include descriptive text; do not communicate solely through color.
- Font: Inter with system sans-serif fallback. Suggested UI viewport: design references 1920 × 1200 pixels; base sizes should adapt. Use approximately 14–16 px body text, 26–34 px page heading, 24–32 px KPI value, 16–20 px card headings. 
- Shared geometry: desktop 260–274 px sidebar, 64–76 px header, content padding 24–34 px, gaps 16–20 px, 8–12 px corner radius, subtle 1 px border. No excessive shadows or unnecessary gradients.
- Layout responsive: at smaller viewports collapse sidebar with a menu toggle; use two or one KPI columns; stack charts/forms; allow table horizontal scrolling or column prioritization. Maintain readable text and keyboard-accessible controls.
- Header: breadcrumb, project scope, notifications (only if implemented), signed-in role/profile. Do not present a simulated role selector in production; real role comes from authenticated session.
- Top areas show heading, one concise explanation, and only useful actions. Use clear outline icons from an installed icon set such as Lucide; no screenshots as literal UI backgrounds.

### 3. Reusable frontend components

Implement AppShell, Sidebar, Topbar, PageHeader, KpiCard, ChartCard, DataTable, StatusBadge, SearchFilterBar, Pagination, FormField, DateField, SelectField, ValidationAlert, ApprovalActionBar, ConfirmDialog, ErrorState, LoadingState, EmptyState, and PermissionGuard. Reuse across all four modules. Apply CSS variables for shared theme or existing project theme framework. Do not introduce incompatible dependencies without checking the existing package configuration. Use semantic tables/labels, meaningful button titles, focus states, keyboard interactions, and ARIA where appropriate.

Use React chart components from the existing approved library; if none, choose a lightweight chart library consistent with the project. Charts and KPI values must be derived from API data, not hard-coded demo images. Display units clearly (LKR, bags, kg, units, m³); do not sum incompatible material units. Keep loading, invalid/empty, permission-denied, and API-error states.

### 4. Individual business screens and validations

- M1: requisition, supplier list, quotation entry and comparison, PO lifecycle. Quote score = 50 × minPrice / price + 30 × minDays / days + 20 × qualityRating / 5; validate comparable offers; a person authorizes supplier selection and PO. No AI. Conditional buttons by workflow and permission.
- M2: materials, warehouse stock, receipt, issue and return. Only posted accepted GRN quantity enters stock. Delivered = accepted + rejected, and accepted ≤ remaining authorized quantity. Show rejection reason where required. Suggested replenishment follows the plan and remains a recommendation. Do not permit negative stock, double posting or arbitrary edits to posted records. Preview impact in UI; authoritative update is atomic on backend.
- M3: material plans, requests, receipts, consumption, wastage and returns. Site quantity is accepted site receipts minus productive usage, waste and dispatched returns. Show actual depletion versus approved plan (one standard unit at a time); over-plan is a clearly labeled warning, not evidence of waste. Productive usage + waste must not exceed available site stock; quantities and records are validated server-side. Keep waste register separate from productive consumption.
- M4: budgets, invoices, matching, payment records and payables. Verify supplier, material, accepted GRN quantity, previously approved billed quantity and agreed PO price. Block invoice approval while mismatched. Payments reduce payable balance; no real payment gateway and no double-counted expense. Exclude unapproved/disputed invoices from approved payable totals. For partial payments, enforce current outstanding limit and unique transaction reference.

### 5. Implementation guardrails

- Do not treat the reference images, example names, example dates, prices or counts as real company data. Use authorized seed data for development only.
- Follow approved CRUD state transitions. Create/update/delete are not blanket permissions; draft deletion/cancellation and posted reversal have distinct rules.
- Apply role and record-level permissions in backend as well as UI. Hide or disable unauthorized actions and surface a helpful response for 403/409/422. Never rely on client-only security.
- Preserve required OOP service/repository separation, validation, typed business errors, centralized exception handling, audit, transactional stock/invoice/payment operations and tests. Use the plan and security document for exact backend rules.
- Use real REST API calls, loading/error/empty states, user-friendly validation, meaningful chart legends and filters, and confirmation dialogs. Do not substitute static screens for working CRUD workflows.
- Develop in stages: (1) audit repo and propose plan; (2) build shared theme/shell and reusable components; (3) implement four dashboards; (4) implement all feature pages and forms; (5) connect API and authority rules; (6) test responsive UI, cross-module workflows, error handling and access restrictions.
- After implementation, list changed files, routes, dependencies, tests run, and any unfinished features. Keep documentation updated.

### Acceptance criteria

The screens at desktop sizes should resemble the attached ConstructFlow design in structure and theme, with clear readable typography, aligned tables, meaningful status indicators, purposeful actions and no overlapping/clipped content. At smaller widths the design should adapt rather than shrink to unreadable text. Verify the integrated workflow through all four components. Do not claim the system is production-ready merely because the mockups are complete.

