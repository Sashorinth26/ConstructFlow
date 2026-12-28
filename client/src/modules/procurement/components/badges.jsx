// The statuses of a requisition and of a request for quotation. Owner: M1.
import { REQUISITION_STATUSES, RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';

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

const RFQ_TONES = { DRAFT: 'muted', SENT: 'info', CLOSED: 'positive', CANCELLED: 'muted' };

export const RfqStatus = ({ status }) => <StatusBadge label={RFQ_STATUSES[status]} tone={RFQ_TONES[status]} />;
