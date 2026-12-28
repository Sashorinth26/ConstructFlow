// The procurement permissions built so far (design/03_PERMISSIONS.md). Owner: M1.
export const PROCUREMENT_PERMISSIONS = Object.freeze({
  'procurement.supplier.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'FO', 'FM', 'AU']),
  'procurement.supplier.manage': Object.freeze(['PO', 'PM']),
  'procurement.supplier.deactivate': Object.freeze(['PM']),
  'procurement.requisition.read': Object.freeze(['PO', 'PM', 'SK', 'WM', 'PJ', 'FM', 'AU']),
  'procurement.requisition.prepare': Object.freeze(['PO', 'WM']),
  'procurement.requisition.approve': Object.freeze(['PM']),
  'procurement.rfq.read': Object.freeze(['PO', 'PM', 'AU']),
  'procurement.rfq.manage': Object.freeze(['PO']),
  'procurement.rfq.setWeights': Object.freeze(['PM']),
  'procurement.quotation.read': Object.freeze(['PO', 'PM', 'FM', 'AU']),
  'procurement.quotation.record': Object.freeze(['PO']),
  'procurement.quotation.select': Object.freeze(['PO']),
});
