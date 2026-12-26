// Who is logged in, and logout. Owner: M3.
import { ROLE_NAMES } from '@constructflow/shared/src/roles.js';

import { LogoTile } from '../../shared/ui/Brand.jsx';
import { secondaryButton } from '../../shared/ui/styles.js';

export function Topbar({ user, title, menuButton, onLogout, loggingOut }) {
  const roles = user.roles.map((role) => ROLE_NAMES[role] ?? role).join(', ');
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-3 lg:px-8">
      {menuButton}
      {/* On a phone the sidebar is closed, so the header carries the logo and name. */}
      <div className="flex items-center gap-2 lg:hidden">
        <LogoTile className="w-12" />
        <p className="font-bold">ConstructFlow</p>
      </div>
      {title && (
        <p className="hidden text-muted sm:block">
          Workspace <span aria-hidden="true">/</span> <b className="text-ink">{title}</b>
        </p>
      )}
      {/* On a phone this takes a line of its own, under the menu button and the logo. */}
      <div className="ml-auto flex w-full min-w-0 items-center justify-end gap-3 sm:w-auto">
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
