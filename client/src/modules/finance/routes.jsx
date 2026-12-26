// The pages of the finance module. Owner: M4.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { StockValuePage } from './pages/StockValuePage.jsx';

export const financeRoutes = [
  {
    path: '/stock-value',
    element: (
      <PermissionGuard permission="finance.cost.read">
        <StockValuePage />
      </PermissionGuard>
    ),
  },
];
