// The site receipt pages (M3.4; design/06): deliveries waiting and confirmed ones,
// confirming one, its details, and the stock at the sites. None shows a price. Owner: M3.
import { ISSUE_STATUSES, DISCREPANCY_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { businessDay } from '@constructflow/shared/src/dates.js';
import { can } from '@constructflow/shared/src/roles.js';
import { SITE_RECEIPT_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { FormField } from '../../../shared/ui/FormField.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { Pagination } from '../../../shared/ui/Pagination.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useSteps } from '../../../shared/ui/useSteps.jsx';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { issueOf, siteReceiptApi, waitingDeliveries } from '../api/siteReceiptApi.js';

const ReceiptStatus = ({ status }) => (
  <StatusBadge label={SITE_RECEIPT_STATUSES[status]} tone={status === 'POSTED' ? 'positive' : 'warning'} />
);
const day = (value) => value.slice(0, 10);

const back = (
  <p className="mb-2">
    <Link to="/site-receipts" className="font-semibold text-positive underline">
      Back to site receipts
    </Link>
  </p>
);

function Waiting({ mayConfirm }) {
  const waiting = useQuery({ queryKey: ['materialIssues', 'waiting'], queryFn: waitingDeliveries });
  const navigate = useNavigate();
  return (
    <section className={`${card} mb-4`} aria-label="Waiting for confirmation">
      <h2 className="mb-2 font-bold">Waiting for confirmation</h2>
      {waiting.isPending && <LoadingState />}
      {waiting.error && <ErrorState error={waiting.error} onRetry={waiting.refetch} />}
      {waiting.data?.items.length === 0 && <EmptyState message="No delivery is on the way." />}
      {waiting.data?.items.length > 0 && (
        <DataTable
          caption="Deliveries waiting for confirmation"
          rows={waiting.data.items}
          onOpen={mayConfirm ? (issue) => navigate(`/site-receipts/new?issue=${issue.id}`) : undefined}
          columns={[
            { key: 'number', label: 'Issue' },
            { key: 'site', label: 'To site', render: (r) => r.site.name },
            { key: 'warehouseName', label: 'From warehouse' },
            { key: 'vehicleNumber', label: 'Vehicle' },
            { key: 'status', label: 'Status', render: (r) => ISSUE_STATUSES[r.status] },
          ]}
        />
      )}
    </section>
  );
}

export function SiteReceiptListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  return (
    <RecordListPage
      title="Site receipts"
      description="What arrived at the sites."
      noun="site receipt"
      queryKey="siteReceipts"
      api={siteReceiptApi}
      above={<Waiting mayConfirm={can(user.roles, 'site.receipt.confirm')} />}
      columns={[
        { key: 'number', label: 'Receipt' },
        { key: 'issueNumber', label: 'Issue' },
        { key: 'site', label: 'Site', render: (r) => r.site.name },
        { key: 'receivedDate', label: 'Received', render: (r) => day(r.receivedDate) },
        { key: 'status', label: 'Status', render: (r) => <ReceiptStatus status={r.status} /> },
      ]}
      filters={[{ name: 'status', label: 'Status', options: Object.entries(SITE_RECEIPT_STATUSES) }]}
      searchLabel={null}
      onOpenRow={(made) => navigate(`/site-receipts/${made.id}`)}
    />
  );
}

export function SiteReceiptNewPage() {
  const [params] = useSearchParams();
  const issueId = params.get('issue') ?? '';
  const issue = useQuery({
    queryKey: ['materialIssues', 'detail', issueId],
    queryFn: () => issueOf(issueId),
    enabled: Boolean(issueId),
  });
  return (
    <>
      {back}
      <PageHeader title="Confirm delivery" description="Say what arrived, for every line of the dispatch." />
      {!issueId && <Alert>Choose a waiting delivery on the site receipts page.</Alert>}
      {issueId && issue.isPending && <LoadingState />}
      {issue.error && <ErrorState error={issue.error} onRetry={issue.refetch} />}
      {issue.data && issue.data.status !== 'DISPATCHED' && <Alert>This delivery is not waiting for confirmation.</Alert>}
      {issue.data?.status === 'DISPATCHED' && <ConfirmForm key={issue.data.id} issue={issue.data} />}
    </>
  );
}

