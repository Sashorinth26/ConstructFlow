// The statuses of goods receipts (design/02). Owner: M2.
export const RECEIPT_STATUSES = Object.freeze({ DRAFT: 'Draft', POSTED: 'Posted', REVERSED: 'Reversed' });
// The statuses of material issues (design/02). The site receipt makes an issue CONFIRMED.
export const ISSUE_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  DISPATCHED: 'Dispatched',
  CONFIRMED: 'Confirmed',
  REVERSED: 'Reversed',
});
// Missing deliveries (design/02). CANCELLED: the site receipt that reported it was
// reversed (D162).
export const DISCREPANCY_STATUSES = Object.freeze({
  OPEN: 'Open',
  FOUND: 'Found',
  LOSS_AUTHORIZED: 'Loss authorized',
  RETURNED_TO_STOCK: 'Returned to stock',
  CANCELLED: 'Cancelled',
});
// The statuses in which the finance manager has decided.
export const DECIDED_STATUSES = Object.freeze(['LOSS_AUTHORIZED', 'RETURNED_TO_STOCK']);
