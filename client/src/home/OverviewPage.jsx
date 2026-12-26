// Who you are and what you are assigned to. No figures until a module has real ones. Owner: M3.
import { ROLE_NAMES } from '@constructflow/shared/src/roles.js';
import { useLocation, useOutletContext } from 'react-router';

import { Alert } from '../shared/ui/Alert.jsx';
import { PageHeader } from '../shared/ui/PageHeader.jsx';
import { card } from '../shared/ui/styles.js';
import { AssignedPlaces } from './AssignedPlaces.jsx';

export function OverviewPage() {
  const user = useOutletContext();
  const { state } = useLocation();
  return (
    <>
      <PageHeader title="Overview" description="Your account and assigned places." />
      {state?.passwordChanged && (
        <div className="mb-4">
          <Alert tone="positive">Your new password is saved.</Alert>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className={card} aria-labelledby="you">
          <h2 id="you" className="mb-3 text-lg font-bold">
            {user.name}
          </h2>
          <dl className="space-y-3">
            <div>
              <dt className="text-sm text-muted">Email</dt>
              <dd className="break-all">{user.email}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{user.roles.length === 1 ? 'Role' : 'Roles'}</dt>
              <dd>{user.roles.map((role) => ROLE_NAMES[role] ?? role).join(', ')}</dd>
            </div>
          </dl>
        </section>
        <AssignedPlaces user={user} />
      </div>
      <p className="mt-4 text-muted">
        Suppliers, materials, warehouses, opening stock and projects can be managed. Purchasing,
        site use and most finance pages are not built yet.
      </p>
    </>
  );
}
