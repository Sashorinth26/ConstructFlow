// Who sees the prices of a purchase order in the audit log (D113). Owner: M1.
// A reader with procurement.quotation.read; or, for a project order, finance.cost.read for
// that project (D121). So not the administrator. Typed reasons may quote a price.
export const orderAuditRule = (orderRecords) => ({
  recordType: 'purchaseOrder',
  permission: 'procurement.quotation.read',
  or: 'finance.cost.read',
  keep: ['status', 'number', 'promisedDate'],
  kinds: [],
  async places(entry) {
    const projectId = await orderRecords.projectOf(entry.recordId);
    return projectId ? { project: projectId } : null;
  },
  hideReason: true,
});
