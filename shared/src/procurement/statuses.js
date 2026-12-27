// The statuses of purchase requisitions (design/02). Owner: M1.
// PARTLY_ORDERED and ORDERED come with purchase orders, which are not built.
export const REQUISITION_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  PARTLY_ORDERED: 'Partly ordered',
  ORDERED: 'Ordered',
  CANCELLED: 'Cancelled',
});

// Why something is bought (D13).
export const REQUISITION_SOURCES = Object.freeze({ SITE_REQUEST: 'Site request', REPLENISHMENT: 'Refill' });
