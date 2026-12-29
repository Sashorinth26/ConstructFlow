// Who sees a quotation's prices in the audit log (D113). Owner: M1.
// Only a reader with procurement.quotation.read; so not the administrator. A quotation
// belongs to no place of its own (the roles that may read it see all purchasing).
export const quotationAuditRule = () => ({
  recordType: 'quotation',
  permission: 'procurement.quotation.read',
  keep: ['status'],
  kinds: [],
  places: async () => null,
  hideReason: true,
});
