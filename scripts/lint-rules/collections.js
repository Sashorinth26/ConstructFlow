// Which module owns which collection (docs/design/04_DATA_MODEL.md, section 3). Owner: M1.
// "Only the owner's code writes to it." A test compares this list with the document.
// A new collection is added to the design first, then here.
export const COLLECTIONS = Object.freeze({
  procurement: Object.freeze([
    'suppliers',
    'requisitions',
    'rfqs',
    'quotations',
    'purchaseOrders',
    'supplierEvaluations',
  ]),
  inventory: Object.freeze([
    'materials',
    'warehouses',
    'stockBalances',
    'reservations',
    'stockMovements',
    'goodsReceipts',
    'materialIssues',
    'warehouseTransfers',
    'stockAdjustments',
    'returnReceipts',
    'transitDiscrepancies',
  ]),
  site: Object.freeze([
    'projects',
    'sites',
    'materialPlans',
    'siteRequests',
    'siteReceipts',
    'consumptions',
    'wastes',
    'siteReturns',
    'siteBalances',
  ]),
  finance: Object.freeze([
    'budgets',
    'budgetRevisions',
    'invoices',
    'invoiceDisputes',
    'payments',
    'materialExpenses',
    'materialCostBalances',
    'costEntries',
  ]),
  // Used by every module, reached only through the services in server/src/common/.
  shared: Object.freeze([
    'users',
    'sessions',
    'auditLogs',
    'counters',
    'idempotencyKeys',
    'attachments',
  ]),
});
