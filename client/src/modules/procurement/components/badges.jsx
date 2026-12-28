// The status of a requisition. Owner: M1.
import { REQUISITION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';

import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';

const TONES = {
  DRAFT: 'muted',
  SUBMITTED: 'warning',
  APPROVED: 'positive',
  PARTLY_ORDERED: 'info',
  ORDERED: 'info',
  CANCELLED: 'muted',
};

export const RequisitionStatus = ({ status }) => (
  <StatusBadge label={REQUISITION_STATUSES[status]} tone={TONES[status]} />
);
