// The material issue pages (M2.4; design/06): the list, a new one for an approved request and
// one issue. A material issue shows no price. Owner: M2.
import { ISSUE_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useSteps } from '../../../shared/ui/useSteps.jsx';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { issueApi, openRequests, receiptsOf, requestOf } from '../api/issueApi.js';
import { IssueForm } from '../components/IssueForm.jsx';

const TONES = { DRAFT: 'muted', DISPATCHED: 'positive', CONFIRMED: 'positive', REVERSED: 'warning' };
const IssueStatus = ({ status }) => <StatusBadge label={ISSUE_STATUSES[status]} tone={TONES[status]} />;
const OPEN = ['APPROVED', 'PARTLY_DELIVERED'];

const back = (
  <p className="mb-2">
    <Link to="/material-issues" className="font-semibold text-positive underline">
      Back to material issues
    </Link>
  </p>
);

export function IssueListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const columns = [
    { key: 'number', label: 'Issue' },
    { key: 'requestNumber', label: 'Site request' },
    { key: 'site', label: 'To site', render: (r) => r.site.name },
    { key: 'warehouseName', label: 'From warehouse' },
    { key: 'vehicleNumber', label: 'Vehicle' },
    { key: 'status', label: 'Status', render: (r) => <IssueStatus status={r.status} /> },
  ];
  return (
    <RecordListPage
      title="Material issues"
      description="What was sent from a warehouse to a site."
      noun="material issue"
      queryKey="materialIssues"
      api={issueApi}
      columns={columns}
      filters={[{ name: 'status', label: 'Status', options: Object.entries(ISSUE_STATUSES) }]}
      searchLabel={null}
      canManage={can(user.roles, 'inventory.issue.prepare')}
      newPath="/material-issues/new"
      onOpenRow={(made) => navigate(`/material-issues/${made.id}`)}
    />
  );
}

export function IssueNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const requestId = params.get('request') ?? '';
  // Set when this is the correct entry for a reversed dispatch.
  const correctsId = params.get('corrects') ?? undefined;
  // Set when this sends again what was lost or brought back (D166).
  const replacesDiscrepancyId = params.get('replaces') ?? undefined;
  const { onDirty, dialog } = useUnsavedGuard();
  const requests = useQuery({ queryKey: ['site-requests', 'open'], queryFn: openRequests });
  const request = useQuery({
    queryKey: ['site-requests', 'detail', requestId],
    queryFn: () => requestOf(requestId),
    enabled: Boolean(requestId),
  });
  const save = useMutation({
    mutationFn: (input) => issueApi.create({ siteRequestId: requestId, correctsId, replacesDiscrepancyId, ...input }),
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['materialIssues'] });
      navigate(`/material-issues/${made.id}`);
    },
  });
  if (requests.isPending) return <LoadingState />;
  if (requests.error) return <ErrorState error={requests.error} />;
  return (
    <>
      {back}
      <PageHeader title="New material issue" description="For an approved site request." />
      {requests.data.length === 0 && !requestId ? (
        <Alert>No approved site request is waiting for goods.</Alert>
      ) : (
        <div className="space-y-4">
          {correctsId && <Alert>This is the correct entry for a reversed dispatch.</Alert>}
          {replacesDiscrepancyId && (
            <Alert>This replaces a missing delivery: one line, at most the missing quantity.</Alert>
          )}
          <div className="max-w-md">
            <SelectField
              label="Site request"
              value={requestId}
              options={[['', 'Choose…'], ...requests.data.map((r) => [r.id, `${r.number}, ${r.site.name}`])]}
              onChange={(event) => {
                save.reset();
                setParams(event.target.value ? { request: event.target.value } : {});
              }}
            />
          </div>
          {request.error && <ErrorState error={request.error} />}
          {request.data && (
            <section className={card} aria-label="What to send">
              <IssueForm
                key={request.data.id}
                requestLines={request.data.lines}
                error={save.error}
                saving={save.isPending}
                onDirty={onDirty}
                onSave={(input) => save.mutate(input)}
              />
            </section>
          )}
        </div>
      )}
      {dialog}
    </>
  );
}

const STEPS = {
  dispatch: {
    title: 'Dispatch these goods?',
    message: 'They leave the warehouse and are on the way to the site. A dispatched issue is never edited.',
    label: 'Dispatch',
    done: 'Dispatched.',
  },
  reverse: {
    title: 'Reverse this dispatch?',
    message: 'The goods return to the warehouse. The issue stays visible.',
    label: 'Reverse',
    reason: true,
    done: 'Reversed.',
  },
  remove: { title: 'Delete this draft?', message: 'It was never dispatched, so it is removed.', label: 'Delete', leave: true },
};

