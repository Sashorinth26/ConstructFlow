// The project permissions (design/03_PERMISSIONS.md). Owner: M3.
export const SITE_PERMISSIONS = Object.freeze({
  'site.plan.read': Object.freeze(['SE', 'PJ', 'AU']),
  'site.plan.prepare': Object.freeze(['SE']),
  'site.plan.approve': Object.freeze(['PJ']),
  'site.request.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FM', 'AU']),
  'site.request.prepare': Object.freeze(['SE']),
  'site.request.approve': Object.freeze(['PJ']),
  'site.request.close': Object.freeze(['PJ']),
  'site.project.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FO', 'FM', 'AD', 'AU']),
  'site.project.create': Object.freeze(['AD']),
  'site.project.manage': Object.freeze(['PJ']),
});
