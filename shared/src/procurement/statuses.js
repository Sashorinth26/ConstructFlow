// The statuses of purchase requisitions (design/02). Owner: M1.
// PARTLY_ORDERED and ORDERED are set by issuing and cancelling purchase orders.
export const REQUISITION_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  PARTLY_ORDERED: 'Partly ordered',
  ORDERED: 'Ordered',
  CANCELLED: 'Cancelled',
});

// Why something is bought (D13).
// Requisitions that may still be asked about and ordered: approved, maybe partly ordered.
export const BUYABLE_REQUISITION_STATUSES = Object.freeze(['APPROVED', 'PARTLY_ORDERED']);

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

// Purchase orders (design/02). PARTLY_RECEIVED and RECEIVED come with goods receipts.
export const ORDER_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  ISSUED: 'Issued',
  PARTLY_RECEIVED: 'Partly received',
  RECEIVED: 'Received',
  CLOSED_SHORT: 'Closed short',
  CANCELLED: 'Cancelled',
});
// A quotation has at most one order in one of these (the database enforces it).
export const ACTIVE_ORDER_STATUSES = Object.freeze(
  Object.keys(ORDER_STATUSES).filter((status) => status !== 'CANCELLED'),
);
// The supplier has the order, and more may still arrive.
export const OPEN_ORDER_STATUSES = Object.freeze(['ISSUED', 'PARTLY_RECEIVED']);
