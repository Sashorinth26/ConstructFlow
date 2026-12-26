// The frame of every page after login: menu, top bar, content. Owner: M3.
import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, useOutletContext } from 'react-router';

import { useLogout } from '../../auth/useCurrentUser.js';
import { ErrorState } from '../../shared/ui/states.jsx';
import { secondaryButton } from '../../shared/ui/styles.js';
import { MENU, visibleItems } from '../menu.js';
import { Sidebar } from './Sidebar.jsx';
import { Topbar } from './Topbar.jsx';

// The width from which the menu is always visible (Tailwind's "lg").
const WIDE = '(min-width: 64rem)';

// The menu name of a page; a page below one (a project) has the name of its list.
const pageTitle = (pathname) =>
  (MENU.find((item) => item.to === pathname) ??
    MENU.find((item) => item.to !== '/' && pathname.startsWith(`${item.to}/`)))?.label;

export function AppShell() {
  const user = useOutletContext();
  const logout = useLogout();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const menuButton = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    // The keyboard moves into the menu, and back to the button when it closes.
    const button = menuButton.current;
    document.querySelector('#main-menu button')?.focus();
    const close = () => setOpen(false);
    const onKey = (event) => event.key === 'Escape' && close();
    const wide = window.matchMedia?.(WIDE);
    document.addEventListener('keydown', onKey);
    wide?.addEventListener('change', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      wide?.removeEventListener('change', close);
      button?.focus();
    };
  }, [open]);

  return (
    <div className="flex min-h-screen">
      <Sidebar
        id="main-menu"
        items={visibleItems(user.roles)}
        open={open}
        onClose={() => setOpen(false)}
      />
      {open && (
        <div aria-hidden="true" className="fixed inset-0 z-10 bg-ink/50 lg:hidden" onClick={() => setOpen(false)} />
      )}
      {/* "inert": while the phone menu is open, the page behind cannot be reached. */}
      <div className="flex min-w-0 flex-1 flex-col" inert={open}>
        <Topbar
          user={user}
          title={pageTitle(pathname)}
          loggingOut={logout.isPending}
          onLogout={() => logout.mutate()}
          menuButton={
            <button
              ref={menuButton}
              type="button"
              className={`${secondaryButton} lg:hidden`}
              aria-expanded={open}
              aria-controls="main-menu"
              onClick={() => setOpen(true)}
            >
              Menu
            </button>
          }
        />
        <main className="mx-auto w-full max-w-7xl p-4 lg:p-8">
          {logout.error && (
            <div className="mb-4">
              <ErrorState error={logout.error} />
            </div>
          )}
          <Outlet context={user} />
        </main>
      </div>
    </div>
  );
}
