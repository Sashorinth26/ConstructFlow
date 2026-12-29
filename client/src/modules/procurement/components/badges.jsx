// The statuses of a requisition, a request for quotation and a quotation. Owner: M1.
import { ORDER_STATUSES, QUOTATION_STATUSES, REQUISITION_STATUSES, RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';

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

const QUOTATION_TONES = { DRAFT: 'muted', RECORDED: 'info', SELECTED: 'positive', NOT_SELECTED: 'muted', WITHDRAWN: 'muted' };

export const QuotationStatus = ({ status }) => (
  <StatusBadge label={QUOTATION_STATUSES[status]} tone={QUOTATION_TONES[status]} />
);

// "Late", "New" and "Expired", as words beside the offer.
export const QuotationMarks = ({ quotation }) => (
  <>
    {quotation.late && <StatusBadge label="Late" tone="warning" />}
    {quotation.rating === null && <StatusBadge label="New" tone="info" />}
    {quotation.expired && <StatusBadge label="Expired" tone="warning" />}
  </>
);

const ORDER_TONES = {
  DRAFT: 'muted',
  SUBMITTED: 'warning',
  APPROVED: 'positive',
  ISSUED: 'info',
  PARTLY_RECEIVED: 'info',
  RECEIVED: 'positive',
  CLOSED_SHORT: 'muted',
  CANCELLED: 'muted',
};

export const OrderStatus = ({ status }) => <StatusBadge label={ORDER_STATUSES[status]} tone={ORDER_TONES[status]} />;
