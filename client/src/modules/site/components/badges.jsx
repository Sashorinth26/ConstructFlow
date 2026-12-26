// The status words of the site module. Owner: M3.
import { PHASE_STATUSES, PLAN_STATUSES, PROJECT_STATUSES, REQUEST_STATUSES, SITE_STATUSES } from '@constructflow/shared/src/site/statuses.js';

import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';

const TONES = {
  PLANNED: 'muted',
  ACTIVE: 'positive',
  ON_HOLD: 'warning',
  COMPLETED: 'info',
  CLOSED: 'muted',
  UNDER_CORRECTION: 'warning',
  IN_PROGRESS: 'info',
  DRAFT: 'muted',
  SUBMITTED: 'warning',
  APPROVED: 'positive',
  PARTLY_DELIVERED: 'info',
  DELIVERED: 'positive',
  CANCELLED: 'muted',
};

export const ProjectStatus = ({ status }) => <StatusBadge label={PROJECT_STATUSES[status]} tone={TONES[status]} />;
export const SiteStatus = ({ status }) => <StatusBadge label={SITE_STATUSES[status]} tone={TONES[status]} />;
export const PhaseStatus = ({ status }) => <StatusBadge label={PHASE_STATUSES[status]} tone={TONES[status]} />;

export const PlanStatus = ({ status }) => <StatusBadge label={PLAN_STATUSES[status]} tone={TONES[status]} />;
export const RequestStatus = ({ status }) => <StatusBadge label={REQUEST_STATUSES[status]} tone={TONES[status]} />;

