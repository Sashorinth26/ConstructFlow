// Purchase requisitions (M1.2; design/06): the list, a new one and one requisition. No
// price and no budget figure. What is ordered is set by purchase orders. Owner: M1.
import { REQUISITION_SOURCES, REQUISITION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { day } from '../../../shared/format/dates.js';
import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useSteps } from '../../../shared/ui/useSteps.jsx';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { requisitionApi } from '../api/requisitionApi.js';
import { RequisitionStatus } from '../components/badges.jsx';
import { RefillRequisitionForm, SiteRequisitionForm } from '../components/RequisitionForm.jsx';
import { RequisitionOrders } from '../components/RequisitionOrders.jsx';
import { RequisitionRfqs } from '../components/RequisitionRfqs.jsx';

const forWhat = (r) => (r.sourceType === 'REPLENISHMENT' ? 'Refill' : r.projectName);
const columns = [
  { key: 'number', label: 'Requisition' },
  { key: 'source', label: 'Source', render: (r) => REQUISITION_SOURCES[r.sourceType] },
  { key: 'project', label: 'Project', render: forWhat },
  { key: 'warehouseName', label: 'Warehouse' },
  { key: 'requiredDate', label: 'Needed by', render: (r) => day(r.requiredDate) },
  { key: 'status', label: 'Status', render: (r) => <RequisitionStatus status={r.status} /> },
];
const filters = [
  { name: 'status', label: 'Status', options: Object.entries(REQUISITION_STATUSES) },
  { name: 'sourceType', label: 'Source', options: Object.entries(REQUISITION_SOURCES) },
];
const back = (
  <p className="mb-2">
    <Link to="/requisitions" className="font-semibold text-positive underline">
      Back to requisitions
    </Link>
  </p>
);
const FORMS = { SITE_REQUEST: SiteRequisitionForm, REPLENISHMENT: RefillRequisitionForm };

export function RequisitionListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  return (
    <RecordListPage
      title="Requisitions"
      description="What has to be bought: for a site request, or to refill a warehouse."
      noun="requisition"
      queryKey="requisitions"
      api={requisitionApi}
      columns={columns}
      filters={filters}
      searchLabel={null}
      canManage={can(user.roles, 'procurement.requisition.prepare')}
      newPath="/requisitions/new"
      onOpenRow={(made) => navigate(`/requisitions/${made.id}`)}
    />
  );
}

export function RequisitionNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { onDirty, dialog } = useUnsavedGuard();
  const [source, setSource] = useState('SITE_REQUEST');
  const save = useMutation({
    mutationFn: requisitionApi.create,
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['requisitions'] });
      navigate(`/requisitions/${made.id}`);
    },
  });
  const Form = FORMS[source];
  return (
    <>
      {back}
      <PageHeader title="New requisition" />
      <div className="mb-3 max-w-2xl">
        <SelectField
          label="Source"
          options={Object.entries(REQUISITION_SOURCES)}
          value={source}
          onChange={(event) => {
            save.reset();
            onDirty(false);
            setSource(event.target.value);
          }}
        />
      </div>
      <Form key={source} error={save.error} saving={save.isPending} onDirty={onDirty} onSave={(input) => save.mutate(input)} />
      {dialog}
    </>
  );
}

const STEPS = {
  submit: { title: 'Submit this requisition?', message: 'For a site request, its quantities are taken from the shortage. A procurement manager decides.', label: 'Submit', done: 'Submitted.' },
  approve: { title: 'Approve this requisition?', message: 'It can then be bought. The budget is checked later, when an order is issued.', label: 'Approve', done: 'Approved.' },
  reject: { title: 'Return this requisition?', message: 'It goes back to draft, with your reason. The shortage gets the quantities back.', label: 'Return', reason: true, done: 'Returned.' },
  cancel: { title: 'Cancel this requisition?', message: 'It stays visible. What it still holds goes back to the shortage.', label: 'Cancel requisition', reason: true, done: 'Cancelled.' },
  release: {
    title: 'Release these lines?',
    message:
      'They are not bought from this requisition any more. What they hold goes back to the shortage. Lines of one selected quotation are released together. This cannot be undone.',
    label: 'Release lines',
    reason: true,
    done: 'Released.',
  },
  remove: { title: 'Delete this draft?', message: 'It was never submitted, so it is removed.', label: 'Delete', leave: true },
};

