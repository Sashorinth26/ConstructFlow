# Screens

**Status: APPROVED by the user, 2026-12-25 (final review R1 to R8, with D58 and D59).**

Pictures: the nine originals in `docs/reference/ui/` ("ref 01" to "ref 09") and fifteen added designs in `ui_designs.html` ("new 1" to "new 15"). Open that file in a browser. The originals are not changed.

**69 screens:** M1 15, M2 17, M3 17, M4 13, shared 7. Simple records open in a panel beside the list (D55 S6). Documents with several materials keep their full pages. All 26 CRUD groups keep every action.

## 1. Why new designs were needed

| Change since the original pictures | Added design |
|---|---|
| Documents have 1 to 20 materials (D19) | new 2, 3, 4, 5, 6, 7, 9 |
| A project has several sites (D30) | new 1, 2, 10 |
| Material cost, stock value and reconciliation | new 10, 12 |
| Budget check, commitments and override (D17, D54) | new 3, 11 |
| Missing deliveries and decisions (D11) | new 7, 8 |
| Pages that had no picture (F001) | new 13, 14 |
| Rejected documents go back to draft, with history (D55 S1) | new 15 |

If an original picture and an added design differ, follow the added design for the content and the original for the style.

## 2. Rules for every screen

1. **Project and site selector** in the top bar. It only filters. It lists only assigned places, and the server checks access again on every request. In a form, the user chooses a **site**, and the project follows from it.
2. **Menu:** a user sees only items they may read. A hidden button is comfort, not security.
3. **Material lines:** 1 to 20, each material once. Name and unit under each other, numbers right-aligned. One wrong line is marked, and the whole document is refused.
4. **Units:** quantities of different units are never added. Money can be added.
5. **Before posting,** the screen shows what will change: before, change, after. It is a preview. The server calculates the real result.
6. **Four states:** loading, empty with the next step, error, not allowed. Only an unexpected error shows the request ID, in small text as "Error reference: ..." (D80).
7. **Dangerous actions** ask for confirmation. Reject, reverse, void, cancel and close short need a reason.
8. **History** of the record is at the bottom of each details page or panel.
9. **Status** is always text, never only a colour.
10. **Prices are hidden** from roles without permission. Site staff never see money.
11. **Phone:** the menu closes, columns stack and material lines become cards (new 14). Confirming deliveries, use and waste must work well on a phone.
12. **Exports** use the filters of the screen (F019).
13. **Returned documents** (new 15): a rejected document is a draft with the label "Returned". Who rejected it, when and why is shown at the top until it is submitted again. The delete button is missing. "Cancel document" is there instead. Lists have a "Returned to me" filter.
14. **History** shows every submission. "View" opens the content exactly as it was submitted, read only.
15. **Side panel** (S6): same fields, validation, permissions and history as a page. The address keeps the record ID, so a link opens it. Closing with unsaved changes asks first. It works with the keyboard. On a phone it fills the screen.
16. **Pressing twice:** the button is blocked while the request runs. If somebody else was faster, the screen says so and loads the new status.

## 3. Colours for small text

The original badge colours are hard to read in small text (F005). Icons, bars and backgrounds keep the original colours. Small text uses these darker shades:

| Meaning | Text | Background | Contrast (at least 4.5 needed) |
|---|---|---|---|
| Positive, links | `#0E6A61` | `#E5F3EF` | 5.66 |
| Warning | `#7C5210` | `#FFF3DA` | 6.21 |
| Danger | `#A03A37` | `#FBECEB` | 5.80 |
| Information | `#2C618A` | `#E9F1F8` | 5.78 |
| Muted text | `#576772` | `#F3F5F5` | 5.35 |

They become named theme colours. Components use the names, never the codes.

## 4. Shared components

| Component | Owner | Used for |
|---|---|---|
| AppShell, Sidebar, Topbar, ScopeSelector | M3 | Every page |
| PageHeader, DataTable, FilterBar, Pagination, SidePanel | M3 | Lists and simple records |
| FormField, SelectField, DateField, QuantityInput, MoneyText | M3 | Forms |
| StatusBadge, KpiCard, ChartCard, HistoryList, LinkedRecords | M3 | Details and dashboards |
| ApprovalActionBar, ConfirmDialog, ReasonDialog, Alert | M3 | Actions |
| LineTable (read), ChangePreview (before, change, after) | M3 | Documents with lines |
| **LineItemsEditor** (edit) | M1 | Forms with 1 to 20 materials |
| LoadingState, EmptyState, ErrorState, PermissionGuard | M3, PermissionGuard M1 | Every page |

