// The procurement items of the menu and the permission each needs. Owner: M1.
export const procurementMenu = [
  { to: '/requisitions', label: 'Requisitions', section: 'Procurement', permission: 'procurement.requisition.read' },
  { to: '/rfqs', label: 'RFQs', section: 'Procurement', permission: 'procurement.rfq.read' },
  { to: '/quotations', label: 'Quotations', section: 'Procurement', permission: 'procurement.quotation.read' },
  { to: '/purchase-orders', label: 'Purchase orders', section: 'Procurement', permission: 'procurement.order.read' },
  { to: '/suppliers', label: 'Suppliers', section: 'Procurement', permission: 'procurement.supplier.read' },
];
