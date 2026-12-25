// The roles and which role has which permission (design/03_PERMISSIONS.md). Owner: M1.
// Used by the server, which decides, and later by the website, which only hides buttons.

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

// The shared permissions. Each module adds its own when its routes are built.
export const PERMISSIONS = Object.freeze({
  'shared.user.manage': Object.freeze(['AD']),
  'shared.audit.read': Object.freeze(['AD', 'AU']),
});
