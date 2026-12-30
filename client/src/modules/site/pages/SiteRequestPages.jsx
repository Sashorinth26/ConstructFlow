// Site requests (M3.3; design/06): the list, a new request and one request. Prices and
// the budget are shown only when the server sends them. Site receipts are not built,
// so nothing is delivered yet. Owner: M3.
import { can } from '@constructflow/shared/src/roles.js';
import { REQUEST_PRIORITIES, REQUEST_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { day } from '../../../shared/format/dates.js';
import { rupees } from '../../../shared/format/money.js';
import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { FormField } from '../../../shared/ui/FormField.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { requestApi } from '../api/documentApi.js';
import { RequestStatus } from '../components/badges.jsx';
import { RequestForm } from '../components/DocumentForms.jsx';
import { StockForRequest } from '../components/StockForRequest.jsx';
import { useSteps } from '../../../shared/ui/useSteps.jsx';

const columns = [
  { key: 'number', label: 'Request' },
  { key: 'site', label: 'Site', render: (r) => r.site.name },
  { key: 'requiredDate', label: 'Needed by', render: (r) => day(r.requiredDate) },
  { key: 'priority', label: 'Priority', render: (r) => REQUEST_PRIORITIES[r.priority] },
  { key: 'status', label: 'Status', render: (r) => <RequestStatus status={r.status} /> },
];
const filters = [{ name: 'status', label: 'Status', options: Object.entries(REQUEST_STATUSES) }];
const back = (
  <p className="mb-2">
    <Link to="/site-requests" className="font-semibold text-positive underline">
      Back to site requests
    </Link>
  </p>
);

export function RequestListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  return (
    <RecordListPage
      title="Site requests"
      description="Material that sites ask for from a warehouse."
      noun="request"
      queryKey="site-requests"
      api={requestApi}
      columns={columns}
      filters={filters}
      searchLabel={null}
      canManage={can(user.roles, 'site.request.prepare')}
      newPath="/site-requests/new"
      onOpenRow={(request) => navigate(`/site-requests/${request.id}`)}
    />
  );
}

export function RequestNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { onDirty, dialog } = useUnsavedGuard();
  const save = useMutation({
    mutationFn: requestApi.create,
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['site-requests'] });
      navigate(`/site-requests/${made.id}`);
    },
  });
  return (
    <>
      {back}
      <PageHeader title="New site request" />
      <RequestForm error={save.error} saving={save.isPending} onDirty={onDirty} onSave={(input) => save.mutate(input)} />
      {dialog}
    </>
  );
}

const STEPS = {
  submit: { title: 'Submit this request?', message: 'Its quantities are taken from the plan. A project manager decides.', label: 'Submit', done: 'Submitted.' },
  approve: { title: 'Approve the whole request?', message: 'The budget is checked, the stock there is gets reserved and the rest is saved as short.', label: 'Approve', done: 'Approved.' },
  reject: { title: 'Return this request?', message: 'It goes back to draft, with your reason. The plan gets the quantities back.', label: 'Return', reason: true, done: 'Returned.' },
  cancel: { title: 'Cancel this request?', message: 'It stays visible. The plan gets the quantities back.', label: 'Cancel request', reason: true, done: 'Cancelled.' },
  close: { title: 'Close this request?', message: 'What is not delivered is given up: the reservation is released and the plan gets it back.', label: 'Close request', reason: true, done: 'Closed.' },
  remove: { title: 'Delete this draft?', message: 'It was never submitted, so it is removed.', label: 'Delete', leave: true },
};

