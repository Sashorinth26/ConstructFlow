// The pages of the inventory module. Owner: M2.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { DiscrepancyListPage } from './pages/DiscrepancyPage.jsx';
import { IssueDetailPage, IssueListPage, IssueNewPage } from './pages/IssuePages.jsx';
import { MaterialListPage } from './pages/MaterialListPage.jsx';
import { ReceiptDetailPage, ReceiptListPage, ReceiptNewPage } from './pages/ReceiptPages.jsx';
import { StockMovementsPage } from './pages/StockMovementsPage.jsx';
import { StockPage } from './pages/StockPage.jsx';
import { WarehouseListPage } from './pages/WarehouseListPage.jsx';

export const inventoryRoutes = [
  {
    path: '/goods-receipts',
    element: (
      <PermissionGuard permission="inventory.receipt.read">
        <ReceiptListPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/goods-receipts/new',
    element: (
      <PermissionGuard permission="inventory.receipt.prepare">
        <ReceiptNewPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/goods-receipts/:id',
    element: (
      <PermissionGuard permission="inventory.receipt.read">
        <ReceiptDetailPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/material-issues',
    element: (
      <PermissionGuard permission="inventory.issue.read">
        <IssueListPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/material-issues/new',
    element: (
      <PermissionGuard permission="inventory.issue.prepare">
        <IssueNewPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/material-issues/:id',
    element: (
      <PermissionGuard permission="inventory.issue.read">
        <IssueDetailPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/transit-discrepancies',
    element: (
      <PermissionGuard permission="inventory.discrepancy.read">
        <DiscrepancyListPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/stock',
    element: (
      <PermissionGuard permission="inventory.stock.read">
        <StockPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/stock/movements',
    element: (
      <PermissionGuard permission="inventory.stock.read">
        <StockMovementsPage />
      </PermissionGuard>
    ),
  },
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
