// The requests for quotation of one requisition, on its page (design/06). Owner: M1.
import { BUYABLE_REQUISITION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, secondaryButton } from '../../../shared/ui/styles.js';
import { rfqsOf } from '../api/rfqApi.js';
import { RfqStatus } from './badges.jsx';

export function RequisitionRfqs({ requisition, user }) {
  const found = useQuery({ queryKey: ['rfqs', 'list', requisition.id], queryFn: () => rfqsOf(requisition.id) });
  const mayAsk =
    can(user.roles, 'procurement.rfq.manage') &&
    BUYABLE_REQUISITION_STATUSES.includes(requisition.status) &&
    !requisition.requestClosed;
  return (
    <section className={card} aria-label="Requests for quotation">
      <h2 className="mb-2 font-bold">Requests for quotation</h2>
      {found.isPending && <LoadingState />}
      {found.error && <ErrorState error={found.error} onRetry={found.refetch} />}
      {found.data?.items.length === 0 && <p className="text-muted">No supplier has been asked yet.</p>}
      <ul className="space-y-2">
        {found.data?.items.map((rfq) => (
          <li key={rfq.id} className="flex flex-wrap items-center gap-2">
            <Link to={`/rfqs/${rfq.id}`} className="font-semibold text-positive underline">
              {rfq.number}
            </Link>
            <RfqStatus status={rfq.status} />
            <span className="break-words text-sm text-muted">{rfq.suppliers.map((s) => s.name).join(', ')}</span>
          </li>
        ))}
      </ul>
      {mayAsk && (
        <p className="mt-3">
          <Link to={`/rfqs/new?requisition=${requisition.id}`} className={`${secondaryButton} inline-flex items-center`}>
            New request for quotation
          </Link>
        </p>
      )}
    </section>
  );
}
