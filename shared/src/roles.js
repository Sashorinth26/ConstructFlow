// The roles and which role has which permission (design/03_PERMISSIONS.md). Owner: M1.
// Used by the server, which decides, and by the website, which only hides things.
import { FINANCE_PERMISSIONS } from './finance/permissions.js';
import { INVENTORY_PERMISSIONS } from './inventory/permissions.js';
import { PROCUREMENT_PERMISSIONS } from './procurement/permissions.js';
import { SITE_PERMISSIONS } from './site/permissions.js';

export const ROLES = Object.freeze([
  'PO', // procurement officer
  'PM', // procurement manager
  'SK', // storekeeper
  'WM', // warehouse manager
  'SE', // site engineer
  'PJ', // project manager
  'FO', // finance officer
  'FM', // finance manager
  'AD', // administrator
  'AU', // owner / auditor, read only
]);

export const ADMIN_ROLE = 'AD';

// What a screen shows for each code.
export const ROLE_NAMES = Object.freeze({
  PO: 'Procurement officer',
  PM: 'Procurement manager',
  SK: 'Storekeeper',
  WM: 'Warehouse manager',
  SE: 'Site engineer',
  PJ: 'Project manager',
  FO: 'Finance officer',
  FM: 'Finance manager',
  AD: 'Administrator',
  AU: 'Owner / auditor',
});

// The shared permissions, and those of each module that has routes.
export const PERMISSIONS = Object.freeze({
  ...INVENTORY_PERMISSIONS,
  ...SITE_PERMISSIONS,
  ...PROCUREMENT_PERMISSIONS,
  ...FINANCE_PERMISSIONS,
  'shared.user.manage': Object.freeze(['AD']),
  'shared.audit.read': Object.freeze(['AD', 'AU']),
});

// Does one of these roles have the permission? No name means: everybody logged in.
// The website uses this only to hide things. The server decides (server/src/common/auth/access.js).
export function can(roles, name, permissions = PERMISSIONS) {
  if (!name) return true;
  return Object.hasOwn(permissions, name) && roles.some((role) => permissions[name].includes(role));
}
