// The prefix of every document number (D77). Owner: M2.
// The names are the collections of design/04_DATA_MODEL.md. A new kind of record with a
// number is added here, nowhere else.
export const DOCUMENT_PREFIXES = Object.freeze({
  requisitions: 'REQ',
  rfqs: 'RFQ',
  quotations: 'QT',
  purchaseOrders: 'PO',
  goodsReceipts: 'GRN',
  materialIssues: 'ISS',
  warehouseTransfers: 'TR',
  stockAdjustments: 'ADJ',
  returnReceipts: 'RR',
  transitDiscrepancies: 'TD',
  materialPlans: 'MP',
  siteRequests: 'SR',
  siteReceipts: 'SRC',
  consumptions: 'USE',
  wastes: 'WST',
  siteReturns: 'RET',
  budgetRevisions: 'BR',
  invoices: 'INV',
  invoiceDisputes: 'DSP',
  payments: 'PAY',
  materialExpenses: 'EXP',
});
