// The inventory permissions built so far (design/03_PERMISSIONS.md). Owner: M2.
export const INVENTORY_PERMISSIONS = Object.freeze({
  'inventory.material.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FO', 'FM', 'AU']),
  'inventory.material.manage': Object.freeze(['WM']),
  'inventory.warehouse.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FM', 'AD', 'AU']),
  'inventory.warehouse.manage': Object.freeze(['AD']),
  'inventory.stock.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'PJ', 'FM', 'AU']),
  'inventory.stock.configure': Object.freeze(['WM']),
  'inventory.receipt.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'FO', 'FM', 'AU']),
  'inventory.receipt.prepare': Object.freeze(['SK']),
  'inventory.receipt.post': Object.freeze(['WM']),
  'inventory.receipt.reverse': Object.freeze(['WM']),
  // Reserving free stock for the shortage of a site request (D159).
  'inventory.stock.reserve': Object.freeze(['WM']),
  'inventory.issue.read': Object.freeze(['SK', 'WM', 'SE', 'PJ', 'AU']),
  'inventory.issue.prepare': Object.freeze(['SK']),
  'inventory.issue.dispatch': Object.freeze(['WM']),
  'inventory.issue.reverse': Object.freeze(['WM']),
  // Missing deliveries. The finance manager decides about them (D11, D52).
  'inventory.discrepancy.read': Object.freeze(['SK', 'WM', 'SE', 'PJ', 'FM', 'AU']),
  'inventory.discrepancy.confirmFound': Object.freeze(['WM']),
  'inventory.discrepancy.decide': Object.freeze(['FM']),
  'inventory.discrepancy.reverse': Object.freeze(['FM']),
});
