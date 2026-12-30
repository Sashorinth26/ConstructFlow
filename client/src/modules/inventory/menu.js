// The inventory items of the menu and the permission each needs. Owner: M2.
export const inventoryMenu = [
  { to: '/materials', label: 'Materials', section: 'Inventory', permission: 'inventory.material.read' },
  { to: '/warehouses', label: 'Warehouses', section: 'Inventory', permission: 'inventory.warehouse.read' },
  { to: '/goods-receipts', label: 'Goods receipts', section: 'Inventory', permission: 'inventory.receipt.read' },
  { to: '/material-issues', label: 'Material issues', section: 'Inventory', permission: 'inventory.issue.read' },
  { to: '/transit-discrepancies', label: 'Missing deliveries', section: 'Inventory', permission: 'inventory.discrepancy.read' },
  { to: '/stock', label: 'Stock', section: 'Inventory', permission: 'inventory.stock.read' },
  { to: '/stock/movements', label: 'Stock movements', section: 'Inventory', permission: 'inventory.stock.read' },
];
