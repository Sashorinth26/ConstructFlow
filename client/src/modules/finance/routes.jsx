// The pages of the finance module. Owner: M4.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { BudgetDetailPage } from './pages/BudgetDetailPage.jsx';
import { BudgetListPage } from './pages/BudgetListPage.jsx';
import { StockValuePage } from './pages/StockValuePage.jsx';

export const financeRoutes = [
  {
    path: '/budgets',
    element: (
      <PermissionGuard permission="finance.budget.read">
        <BudgetListPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/budgets/:id',
    element: (
      <PermissionGuard permission="finance.budget.read">
        <BudgetDetailPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/stock-value',
    element: (
      <PermissionGuard permission="finance.cost.read">
        <StockValuePage />
      </PermissionGuard>
    ),
  },
];