export function RequisitionDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const detail = useQuery({ queryKey: ['requisitions', 'detail', id], queryFn: () => requisitionApi.get(id) });
  const version = detail.data?.version;
  // The lines a person ticked for releasing.
  const [ticked, setTicked] = useState(() => new Set());
  const releasable = detail.data?.lines.filter((line) => Number(line.ordered) === 0 && !line.released) ?? [];
  const lineIds = releasable.filter((line) => ticked.has(line.id)).map((line) => line.id);
  const send = (name, reason, key) => {
    if (name === 'remove') return requisitionApi.remove(id, version);
    if (name === 'release') return requisitionApi.step(id, name, { version, reason, lineIds }, key);
    return requisitionApi.step(id, name, { version, reason }, name === 'approve' ? undefined : key);
  };
  const steps = useSteps({
    steps: STEPS,
    send,
    queryKey: 'requisitions',
    listPath: '/requisitions',
    onSaved: () => {
      onDirty(false);
      setTicked(new Set());
      setParams({});
    },
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const made = detail.data;
  const { status } = made;
  const draft = status === 'DRAFT';
  const waiting = status === 'SUBMITTED';
  const open = !made.requestClosed;
  const prepare = can(user.roles, 'procurement.requisition.prepare');
  const decide = can(user.roles, 'procurement.requisition.approve');
  const editing = draft && prepare && open && params.get('panel') === 'edit';
  const button = (name, label, style = secondaryButton, disabled = false) => (
    <button type="button" className={style} disabled={steps.busy || disabled} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );
  const amount = (key) => (line) => (line[key] === null ? '–' : `${line[key]} ${line.material.unit}`);
  const site = made.sourceType === 'SITE_REQUEST';
  const Form = FORMS[made.sourceType];

  return (
    <>
      {back}
      <PageHeader title={`Requisition ${made.number}`} description={site ? made.projectName : 'Refill of a warehouse'} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <RequisitionStatus status={status} />
        {draft && prepare && !editing && (
          <>
            {open && button('submit', 'Submit', primaryButton)}
            {open && (
              <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
                Edit
              </button>
            )}
            {made.submissionCount === 0 && button('remove', 'Delete draft')}
          </>
        )}
        {waiting && decide && (
          <>
            {open && !made.youWorkedOnIt && button('approve', 'Approve', primaryButton)}
            {button('reject', 'Return')}
          </>
        )}
        {decide && !editing && (draft || status === 'APPROVED') && button('cancel', 'Cancel requisition')}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {made.requestClosed && <Alert tone="warning">The site request is closed, so nothing more is bought for it.</Alert>}
        {waiting && decide && made.youWorkedOnIt && (
          <Alert tone="warning">You worked on this requisition, so another procurement manager must approve it.</Alert>
        )}
        {made.returned && <Alert tone="warning">Returned: {made.returned.reason}</Alert>}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && !editing && <ErrorState error={steps.error} />}
      </div>
      {editing ? (
        <div className="space-y-3">
          <button type="button" className={secondaryButton} onClick={() => setParams({})}>
            Stop editing
          </button>
          <Form
            key={made.version}
            record={made}
            error={steps.error}
            saving={steps.busy}
            onDirty={onDirty}
            onSave={(input) => steps.run({ run: () => requisitionApi.update(id, input), done: 'Saved.' })}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Details">
            <dl className="grid gap-3 sm:grid-cols-4">
              {[
                ['Source', REQUISITION_SOURCES[made.sourceType]],
                site && [
                  'Site request',
                  <Link key="r" to={`/site-requests/${made.siteRequestId}`} className="text-positive underline">
                    {made.requestNumber}
                  </Link>,
                ],
                ['Delivery warehouse', made.warehouseName],
                ['Needed by', day(made.requiredDate)],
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
              rows={made.lines}
              columns={[
                { key: 'material', label: 'Material', render: (line) => line.material.name },
                { key: 'quantity', label: 'Requested', numeric: true, render: amount('quantity') },
                { key: 'ordered', label: 'Ordered', numeric: true, render: amount('ordered') },
                made.lines.some((line) => line.released) && {
                  key: 'released',
                  label: 'Released',
                  render: (line) => (line.released ? `${day(line.released.at)}: ${line.released.reason}` : '–'),
                },
                site && { key: 'claimed', label: 'Taken from shortage', numeric: true, render: amount('claimed') },
                site && { key: 'shortage', label: 'Still short', numeric: true, render: amount('shortage') },
                made.lines.some((line) => 'available' in line) && {
                  key: 'available',
                  label: 'Available in warehouse',
                  numeric: true,
                  render: amount('available'),
                },
              ].filter(Boolean)}
            />
          </section>
          {decide && status === 'PARTLY_ORDERED' && releasable.length > 0 && (
            <section className={card} aria-label="Release lines">
              <h2 className="mb-1 font-bold">Release lines</h2>
              <p className="mb-2 text-sm text-muted">Tick the lines that will not be bought from this requisition.</p>
              <ul className="mb-3 space-y-1">
                {releasable.map((line) => (
                  <li key={line.id}>
                    <label className="flex min-h-8 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ticked.has(line.id)}
                        onChange={() => {
                          const next = new Set(ticked);
                          if (!next.delete(line.id)) next.add(line.id);
                          setTicked(next);
                        }}
                      />
                      {line.material.name}: {line.quantity} {line.material.unit}
                    </label>
                  </li>
                ))}
              </ul>
              {button('release', 'Release lines', secondaryButton, lineIds.length === 0)}
            </section>
          )}
          {can(user.roles, 'procurement.order.read') && <RequisitionOrders requisition={made} />}
          {can(user.roles, 'procurement.rfq.read') && <RequisitionRfqs requisition={made} user={user} />}
          <section className={card}>
            <HistoryList history={made.history} ownCard />
          </section>
        </div>
      )}
      {steps.dialog}
      {unsaved}
    </>
  );
}
