// Sends a visitor to the right page. Owner: M1.
// This is comfort only: the server checks every request again (common/auth/access.js).
import { Navigate, Outlet, useLocation } from 'react-router';

import { ErrorState, LoadingState } from '../shared/ui/states.jsx';
import { useCurrentUser, useNotice } from './useCurrentUser.js';

export function RequireLogin() {
  const { data: user, error, isPending, refetch } = useCurrentUser();
  const { pathname } = useLocation();
  const notice = useNotice();

  if (isPending) return <LoadingState />;
  if (error) {
    return (
      <main className="mx-auto max-w-lg p-4">
        <ErrorState error={error} onRetry={refetch} />
      </main>
    );
  }
  if (!user) {
    // After a logout the next person starts at the overview, not where this one stopped.
    const state = notice === 'loggedOut' ? null : { from: pathname };
    return <Navigate to="/login" replace state={state} />;
  }
  if (user.mustChangePassword && pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet context={user} />;
}
