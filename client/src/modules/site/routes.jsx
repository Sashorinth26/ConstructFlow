// The pages of the site module. Owner: M3.
// The guard only hides: the server refuses the requests with 403 as well.
import { PermissionGuard } from '../../auth/PermissionGuard.jsx';
import { ProjectDetailPage } from './pages/ProjectDetailPage.jsx';
import { ProjectListPage } from './pages/ProjectListPage.jsx';

export const siteRoutes = [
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