function ConfirmForm({ issue }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const [date, setDate] = useState(() => businessDay());
  const [values, setValues] = useState({});
  const [asking, setAsking] = useState(false);
  // One key for what is on the page: pressing twice sends the same key.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const change = (lineId, name, value) => {
    setValues({ ...values, [lineId]: { ...values[lineId], [name]: value } });
    setKey(crypto.randomUUID());
    onDirty(true);
  };
  const save = useMutation({
    mutationFn: () =>
      siteReceiptApi.confirm(
        {
          materialIssueId: issue.id,
          receivedDate: date,
          lines: issue.lines.map((line) => ({
            issueLineId: line.id,
            accepted: values[line.id]?.accepted?.trim() ?? '',
            missing: values[line.id]?.missing?.trim() || '0',
            reason: values[line.id]?.reason?.trim() || undefined,
          })),
        },
        key,
      ),
    onSuccess: async (made) => {
      onDirty(false);
      await Promise.all(
        ['siteReceipts', 'materialIssues', 'siteStock', 'discrepancies'].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      navigate(`/site-receipts/${made.id}`);
    },
    onSettled: () => setAsking(false),
  });
  const wrong = new Map((save.error?.fieldErrors ?? []).map((entry) => [entry.field, entry.message]));
  const field = (index, name) => wrong.get(`lines.${index}.${name}`);
  return (
    <form
      noValidate
      className={`${card} space-y-4`}
      onSubmit={(event) => {
        event.preventDefault();
        setAsking(true);
      }}
    >
      {save.error && wrong.size === 0 && <ErrorState error={save.error} />}
      <p className="font-semibold">
        {issue.number}, {issue.site.name}, vehicle {issue.vehicleNumber}
      </p>
      <div className="max-w-xs">
        <FormField
          label="Received date"
          type="date"
          value={date}
          min={businessDay(new Date(issue.dispatchedAt))}
          max={businessDay()}
          error={wrong.get('receivedDate')}
          onChange={(event) => {
            setDate(event.target.value);
            setKey(crypto.randomUUID());
            onDirty(true);
          }}
        />
      </div>
      <p className="text-sm text-muted">
        Accepted plus missing is what was sent. Goods damaged on the way count as missing.
      </p>
      {issue.lines.map((line, index) => (
        <fieldset key={line.id} className="border-t border-line pt-3">
          <legend className="font-semibold">
            {line.material.name}: {line.quantity} {line.material.unit} sent
          </legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField
              label={`Accepted (${line.material.name})`}
              inputMode="decimal"
              value={values[line.id]?.accepted ?? ''}
              error={field(index, 'accepted')}
              onChange={(event) => change(line.id, 'accepted', event.target.value)}
            />
            <FormField
              label={`Missing (${line.material.name})`}
              hint="Leave empty for none"
              inputMode="decimal"
              value={values[line.id]?.missing ?? ''}
              error={field(index, 'missing')}
              onChange={(event) => change(line.id, 'missing', event.target.value)}
            />
            <FormField
              label={`Reason (${line.material.name})`}
              hint="Needed when something is missing"
              maxLength={500}
              value={values[line.id]?.reason ?? ''}
              error={field(index, 'reason')}
              onChange={(event) => change(line.id, 'reason', event.target.value)}
            />
          </div>
        </fieldset>
      ))}
      <button type="submit" className={primaryButton} disabled={save.isPending}>
        Confirm delivery
      </button>
      {asking && (
        <ConfirmDialog
          title="Confirm this delivery?"
          message="It is posted at once. Only the project manager can reverse it."
          confirmLabel="Confirm"
          busy={save.isPending}
          onCancel={() => setAsking(false)}
          onConfirm={() => save.mutate()}
        />
      )}
      {unsaved}
    </form>
  );
}