## 5. M1 Procurement

| Screen | Address | Who may open it | Shows | Main actions | Design |
|---|---|---|---|---|---|
| Procurement dashboard | `/procurement` | `procurement.order.read` | Open requisitions, orders waiting, order value by month, supplier performance | Open a filtered list | ref 02 |
| Suppliers (M1.1) | `/suppliers` | `procurement.supplier.read` | Code, name, categories, rating or "New", active | Add, edit, deactivate, export | new 13 |
| Supplier details and performance (M1.1) | `/suppliers/:id` | `procurement.supplier.read` | Contact details, on-time rate, rejected quantity by unit, evaluations, orders | Edit, deactivate | new 5 |
| Requisitions (M1.2) | `/requisitions` | `procurement.requisition.read` | Number, source, project or refill, date, status | Create, export | new 13 |
| Requisition form (M1.2) | `/requisitions/new` | `procurement.requisition.prepare` | Source, delivery warehouse, date, lines with open shortage | Add line, save, submit | new 2 |
| Requisition details (M1.2) | `/requisitions/:id` | `procurement.requisition.read` | Lines with requested and ordered, linked RFQs, history | Edit, submit, approve, reject, cancel | new 3, new 15 |
| RFQs (M1.3) | `/rfqs` | `procurement.rfq.read` | Number, requisition, suppliers, due date, quotations received, status | Create, export | new 13 |
| RFQ form (M1.3) | `/rfqs/new` | `procurement.rfq.manage` | Requisition, invited suppliers, due date, lines | Save, send | new 2 |
| RFQ details and quotation comparison (M1.3, M1.4) | `/rfqs/:id` | `procurement.rfq.read` | Total comparison, price for each material, score parts, weights | Change weights, close, select supplier | new 4, ref 03 |
| Quotation form (M1.4) | `/quotations/new` | `procurement.quotation.record` | Supplier, valid until, days, delivery charge, price and discount for each line, total | Save, record | new 2 |
| Quotation details (M1.4) | `/quotations/:id` | `procurement.quotation.read` | Prices, total, score, selection reason | Edit draft, record, withdraw | new 5 |
| Purchase orders (M1.5) | `/purchase-orders` | `procurement.order.read` | Number, supplier, project, total, promised date, status, late marker | Create, export | new 13 |
| Purchase order form (M1.5) | `/purchase-orders/new` | `procurement.order.prepare` | Selected quotation, fixed lines and prices, promised date, budget result | Save, submit | new 3 |
| Purchase order details (M1.5) | `/purchase-orders/:id` | `procurement.order.read` | Lines with ordered, accepted, outstanding, for the site request, and billed, linked receipts and invoices, history | Edit, submit, approve, reject, issue, cancel, close short, PDF | new 5 |
| Supplier evaluations (M1.6) | `/supplier-evaluations` | `procurement.evaluation.read` | Order, supplier, three marks, average, status | Add, edit, finalize | new 13 |

## 6. M2 Inventory

