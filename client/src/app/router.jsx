// Every page and its address. Owner: M3.
import { Link } from 'react-router';

import { UsersPage } from '../admin/UsersPage.jsx';
import { PermissionGuard } from '../auth/PermissionGuard.jsx';
import { financeRoutes } from '../modules/finance/routes.jsx';
import { inventoryRoutes } from '../modules/inventory/routes.jsx';
import { procurementRoutes } from '../modules/procurement/routes.jsx';
import { siteRoutes } from '../modules/site/routes.jsx';

import { ChangePasswordPage } from '../auth/ChangePasswordPage.jsx';
import { LoginPage } from '../auth/LoginPage.jsx';
import { RequireLogin } from '../auth/RequireLogin.jsx';
import { OverviewPage } from '../home/OverviewPage.jsx';
import { ProfilePage } from '../home/ProfilePage.jsx';
import { EmptyState } from '../shared/ui/states.jsx';
import { AppShell } from './layout/AppShell.jsx';

const notFound = (
  <EmptyState message="There is no page at this address.">
    <Link to="/" className="font-semibold text-positive underline">
      Go to the overview
    </Link>
  </EmptyState>
);

export const routes = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireLogin />,
    children: [
      { path: '/change-password', element: <ChangePasswordPage /> },
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <OverviewPage /> },
          { path: '/profile', element: <ProfilePage /> },
          {
            path: '/users',
            element: (
              <PermissionGuard permission="shared.user.manage">
                <UsersPage />
              </PermissionGuard>
            ),
          },
          ...procurementRoutes,
          ...inventoryRoutes,
          ...siteRoutes,
          ...financeRoutes,
          { path: '*', element: notFound },
        ],
      },
    ],
  },
];
