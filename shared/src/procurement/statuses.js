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

// Requests for quotation (design/02). A line is in at most one open one (D127).
export const RFQ_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  SENT: 'Sent',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
});
export const OPEN_RFQ_STATUSES = Object.freeze(['DRAFT', 'SENT']);

// The scoring weights of a new request for quotation (D25).
export const DEFAULT_WEIGHTS = Object.freeze({ price: 50, delivery: 30, quality: 20 });

// Supplier quotations (design/02). "Expired" and "Late" are calculated from dates.
export const QUOTATION_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  RECORDED: 'Recorded',
  SELECTED: 'Selected',
  NOT_SELECTED: 'Not selected',
  WITHDRAWN: 'Withdrawn',
});
// A supplier has at most one of these for one request (the database enforces it).
export const ACTIVE_QUOTATION_STATUSES = Object.freeze(['DRAFT', 'RECORDED', 'SELECTED', 'NOT_SELECTED']);

// A supplier without a rating is scored as 3.0 out of 5 (D51), in hundredths.
export const NEUTRAL_RATING_HUNDREDTHS = 300;
