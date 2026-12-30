// Missing deliveries (M2.4; design/06): the list, and the decision panel of the chosen one.
// The address keeps the ID (?record=...). No price is shown. Owner: M2.
import { DISCREPANCY_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext, useSearchParams } from 'react-router';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useSteps } from '../../../shared/ui/useSteps.jsx';
import { discrepancyApi } from '../api/discrepancyApi.js';

const TONES = { OPEN: 'warning', FOUND: 'warning', LOSS_AUTHORIZED: 'muted', RETURNED_TO_STOCK: 'positive', CANCELLED: 'muted' };
const Status = ({ status }) => <StatusBadge label={DISCREPANCY_STATUSES[status]} tone={TONES[status]} />;

// reason: asks for a note first.
const STEPS = {
  found: {
    title: 'Confirm that the goods were found?',
    message: 'The finance manager then decides whether they return to stock.',
    label: 'Confirm found',
    reason: true,
    reasonLabel: 'Note',
    done: 'Marked as found.',
  },
  lose: {
    title: 'Authorize the loss?',
    message: 'The goods become a company loss, not a project cost.',
    label: 'Authorize loss',
    reason: true,
    reasonLabel: 'Note',
    done: 'Loss authorized.',
  },
  takeBack: {
    title: 'Return the found goods to stock?',
    message: 'They enter the warehouse again at the value they left with.',
    label: 'Return to stock',
    reason: true,
    reasonLabel: 'Note',
    done: 'Returned to stock.',
  },
  reverse: {
    title: 'Reverse this loss?',
    message:
      'The goods are on the way again. They stay marked as found only if a warehouse manager had confirmed them.',
    label: 'Reverse loss',
    reason: true,
    done: 'Reversed.',
  },
};

export function DiscrepancyListPage() {
  const [params, setParams] = useSearchParams();
  const openId = params.get('record');
  return (
    <RecordListPage
      title="Missing deliveries"
      description="What a site did not receive, and what was decided."
      noun="missing delivery"
      queryKey="discrepancies"
      api={discrepancyApi}
      above={openId && <Panel key={openId} id={openId} onClose={() => setParams({})} />}
      columns={[
        { key: 'number', label: 'Record' },
        { key: 'issueNumber', label: 'Issue' },
        { key: 'material', label: 'Material', render: (r) => r.material.name },
        { key: 'missing', label: 'Missing', numeric: true, render: (r) => `${r.missing} ${r.material.unit}` },
        { key: 'site', label: 'Site', render: (r) => r.site.name },
        { key: 'daysOpen', label: 'Days', numeric: true, render: (r) => r.daysOpen ?? '–' },
        { key: 'status', label: 'Status', render: (r) => <Status status={r.status} /> },
      ]}
      filters={[{ name: 'status', label: 'Status', options: Object.entries(DISCREPANCY_STATUSES) }]}
      searchLabel={null}
      onOpenRow={(found) => setParams({ record: found.id })}
    />
  );
}

function Panel({ id, onClose }) {
  const user = useOutletContext();
  const queryClient = useQueryClient();
  const detail = useQuery({ queryKey: ['discrepancies', 'detail', id], queryFn: () => discrepancyApi.get(id) });
  const record = detail.data;
  const steps = useSteps({
    steps: STEPS,
    send: (name, note, key) => {
      const { version } = record;
      if (name === 'found') return discrepancyApi.step(id, 'confirm-found', { version, note }, key);
      if (name === 'reverse') return discrepancyApi.step(id, 'reverse', { version, reason: note }, key);
      const decision = name === 'lose' ? 'LOSS_AUTHORIZED' : 'RETURNED_TO_STOCK';
      return discrepancyApi.step(id, 'decide', { version, decision, note }, key);
    },
    queryKey: 'discrepancies',
    listPath: '/transit-discrepancies',
    onSaved: () => queryClient.invalidateQueries({ queryKey: ['materialIssues'] }),
  });
  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const may = (name) => can(user.roles, `inventory.discrepancy.${name}`);
  const { status } = record;
  const button = (name, label, style = secondaryButton) => (
    <button type="button" className={style} disabled={steps.busy} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );
  const undecided = status === 'OPEN' || status === 'FOUND';
  const decided = status === 'LOSS_AUTHORIZED' || status === 'RETURNED_TO_STOCK';
  return (
    <section className={`${card} mb-4`} aria-label={`Missing delivery ${record.number}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex flex-wrap items-center gap-2 font-bold">
          {record.number} <Status status={status} />
        </h2>
        <button type="button" className={secondaryButton} onClick={onClose}>
          Close
        </button>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {[
          ['Material', `${record.missing} ${record.material.unit} of ${record.material.name}`],
          ['Material issue', record.issueNumber],
          ['Site', `${record.site.name}, ${record.site.projectName}`],
          ['Warehouse', record.warehouseName],
          ['Why it is missing', record.note],
          ['Found', record.foundNote ?? '–'],
          ['Decision', record.decision ? record.decision.note : '–'],
          ['Replacement', record.replacement?.number ?? '–'],
          ['Cancelled', record.cancelledReason ?? '–'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="break-words font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {status === 'OPEN' && may('confirmFound') && button('found', 'Confirm found')}
        {undecided && may('decide') && !record.youWorkedOnIt && button('lose', 'Authorize loss', primaryButton)}
        {status === 'FOUND' && may('decide') && !record.youWorkedOnIt && button('takeBack', 'Return to stock')}
        {status === 'LOSS_AUTHORIZED' && may('reverse') && !record.youDecided && button('reverse', 'Reverse loss')}
        {decided && !record.replacement && can(user.roles, 'inventory.issue.prepare') && (
          <Link
            to={`/material-issues/new?request=${record.siteRequestId}&replaces=${record.id}`}
            className={secondaryButton}
          >
            Send a replacement
          </Link>
        )}
      </div>
      <div className="mt-3 space-y-2 empty:hidden">
        {undecided && may('decide') && record.youWorkedOnIt && (
          <Alert tone="warning">You handled these goods, so another finance manager must decide.</Alert>
        )}
        {status === 'LOSS_AUTHORIZED' && may('reverse') && record.youDecided && (
          <Alert tone="warning">You authorized this loss, so another finance manager must reverse it.</Alert>
        )}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && <ErrorState error={steps.error} />}
      </div>
      <HistoryList history={record.history} />
      {steps.dialog}
    </section>
  );
}
