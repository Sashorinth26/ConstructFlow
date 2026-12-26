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
