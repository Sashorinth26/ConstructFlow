// Who is logged in, and logout. Owner: M3.
import { ROLE_NAMES } from '@constructflow/shared/src/roles.js';

import { secondaryButton } from '../../shared/ui/styles.js';

export function Topbar({ user, title, menuButton, onLogout, loggingOut }) {
  const roles = user.roles.map((role) => ROLE_NAMES[role] ?? role).join(', ');
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3 lg:px-8">
      {menuButton}
      {title && (
        <p className="hidden text-muted sm:block">
          Workspace <span aria-hidden="true">/</span> <b className="text-ink">{title}</b>
        </p>
      )}
      <div className="ml-auto flex min-w-0 items-center gap-3">
        <p className="min-w-0 text-right leading-tight">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-sm text-muted">{roles}</span>
        </p>
        <button type="button" className={secondaryButton} disabled={loggingOut} onClick={onLogout}>
          Log out
        </button>
      </div>
    </header>
  );
}