| Screen | Address | Who may open it | Shows | Main actions | Design |
|---|---|---|---|---|---|
| Inventory dashboard | `/inventory` | `inventory.stock.read` | Low stock, open deliveries, missing deliveries, movements | Open a filtered list | ref 04 |
| Materials (M2.1) | `/materials` | `inventory.material.read` | Code, name, category, unit, decimals, active | Add, edit, deactivate, export | new 13 |
| Warehouses (M2.2) | `/warehouses` | `inventory.warehouse.read` | Code, name, address, active | Add, edit, deactivate (administrator) | new 13 |
| Stock balances, opening stock, levels (M2.2) | `/stock` | `inventory.stock.read` | Warehouse, material, on hand, reserved, available, levels, reservations of the selected row | Opening stock, set levels, export | new 13 |
| Stock movements (M2.2) | `/stock/movements` | `inventory.stock.read` | Date, type, material, in or out, quantity after, source document | Filter, open source, export | new 13 |
| Goods receipts (M2.3) | `/goods-receipts` | `inventory.receipt.read` | Number, order, supplier, date, status | Create, export | new 13 |
| Goods receipt form (M2.3) | `/goods-receipts/new` | `inventory.receipt.prepare` | Order, delivery note, lines with delivered, accepted, rejected, effect on stock | Save draft | new 6, ref 08 |
| Goods receipt details (M2.3) | `/goods-receipts/:id` | `inventory.receipt.read` | Lines, stock effect, history, linked reversal | Edit draft, post, reverse | new 6 |
| Material issues (M2.4) | `/material-issues` | `inventory.issue.read` | Number, request, site, date, status | Create, export | new 13 |
| Material issue form (M2.4) | `/material-issues/new` | `inventory.issue.prepare` | Approved request, vehicle, lines with approved, reserved, in stock and quantity to send | Save draft | new 6 |
| Material issue details (M2.4) | `/material-issues/:id` | `inventory.issue.read` | Lines sent, received and missing, site receipt, replacement link (built without the last three) | Edit draft, dispatch, reverse, enter the correct dispatch | new 5 |
| Transit discrepancies (M2.4) | `/transit-discrepancies` | `inventory.discrepancy.read` | Source, material, missing quantity, days open, status, decision panel | Confirm found, authorize loss, return to stock, reverse | new 8 |
| Warehouse transfers (M2.5) | `/warehouse-transfers` | `inventory.transfer.read` | From, to, material, quantity, status | Create, edit draft, export | new 13 |
| Transfer details (M2.5) | `/warehouse-transfers/:id` | `inventory.transfer.read` | Both warehouses before and after, sent, received, missing | Dispatch, receive, reverse | new 7 |
| Stock adjustments (M2.6) | `/stock-adjustments` | `inventory.adjustment.read` | System quantity, counted, difference, reason, status | Count, post, export | new 13 |
| Return receipts (M2.7) | `/return-receipts` | `inventory.returnReceipt.read` | Site return, usable, unusable, missing, status | Receive, post, reverse | new 13 |
| Replenishment | `/replenishment` | `inventory.stock.read` | Available, incoming, projected, levels, suggested quantity, site shortages beside it | Create requisition | new 12 |

## 7. M3 Site

| Screen | Address | Who may open it | Shows | Main actions | Design |
|---|---|---|---|---|---|
| Site dashboard | `/site` | `site.usage.read` | Plan against use, waste rate, open requests, deliveries to confirm | Open a filtered list | ref 05 |
| Projects (M3.1) | `/projects` | `site.project.read` | Code, name, client, sites, status | Add (administrator), edit, export | new 13 |
| Project details, sites and phases (M3.1) | `/projects/:id` | `site.project.read` | Sites with status, phases, progress, open requests | Edit, add site, close site, open for correction, change status | new 1 |
| Material plans (M3.2) | `/material-plans` | `site.plan.read` | Number, project, site, status, revision waiting | Create, export | new 13 |
| Material plan form (M3.2) | `/material-plans/new` | `site.plan.prepare` | Site, lines with phase, material, quantity and waste limit | Add line, save, submit | new 2 |
| Material plan details and revision (M3.2) | `/material-plans/:id` | `site.plan.read` | Planned, requested and free quantity, earlier versions | Edit, submit, approve, reject, cancel draft, request and decide revision | new 3, new 15 |
| Site requests (M3.3) | `/site-requests` | `site.request.read` | Number, site, needed by, priority, status | Create, export | new 13 |
| Site request form (M3.3) | `/site-requests/new` | `site.request.prepare` | Site, plan, warehouse, date, lines with free plan quantity | Add line, save, submit | new 2 |
| Site request details (M3.3) | `/site-requests/:id` | `site.request.read` | Lines from requested to received, being bought, budget result for the approver, linked documents | Edit, submit, approve, reject, cancel, close, send goods. For readers of stock: free stock, reserved, being bought, unclaimed shortage and sent of each line, with "Reserve free stock" for the warehouse manager (D159) | new 3, new 15 |
| Site receipts (M3.4) | `/site-receipts` | `site.receipt.read` | Deliveries waiting for confirmation first, then confirmed ones | Confirm, export | new 13 |
| Confirm delivery (M3.4) | `/site-receipts/new` | `site.receipt.confirm` | Issue lines with sent, accepted, missing and reason | Confirm delivery | new 7, new 14 |
| Site receipt details (M3.4) | `/site-receipts/:id` | `site.receipt.read` | Accepted and missing, linked missing delivery | Reverse | new 5 |
| Site stock | `/site-stock` | `site.stock.read` | Site, material, on site, received, used, wasted, returned | Export | new 13 |
| Consumption (M3.5) | `/consumptions` | `site.usage.read` | Date, material, quantity, activity, status | Record, post, reverse, export | new 13, ref 09 |
| Waste (M3.6) | `/wastes` | `site.usage.read` | Date, material, quantity, reason, limit warning, status | Record, post, reverse, export | new 13 |
| Site returns (M3.7) | `/site-returns` | `site.return.read` | Material, quantity, warehouse, status, result of the warehouse | Record, dispatch, reverse | new 13 |
| Variance report | `/reports/variance` | `site.usage.read` | Plan, used, wasted, difference, percent, waste rate, one unit at a time | Filter by site and phase, export | ref 05 |

