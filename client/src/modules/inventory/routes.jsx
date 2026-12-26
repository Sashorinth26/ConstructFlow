// The pages of the inventory module. Owner: M2.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { MaterialListPage } from './pages/MaterialListPage.jsx';
import { WarehouseListPage } from './pages/WarehouseListPage.jsx';

export const inventoryRoutes = [
  {
    path: '/materials',
    element: (
      <PermissionGuard permission="inventory.material.read">
        <MaterialListPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/warehouses',
    element: (
      <PermissionGuard permission="inventory.warehouse.read">
        <WarehouseListPage />
      </PermissionGuard>
    ),
  },
];