const STEPS = {
  reverse: {
    title: 'Reverse this site receipt?',
    message: 'The goods are on the way again. The receipt stays visible.',
    label: 'Reverse',
    reason: true,
    done: 'Reversed.',
  },
};

export function SiteReceiptDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const detail = useQuery({ queryKey: ['siteReceipts', 'detail', id], queryFn: () => siteReceiptApi.get(id) });
  const receipt = detail.data;
  const steps = useSteps({
    steps: STEPS,
    send: (_name, reason, key) => siteReceiptApi.reverse(id, { version: receipt.version, reason }, key),
    queryKey: 'siteReceipts',
    listPath: '/site-receipts',
  });
  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const waits = receipt.status === 'POSTED' && can(user.roles, 'site.receipt.reverse');
  return (
    <>
      {back}
      <PageHeader title={`Site receipt ${receipt.number}`} description={`${receipt.site.name}, ${receipt.site.projectName}`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ReceiptStatus status={receipt.status} />
        {waits && !receipt.youWorkedOnIt && (
          <button type="button" className={secondaryButton} disabled={steps.busy} onClick={() => steps.ask('reverse')}>
            Reverse
          </button>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {waits && receipt.youWorkedOnIt && (
          <Alert tone="warning">You confirmed this delivery, so another project manager must reverse it.</Alert>
        )}
        {receipt.reverseReason && <Alert tone="warning">Reversed: {receipt.reverseReason}</Alert>}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && <ErrorState error={steps.error} />}
      </div>
      <div className="space-y-4">
        <section className={card} aria-label="Details">
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              ['Material issue', receipt.issueNumber],
              ['From warehouse', receipt.warehouseName],
              ['Received', day(receipt.receivedDate)],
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
            caption="Lines of the site receipt"
            rows={receipt.lines}
            columns={[
              { key: 'material', label: 'Material', render: (l) => l.material.name },
              { key: 'sent', label: 'Sent', numeric: true, render: (l) => `${l.sent} ${l.material.unit}` },
              { key: 'accepted', label: 'Accepted', numeric: true, render: (l) => `${l.accepted} ${l.material.unit}` },
              { key: 'missing', label: 'Missing', numeric: true, render: (l) => `${l.missing} ${l.material.unit}` },
              { key: 'missingReason', label: 'Reason', render: (l) => l.missingReason ?? '–' },
            ]}
          />
        </section>
        {receipt.discrepancies.length > 0 && (
          <section className={card} aria-label="Missing deliveries">
            <h2 className="mb-2 font-bold">Missing deliveries</h2>
            <ul className="space-y-1">
              {receipt.discrepancies.map((found) => (
                <li key={found.id}>
                  <Link to={`/transit-discrepancies?record=${found.id}`} className="font-semibold text-positive underline">
                    {found.number}
                  </Link>
                  : {DISCREPANCY_STATUSES[found.status]}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className={card}>
          <HistoryList history={receipt.history} ownCard />
        </section>
      </div>
      {steps.dialog}
    </>
  );
}

// What each site holds. Used, wasted and returned come with those features.
export function SiteStockPage() {
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ['siteStock', page],
    queryFn: () => siteReceiptApi.balances({ page, pageSize: 25 }),
  });
  return (
    <>
      <PageHeader title="Site stock" description="What each site holds now." />
      <section className={card} aria-label="Site stock">
        {list.isPending && <LoadingState />}
        {list.error && <ErrorState error={list.error} onRetry={list.refetch} />}
        {list.data?.total === 0 && <EmptyState message="No site holds any material yet." />}
        {list.data?.total > 0 && (
          <>
            <DataTable
              caption="Site stock"
              rows={list.data.items}
              columns={[
                { key: 'site', label: 'Site', render: (r) => `${r.site.name}, ${r.site.projectName}` },
                { key: 'material', label: 'Material', render: (r) => r.material.name },
                { key: 'onSite', label: 'On site', numeric: true, render: (r) => `${r.onSite} ${r.material.unit}` },
              ]}
            />
            <Pagination page={page} pageSize={25} total={list.data.total} onPage={setPage} />
          </>
        )}
      </section>
    </>
  );
}
