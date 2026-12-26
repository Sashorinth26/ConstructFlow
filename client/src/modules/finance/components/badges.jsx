// The status word of a budget. Owner: M4.
import { BUDGET_STATUSES } from '@constructflow/shared/src/finance/statuses.js';

import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';

const TONES = { DRAFT: 'warning', SUBMITTED: 'info', APPROVED: 'positive', CANCELLED: 'muted' };

export const BudgetStatus = ({ status }) => <StatusBadge label={BUDGET_STATUSES[status]} tone={TONES[status]} />;
