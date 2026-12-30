// The pages of the site module. Owner: M3.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { PlanDetailPage, PlanListPage, PlanNewPage } from './pages/MaterialPlanPages.jsx';
import { RequestDetailPage, RequestListPage, RequestNewPage } from './pages/SiteRequestPages.jsx';
import { ProjectDetailPage } from './pages/ProjectDetailPage.jsx';
import { ProjectListPage } from './pages/ProjectListPage.jsx';
import {
  SiteReceiptDetailPage,
  SiteReceiptListPage,
  SiteReceiptNewPage,
  SiteStockPage,
} from './pages/SiteReceiptPages.jsx';

const guarded = (path, permission, page) => ({
  path,
  element: <PermissionGuard permission={permission}>{page}</PermissionGuard>,
});

export const siteRoutes = [
  guarded('/material-plans', 'site.plan.read', <PlanListPage />),
  guarded('/material-plans/new', 'site.plan.prepare', <PlanNewPage />),
  guarded('/material-plans/:id', 'site.plan.read', <PlanDetailPage />),
  guarded('/site-requests', 'site.request.read', <RequestListPage />),
  guarded('/site-requests/new', 'site.request.prepare', <RequestNewPage />),
  guarded('/site-requests/:id', 'site.request.read', <RequestDetailPage />),
  guarded('/site-receipts', 'site.receipt.read', <SiteReceiptListPage />),
  guarded('/site-receipts/new', 'site.receipt.confirm', <SiteReceiptNewPage />),
  guarded('/site-receipts/:id', 'site.receipt.read', <SiteReceiptDetailPage />),
  guarded('/site-stock', 'site.stock.read', <SiteStockPage />),
  {
    path: '/projects',
    element: (
      <PermissionGuard permission="site.project.read">
        <ProjectListPage />
      </PermissionGuard>
    ),
  },
  {
    path: '/projects/:id',
    element: (
      <PermissionGuard permission="site.project.read">
        <ProjectDetailPage />
      </PermissionGuard>
    ),
  },
];
