// Shows its content only to a role with the permission. Owner: M1.
// Hiding is not security: the server refuses the request with 403 as well.
import { can } from '@constructflow/shared/src/roles.js';

import { NotAllowedState } from '../shared/ui/states.jsx';
import { useCurrentUser } from './useCurrentUser.js';

export function PermissionGuard({ permission, permissions, fallback = <NotAllowedState />, children }) {
  const { data: user } = useCurrentUser();
  return user && can(user.roles, permission, permissions) ? children : fallback;
}
