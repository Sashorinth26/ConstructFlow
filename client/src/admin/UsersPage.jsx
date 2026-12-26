// Users (M1): the administrator adds people and gives them roles and places. Owner: M1.
import { ROLE_NAMES, ROLES } from '@constructflow/shared/src/roles.js';
import { useMutation } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router';

import { ConfirmDialog } from '../shared/ui/ConfirmDialog.jsx';
import { Dialog } from '../shared/ui/Dialog.jsx';
import { RecordListPage } from '../shared/ui/RecordListPage.jsx';
import { StatusBadge } from '../shared/ui/StatusBadge.jsx';
import { ErrorState } from '../shared/ui/states.jsx';
import { primaryButton, secondaryButton } from '../shared/ui/styles.js';
import { UserForm } from './UserForm.jsx';
import { resetPassword, usersApi } from './usersApi.js';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'roles', label: 'Roles', render: (u) => u.roles.map((role) => ROLE_NAMES[role]).join(', ') },
  {
    key: 'places',
    label: 'Places',
    numeric: true,
    render: (u) => u.projectIds.length + u.siteIds.length + u.warehouseIds.length,
  },
  { key: 'active', label: 'Status', render: (u) => <StatusBadge active={u.active} /> },
];

const filters = [
  { name: 'role', label: 'Role', options: ROLES.map((role) => [role, ROLE_NAMES[role]]) },
  { name: 'active', label: 'Status', options: [['true', 'Active'], ['false', 'Inactive']] },
];

// A new temporary password, for a user who forgot theirs.
function ResetPassword({ user, onDone, onSecret }) {
  const [asking, setAsking] = useState(false);
  const reset = useMutation({
    mutationFn: async () => {
      const { temporaryPassword } = await resetPassword(user.id);
      // Kept only on screen: not in the cache of the requests.
      onSecret({ name: user.name, password: temporaryPassword });
    },
    onSettled: () => {
      setAsking(false);
      onDone();
    },
  });
  return (
    <>
      <button type="button" className={secondaryButton} onClick={() => setAsking(true)}>
        Temporary password
      </button>
      {reset.error && <ErrorState error={reset.error} />}
      {asking && (
        <ConfirmDialog
          title={`New temporary password for ${user.name}?`}
          message="The old password stops working and the user is logged out."
          confirmLabel="Make password"
          busy={reset.isPending}
          onCancel={() => setAsking(false)}
          onConfirm={() => reset.mutate()}
        />
      )}
    </>
  );
}

export function UsersPage() {
  const me = useOutletContext();
  const [secret, setSecret] = useState(null);
  const api = useMemo(
    () => ({
      ...usersApi,
      async create(input) {
        const { user, temporaryPassword } = await usersApi.create(input);
        setSecret({ name: user.name, password: temporaryPassword });
        return user;
      },
    }),
    [],
  );
  return (
    <>
      <RecordListPage
        title="Users"
        description="Who may log in, with which roles and places."
        noun="user"
        queryKey="users"
        api={api}
        columns={columns}
        filters={filters}
        canManage
        Form={UserForm}
        // Nobody deactivates themselves (D60).
        canSwitch={(user) => user.id !== me.id}
        extraActions={(user, onDone) =>
          user.id !== me.id && <ResetPassword user={user} onDone={onDone} onSecret={setSecret} />
        }
      />
      {secret && (
        <Dialog title={`Temporary password for ${secret.name}`} onCancel={() => setSecret(null)}>
          <p className="mb-3 text-muted">
            Give it to the user now. It is shown only once, and must be changed at the first login.
          </p>
          <p className="mb-4 rounded-md bg-page p-3 text-center font-mono text-lg break-all select-all">
            {secret.password}
          </p>
          <div className="flex justify-end">
            <button type="button" className={primaryButton} onClick={() => setSecret(null)}>
              I have noted it
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