export function RequestDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [estimates, setEstimates] = useState({});
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const detail = useQuery({ queryKey: ['site-requests', 'detail', id], queryFn: () => requestApi.get(id) });
  const version = detail.data?.version;
  // Lines with no price yet: the approver types an estimate (D54).
  const unpriced = detail.data?.lines.filter((line) => line.expectedPrice === null) ?? [];
  const send = (name, reason, key) => {
    if (name === 'remove') return requestApi.remove(id, version);
    if (name === 'approve') {
      const typed = unpriced
        .map((line) => ({ lineId: line.id, price: (estimates[line.id] ?? '').trim() }))
        .filter((entry) => entry.price);
      return requestApi.step(id, name, { version, estimates: typed }, key);
    }
    return requestApi.step(id, name, { version, reason }, name === 'close' ? key : undefined);
  };
  const steps = useSteps({
    steps: STEPS,
    send,
    queryKey: 'site-requests',
    listPath: '/site-requests',
    onSaved: () => {
      onDirty(false);
      setParams({});
    },
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const request = detail.data;
  const { status } = request;
  const draft = status === 'DRAFT';
  const waiting = status === 'SUBMITTED';
  const prepare = can(user.roles, 'site.request.prepare');
  const decide = can(user.roles, 'site.request.approve');
  const open = ['APPROVED', 'PARTLY_DELIVERED'].includes(status);
  const close = can(user.roles, 'site.request.close') && open;
  const editing = draft && prepare && params.get('panel') === 'edit';
  const noBudget = request.budget?.approved === false;
  const button = (name, label, style = secondaryButton, disabled = false) => (
    <button type="button" className={style} disabled={steps.busy || disabled} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );
  const amount = (key) => (line) => `${line[key]} ${line.material.unit}`;
  const priced = request.lines.some((line) => 'expectedPrice' in line);

  return (
    <>
      {back}
      <PageHeader title={`Site request ${request.number}`} description={`${request.site.name}, ${request.site.projectName}`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <RequestStatus status={status} />
        {draft && prepare && !editing && (
          <>
            {button('submit', 'Submit', primaryButton)}
            <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
              Edit
            </button>
            {button('cancel', 'Cancel request')}
            {request.submissionCount === 0 && button('remove', 'Delete draft')}
          </>
        )}
        {waiting && prepare && button('cancel', 'Cancel request')}
        {waiting && decide && (
          <>
            {!request.youWorkedOnIt && button('approve', 'Approve', primaryButton, noBudget)}
            {button('reject', 'Return')}
          </>
        )}
        {close && button('close', 'Close request')}
        {open && can(user.roles, 'inventory.issue.prepare') && (
          <Link to={`/material-issues/new?request=${request.id}`} className={secondaryButton}>
            Send goods
          </Link>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {waiting && decide && request.youWorkedOnIt && (
          <Alert tone="warning">You worked on this request, so another project manager must approve it.</Alert>
        )}
        {waiting && noBudget && <Alert tone="warning">This project has no approved budget, so it cannot be approved.</Alert>}
        {request.returned && <Alert tone="warning">Returned: {request.returned.reason}</Alert>}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && !editing && <ErrorState error={steps.error} />}
      </div>
      {editing ? (
        <div className="space-y-3">
          <button type="button" className={secondaryButton} onClick={() => setParams({})}>
            Stop editing
          </button>
          <RequestForm
            key={request.version}
            record={request}
            error={steps.error}
            saving={steps.busy}
            onDirty={onDirty}
            onSave={(input) => steps.run({ run: () => requestApi.update(id, input), done: 'Saved.' })}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Details">
            <dl className="grid gap-3 sm:grid-cols-4">
              {[
                ['Plan', request.planNumber],
                ['From warehouse', request.warehouseName],
                ['Needed by', day(request.requiredDate)],
                ['Priority', REQUEST_PRIORITIES[request.priority]],
                priced && ['Expected value', request.expectedValue ? rupees(request.expectedValue) : 'Not known yet'],
                request.budget?.approved && ['Budget left', rupees(request.budget.available)],
              ]
                .filter(Boolean)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-sm text-muted">{label}</dt>
                    <dd className="break-words font-semibold">{value}</dd>
                  </div>
                ))}
            </dl>
          </section>
          <section className={card} aria-label="Lines">
            <DataTable
              caption="Lines"
              rows={request.lines}
              columns={[
                { key: 'material', label: 'Material', render: (line) => line.material.name },
                { key: 'quantity', label: 'Asked', numeric: true, render: amount('quantity') },
                { key: 'planFree', label: 'Left in plan', numeric: true, render: amount('planFree') },
                { key: 'reserved', label: 'Reserved', numeric: true, render: amount('reserved') },
                { key: 'shortage', label: 'Short', numeric: true, render: amount('shortage') },
                status === 'CLOSED' && { key: 'closed', label: 'Given up', numeric: true, render: amount('closed') },
                priced && {
                  key: 'expectedPrice',
                  label: 'Expected price',
                  numeric: true,
                  render: (line) => (line.expectedPrice ? rupees(line.expectedPrice) : 'None yet'),
                },
              ].filter(Boolean)}
            />
            <p className="mt-3 text-sm text-muted">Receiving at the site is not built yet.</p>
          </section>
          {open && can(user.roles, 'inventory.stock.read') && <StockForRequest requestId={id} roles={user.roles} />}
          {waiting && decide && unpriced.length > 0 && (
            <section className={`${card} max-w-md space-y-3`} aria-label="Estimated prices">
              <p>These materials were never bought. Enter the expected price of one unit before you approve.</p>
              {unpriced.map((line) => (
                <FormField
                  key={line.id}
                  label={`Estimated price of ${line.material.name} (LKR)`}
                  inputMode="decimal"
                  value={estimates[line.id] ?? ''}
                  onChange={(event) => setEstimates({ ...estimates, [line.id]: event.target.value })}
                />
              ))}
            </section>
          )}
          <section className={card}>
            <HistoryList history={request.history} ownCard />
          </section>
        </div>
      )}
      {steps.dialog}
      {unsaved}
    </>
  );
}