## 8. M4 Finance

| Screen | Address | Who may open it | Shows | Main actions | Design |
|---|---|---|---|---|---|
| Finance dashboard | `/finance` | `finance.invoice.read` | Budget use, project cost, approved invoices, unpaid, overdue, as separate figures | Open a filtered list | ref 06 |
| Budgets (M4.1) | `/budgets` | `finance.budget.read` | Project, total, used, available, status | Create, edit draft, export | new 13 |
| Budget details, revisions and overrides (M4.1, M4.6) | `/budgets/:id` | `finance.budget.read` | Position, categories, revisions, override requests | Edit, submit, approve, reject, cancel draft, request revision, decide override | new 11 |
| Invoices (M4.2) | `/invoices` | `finance.invoice.read` | Supplier number, supplier, total, unpaid, due date, status | Create, export | new 13 |
| Invoice form (M4.2) | `/invoices/new` | `finance.invoice.record` | Order, supplier number, dates, delivery charge, lines with billable quantity | Save, submit for matching | new 6 |
| Invoice details and matching (M4.2, M4.3) | `/invoices/:id` | `finance.invoice.read` | Matching for each line, other checks, amounts, payments, disputes | Edit, submit again, cancel, dispute, approve, void | new 9, ref 07 |
| Invoice disputes (M4.3) | `/invoice-disputes` | `finance.invoice.read` | Invoice, reason, days open, status | Open, resolve, cancel | new 13 |
| Payments (M4.4) | `/payments` | `finance.payment.read` | Invoice, amount, date, method, reference, status | Record, post, reverse, export | new 13 |
| Payables aging (M4.4) | `/payables` | `finance.invoice.read` | Unpaid by supplier and age group | Filter, export | new 12 |
| Material expenses (M4.5) | `/material-expenses` | `finance.expense.read` | Project, type, amount, date, source, status | Add, submit, approve, reject, cancel draft, reverse | new 13 |
| Project cost | `/project-costs/:id` | `finance.cost.read` | Net cost, use, waste, expenses, by site. Debt in a separate box | Export | new 10 |
| Stock value | `/stock-value` | `finance.cost.read` | Quantity, average price and value by location | Export | new 12 |
| Reconciliation | `/reconciliation` | `finance.reconciliation.run` | Four checks and any differences | Run again | new 12 |

## 9. Shared screens

| Screen | Address | Who may open it | Shows | Main actions | Design |
|---|---|---|---|---|---|
| Login (M1) | `/login` | public | Email, password, one general error text | Log in | new 14 |
| Change password (M1) | `/change-password` | logged in | Old and new password, rules | Save | new 14 |
| Users (M1) | `/users` | `shared.user.manage` | Name, email, roles, projects, sites, warehouses, active | Add, edit, temporary password, deactivate | new 13 |
| Audit log (M1) | `/audit-log` | `shared.audit.read` | Time, user, action, record, result, reason | Filter only. Nothing can be changed | new 13 |
| Overview (M3) | `/` | logged in | Only the figures of modules the user may read | Open a module | ref 01 |
| Waiting for my approval (M3) | `/approvals` | logged in | All documents this user may approve, oldest first | Open the document | new 13 |
| My profile and sessions (M3) | `/profile` | logged in | Name, roles, assigned places, active logins | Change password, log out other devices | new 13 |

Each action also needs its own permission from `03_PERMISSIONS.md`.

## 10. How to read "Design"

"new 13" does not mean the same content. It means the same **layout**: list, filters and side form. The columns are in the "Shows" column. This is how a few layouts serve all 69 screens:

| Layout | Design | Used for |
|---|---|---|
| List with side form | new 13 | Simple records and all lists |
| Form with material lines | new 2, new 6 | Documents with several materials |
| Approval | new 3 | Everything that is approved |
| Details with progress and history | new 5 | Documents after approval |
| Returned document | new 15 | Everything that can be rejected |
| Comparison and matching | new 4, new 9 | Quotations, invoices |
| Figures and reports | new 10, 11, 12 | Cost, budget, stock value |
| Dashboard | ref 01, 02, 04, 05, 06 | One for each module, and the overview |
