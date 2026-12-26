// The project permissions (design/03_PERMISSIONS.md). Owner: M3.
export const SITE_PERMISSIONS = Object.freeze({
  'site.project.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FO', 'FM', 'AD', 'AU']),
  'site.project.create': Object.freeze(['AD']),
  'site.project.manage': Object.freeze(['PJ']),
});
