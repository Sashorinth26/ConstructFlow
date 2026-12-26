// The pages of the procurement module. Owner: M1.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { SupplierDetailPage } from './pages/SupplierDetailPage.jsx';
import { SupplierListPage } from './pages/SupplierListPage.jsx';

export const procurementRoutes = [
  {
    path: '/suppliers',
    element: (
      <PermissionGuard permission="procurement.supplier.read">
        <SupplierListPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/suppliers/:id',
    element: (
      <PermissionGuard permission="procurement.supplier.read">
        <SupplierDetailPage />
      </PermissionGuard>
    ),
  },
];
