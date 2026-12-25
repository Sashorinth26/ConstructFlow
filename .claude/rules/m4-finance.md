---
paths:
  - "server/src/modules/finance/**"
  - "client/src/modules/finance/**"
  - "shared/src/finance/**"
---
Owner: M4. Purpose: budgets, material value and cost, invoices and payments.
Record services: CostingService, BudgetRecords, ExpenseRecords, FinanceApprovals. Read docs/design/05_API_CONTRACT.md, section 5, before changing one.

- Finance owns value and cost, never quantities. Follow docs/design/08_MATERIAL_COSTING.md.
- An invoice is approved only if three-way matching passes, checked again inside the transaction.
- Payments reduce what is owed. They never add project cost a second time.
- No approved budget means no approval and no project order (D64).
- Update docs/guides/M4_FINANCE_GUIDE.md in the same pull request.
