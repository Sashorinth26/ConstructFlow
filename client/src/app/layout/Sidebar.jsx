// The menu. On a phone it opens over the page. Owner: M3.
import { NavLink } from 'react-router';

import { LogoTile } from '../../shared/ui/Brand.jsx';

export function Sidebar({ id, items, open, onClose }) {
  return (
    <div
      id={id}
      className={`on-dark fixed inset-y-0 left-0 z-20 w-64 flex-col overflow-y-auto bg-sidebar p-3 text-sidebar-text lg:static lg:flex ${open ? 'flex' : 'hidden'}`}
    >
      <div className="flex items-center gap-3 px-2 py-2">
        <LogoTile className="w-14" />
        <p className="text-lg font-bold text-surface">
          ConstructFlow
          <span className="block text-xs font-normal text-sidebar-text">Material operations</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-2 min-h-11 rounded-md border border-sidebar-active px-3 text-left font-semibold text-surface lg:hidden"
      >
        Close menu
      </button>
      <nav aria-label="Main menu" className="mt-4">
        {/* Items without a section belong to the workspace; the others are grouped. */}
        {[...new Set(items.map((item) => item.section ?? 'Workspace'))].map((section) => (
          <div key={section} className="mb-3">
            <p className="px-3 pb-2 text-xs font-semibold tracking-wide uppercase">{section}</p>
            <ul className="space-y-1">
              {items
                .filter((item) => (item.section ?? 'Workspace') === section)
                .map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/' || item.to === '/stock'}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `block min-h-11 rounded-md border-l-4 px-3 py-2.5 ${isActive ? 'border-primary bg-sidebar-active font-semibold text-surface' : 'border-transparent'}`
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
