// The pages of the procurement module. Owner: M1.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { OrderDetailPage, OrderListPage, OrderNewPage } from './pages/OrderPages.jsx';
import { QuotationDetailPage, QuotationListPage, QuotationNewPage } from './pages/QuotationPages.jsx';
import { RequisitionDetailPage, RequisitionListPage, RequisitionNewPage } from './pages/RequisitionPages.jsx';
import { RfqDetailPage, RfqListPage, RfqNewPage } from './pages/RfqPages.jsx';
import { SupplierDetailPage } from './pages/SupplierDetailPage.jsx';
import { SupplierListPage } from './pages/SupplierListPage.jsx';

const guarded = (path, permission, page) => ({
  path,
  element: <PermissionGuard permission={permission}>{page}</PermissionGuard>,
});

export const procurementRoutes = [
  guarded('/requisitions', 'procurement.requisition.read', <RequisitionListPage />),
  guarded('/requisitions/new', 'procurement.requisition.prepare', <RequisitionNewPage />),
  guarded('/requisitions/:id', 'procurement.requisition.read', <RequisitionDetailPage />),
  guarded('/rfqs', 'procurement.rfq.read', <RfqListPage />),
  guarded('/rfqs/new', 'procurement.rfq.manage', <RfqNewPage />),
  guarded('/rfqs/:id', 'procurement.rfq.read', <RfqDetailPage />),
  guarded('/quotations', 'procurement.quotation.read', <QuotationListPage />),
  guarded('/quotations/new', 'procurement.quotation.record', <QuotationNewPage />),
  guarded('/quotations/:id', 'procurement.quotation.read', <QuotationDetailPage />),
  guarded('/purchase-orders', 'procurement.order.read', <OrderListPage />),
  guarded('/purchase-orders/new', 'procurement.order.prepare', <OrderNewPage />),
  guarded('/purchase-orders/:id', 'procurement.order.read', <OrderDetailPage />),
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
