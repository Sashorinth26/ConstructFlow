// The statuses of projects, sites and phases (design/02, D93). Owner: M3.
export const PROJECT_STATUSES = Object.freeze({
  PLANNED: 'Planned',
  ACTIVE: 'Active',
  ON_HOLD: 'On hold',
  COMPLETED: 'Completed',
});

// Which status a project may change to from each status (D62).
export const PROJECT_CHANGES = Object.freeze({
  PLANNED: Object.freeze(['ACTIVE']),
  ACTIVE: Object.freeze(['ON_HOLD', 'COMPLETED']),
  ON_HOLD: Object.freeze(['ACTIVE']),
  COMPLETED: Object.freeze(['ACTIVE']),
});

export const SITE_STATUSES = Object.freeze({
  ACTIVE: 'Active',
  CLOSED: 'Closed',
  UNDER_CORRECTION: 'Under correction',
});

export const PHASE_STATUSES = Object.freeze({
  PLANNED: 'Planned',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
});

export const PLAN_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  CANCELLED: 'Cancelled',
});

export const REQUEST_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  APPROVED: 'Approved',
  PARTLY_DELIVERED: 'Partly delivered',
  DELIVERED: 'Delivered',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
});

// A site receipt is created as posted (design/02).
export const SITE_RECEIPT_STATUSES = Object.freeze({ POSTED: 'Posted', REVERSED: 'Reversed' });

// D119.
export const REQUEST_PRIORITIES = Object.freeze({ NORMAL: 'Normal', URGENT: 'Urgent' });