export function IssueDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const detail = useQuery({ queryKey: ['materialIssues', 'detail', id], queryFn: () => issueApi.get(id) });
  const issue = detail.data;
  const editing = issue?.status === 'DRAFT' && can(user.roles, 'inventory.issue.prepare') && params.get('panel') === 'edit';
  const request = useQuery({
    queryKey: ['site-requests', 'detail', issue?.siteRequestId],
    queryFn: () => requestOf(issue.siteRequestId),
    enabled: Boolean(editing),
  });
  const version = issue?.version;
  const steps = useSteps({
    steps: STEPS,
    send: (name, reason, key) => {
      if (name === 'remove') return issueApi.remove(id, version);
      return issueApi.step(id, name, name === 'reverse' ? { version, reason } : { version }, key);
    },
    queryKey: 'materialIssues',
    listPath: '/material-issues',
    onSaved: () => {
      onDirty(false);
      setParams({});
    },
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const { status } = issue;
  const may = (name) => can(user.roles, `inventory.issue.${name}`);
  const button = (name, label, style = secondaryButton) => (
    <button type="button" className={style} disabled={steps.busy} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );
  const waits = (status === 'DRAFT' && may('dispatch')) || (status === 'DISPATCHED' && may('reverse'));
  return (
    <>
      {back}
      <PageHeader title={`Material issue ${issue.number}`} description={`${issue.site.name}, ${issue.site.projectName}`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <IssueStatus status={status} />
        {status === 'DRAFT' && may('prepare') && !editing && (
          <>
            <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
              Edit
            </button>
            {button('remove', 'Delete draft')}
          </>
        )}
        {status === 'DRAFT' && may('dispatch') && !issue.youWorkedOnIt && button('dispatch', 'Dispatch', primaryButton)}
        {status === 'DISPATCHED' && may('reverse') && !issue.youWorkedOnIt && button('reverse', 'Reverse')}
        {status === 'REVERSED' && may('prepare') && OPEN.includes(issue.requestStatus) && (
          <Link
            to={`/material-issues/new?request=${issue.siteRequestId}&corrects=${issue.id}${issue.replaces ? `&replaces=${issue.replaces.id}` : ''}`}
            className={secondaryButton}
          >
            Enter the correct dispatch
          </Link>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {waits && issue.youWorkedOnIt && (
          <Alert tone="warning">
            You worked on this issue, so another warehouse manager must {status === 'DRAFT' ? 'dispatch' : 'reverse'} it.
          </Alert>
        )}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && !editing && <ErrorState error={steps.error} />}
      </div>
      {editing ? (
        <div className="space-y-3">
          <button type="button" className={secondaryButton} onClick={() => setParams({})}>
            Stop editing
          </button>
          {request.isPending && <LoadingState />}
          {request.error && <ErrorState error={request.error} />}
          {request.data && (
            <IssueForm
              key={issue.version}
              record={issue}
              requestLines={request.data.lines}
              error={steps.error}
              saving={steps.busy}
              onDirty={onDirty}
              onSave={(input) => steps.run({ run: () => issueApi.update(id, { version, ...input }), done: 'Saved.' })}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Details">
            <dl className="grid gap-3 sm:grid-cols-4">
              {[
                [
                  'Site request',
                  <Link key="request" to={`/site-requests/${issue.siteRequestId}`} className="text-positive underline">
                    {issue.requestNumber}
                  </Link>,
                ],
                ['From warehouse', issue.warehouseName],
                ['Vehicle', issue.vehicleNumber],
                ['Corrects', issue.correctsId ? 'A reversed dispatch' : '–'],
                [
                  'Replaces',
                  issue.replaces ? (
                    <Link key="replaces" to={`/transit-discrepancies?record=${issue.replaces.id}`} className="text-positive underline">
                      {issue.replaces.number}
                    </Link>
                  ) : (
                    '–'
                  ),
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="break-words font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={card} aria-label="Lines">
            <DataTable
              caption="Lines of the issue"
              rows={issue.lines}
              columns={[
                { key: 'material', label: 'Material', render: (l) => l.material.name },
                { key: 'quantity', label: 'Quantity', numeric: true, render: (l) => `${l.quantity} ${l.material.unit}` },
                ...(status === 'CONFIRMED'
                  ? [
                      { key: 'received', label: 'Received', numeric: true, render: (l) => `${l.received} ${l.material.unit}` },
                      { key: 'missing', label: 'Missing', numeric: true, render: (l) => `${l.missing} ${l.material.unit}` },
                    ]
                  : []),
                { key: 'effect', label: 'Stock effect', render: (l) => effect(status, l) },
              ]}
            />
          </section>
          {status === 'CONFIRMED' && can(user.roles, 'site.receipt.read') && <SiteReceiptLink issueId={issue.id} />}
          <section className={card}>
            <HistoryList history={issue.history} ownCard />
          </section>
        </div>
      )}
      {steps.dialog}
      {unsaved}
    </>
  );
}

function SiteReceiptLink({ issueId }) {
  const found = useQuery({ queryKey: ['siteReceipts', 'of', issueId], queryFn: () => receiptsOf(issueId) });
  const receipt = found.data?.items[0];
  if (found.error) return <ErrorState error={found.error} />;
  if (!receipt) return null;
  return (
    <p>
      Site receipt:{' '}
      <Link to={`/site-receipts/${receipt.id}`} className="font-semibold text-positive underline">
        {receipt.number}
      </Link>
    </p>
  );
}

function effect(status, line) {
  const amount = `${line.quantity} ${line.material.unit}`;
  if (status === 'REVERSED') return 'Back in the warehouse';
  if (status === 'CONFIRMED') return 'Confirmed at the site';
  if (status === 'DRAFT') return `${amount} leave the warehouse when dispatched`;
  return `${amount} on the way to the site`;
}
