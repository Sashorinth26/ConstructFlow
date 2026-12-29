// Requests for quotation (M1.3; design/06): the list, a new one and one request. Sending
// only records it. A sent request takes quotations, compared below it. Owner: M1.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { BUYABLE_REQUISITION_STATUSES, RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { day } from '../../../shared/format/dates.js';
import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useSteps } from '../../../shared/ui/useSteps.jsx';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { rfqApi } from '../api/rfqApi.js';
import { RfqStatus } from '../components/badges.jsx';
import { Comparison } from '../components/Comparison.jsx';
import { ONE_SUPPLIER, RfqForm } from '../components/RfqForm.jsx';
import { WeightsCard } from '../components/WeightsCard.jsx';

const names = (rfq) => rfq.suppliers.map((supplier) => supplier.name).join(', ');
const columns = [
  { key: 'number', label: 'RFQ' },
  { key: 'requisitionNumber', label: 'Requisition' },
  { key: 'suppliers', label: 'Suppliers', render: names },
  { key: 'dueDate', label: 'Answer by', render: (r) => day(r.dueDate) },
  { key: 'quotationsReceived', label: 'Quotations', numeric: true },
  { key: 'status', label: 'Status', render: (r) => <RfqStatus status={r.status} /> },
];
const filters = [{ name: 'status', label: 'Status', options: Object.entries(RFQ_STATUSES) }];
const back = (
  <p className="mb-2">
    <Link to="/rfqs" className="font-semibold text-positive underline">
      Back to requests for quotation
    </Link>
  </p>
);

export function RfqListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  return (
    <RecordListPage
      title="Requests for quotation"
      description="Suppliers asked for their prices for an approved requisition."
      noun="request for quotation"
      queryKey="rfqs"
      api={rfqApi}
      columns={columns}
      filters={filters}
      searchLabel={null}
      canManage={can(user.roles, 'procurement.rfq.manage')}
      newPath="/rfqs/new"
      onOpenRow={(made) => navigate(`/rfqs/${made.id}`)}
    />
  );
}

export function RfqNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const { onDirty, dialog } = useUnsavedGuard();
  const save = useMutation({
    mutationFn: rfqApi.create,
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['rfqs'] });
      navigate(`/rfqs/${made.id}`);
    },
  });
  return (
    <>
      {back}
      <PageHeader title="New request for quotation" />
      <RfqForm
        chosen={params.get('requisition') ?? ''}
        error={save.error}
        saving={save.isPending}
        onDirty={onDirty}
        onSave={(input) => save.mutate(input)}
      />
      {dialog}
    </>
  );
}

const STEPS = {
  send: { title: 'Mark this request as sent?', message: 'This only records it. The system sends no email: contact the suppliers yourself. It can no longer be edited.', label: 'Mark as sent', done: 'Recorded as sent.' },
  close: { title: 'Close this request?', message: 'No more quotations can be entered. Its lines can then be asked for again.', label: 'Close', reason: true, done: 'Closed.' },
  cancel: { title: 'Cancel this request?', message: 'It stays visible. Its lines can then be asked for again.', label: 'Cancel request', reason: true, done: 'Cancelled.' },
  remove: { title: 'Delete this draft?', message: 'It was never sent, so it is removed.', label: 'Delete', leave: true },
};

export function RfqDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const detail = useQuery({ queryKey: ['rfqs', 'detail', id], queryFn: () => rfqApi.get(id) });
  const version = detail.data?.version;
  const steps = useSteps({
    steps: STEPS,
    send: (name, reason) =>
      name === 'remove' ? rfqApi.remove(id, version) : rfqApi.step(id, name, { version, reason }),
    queryKey: 'rfqs',
    listPath: '/rfqs',
    onSaved: () => {
      onDirty(false);
      setParams({});
    },
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const made = detail.data;
  const { status } = made;
  const draft = status === 'DRAFT';
  const manage = can(user.roles, 'procurement.rfq.manage');
  const weigh = can(user.roles, 'procurement.rfq.setWeights');
  const sendable = BUYABLE_REQUISITION_STATUSES.includes(made.requisitionStatus) && !made.requestClosed;
  const editing = draft && manage && params.get('panel') === 'edit';
  const button = (name, label, style = secondaryButton) => (
    <button type="button" className={style} disabled={steps.busy} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );

  return (
    <>
      {back}
      <PageHeader title={`Request for quotation ${made.number}`} description={made.projectName ?? 'Refill of a warehouse'} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <RfqStatus status={status} />
        {manage && !editing && (
          <>
            {draft && sendable && button('send', 'Mark as sent', primaryButton)}
            {draft && (
              <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
                Edit
              </button>
            )}
            {draft && button('remove', 'Delete draft')}
            {status === 'SENT' && button('close', 'Close', primaryButton)}
            {(draft || status === 'SENT') && button('cancel', 'Cancel request')}
          </>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {made.requestClosed && draft && <Alert tone="warning">The site request is closed, so this cannot be sent.</Alert>}
        {draft && made.suppliers.length === 1 && <Alert>{ONE_SUPPLIER}</Alert>}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && !editing && <ErrorState error={steps.error} />}
      </div>
      {editing ? (
        <div className="space-y-3">
          <button type="button" className={secondaryButton} onClick={() => setParams({})}>
            Stop editing
          </button>
          <RfqForm
            key={made.version}
            record={made}
            error={steps.error}
            saving={steps.busy}
            onDirty={onDirty}
            onSave={(input) => steps.run({ run: () => rfqApi.update(id, input), done: 'Saved.' })}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Details">
            <dl className="grid gap-3 sm:grid-cols-4">
              {[
                [
                  'Requisition',
                  <Link key="r" to={`/requisitions/${made.requisitionId}`} className="text-positive underline">
                    {made.requisitionNumber}
                  </Link>,
                ],
                ['Delivery warehouse', made.warehouseName],
                ['Needed by', day(made.requiredDate)],
                ['Answer by', day(made.dueDate)],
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
              caption="Lines"
              rows={made.lines}
              columns={[
                { key: 'material', label: 'Material', render: (line) => line.material.name },
                { key: 'quantity', label: 'Quantity', numeric: true, render: (line) => `${line.quantity} ${line.material.unit}` },
              ]}
            />
          </section>
          <section className={card} aria-label="Invited suppliers">
            <DataTable
              caption="Invited suppliers"
              rows={made.suppliers}
              columns={[
                { key: 'name', label: 'Supplier' },
                { key: 'categories', label: 'Categories', render: (s) => s.categories.map((key) => MATERIAL_CATEGORIES[key]).join(', ') },
                { key: 'active', label: 'State', render: (s) => (s.active ? 'Active' : 'Inactive') },
              ]}
            />
            {status === 'SENT' && can(user.roles, 'procurement.quotation.record') && (
              <p className="mt-3">
                <Link to={`/quotations/new?rfq=${made.id}`} className={`${secondaryButton} inline-flex items-center`}>
                  Add quotation
                </Link>
              </p>
            )}
          </section>
          {!draft && can(user.roles, 'procurement.quotation.read') && <Comparison rfqId={made.id} user={user} />}
          <WeightsCard
            key={made.version}
            record={made}
            busy={steps.busy}
            onSave={
              weigh && status !== 'CANCELLED' && !made.weightsLocked
                ? (input) => steps.run({ run: () => rfqApi.setWeights(id, input), done: 'Weights saved.' })
                : null
            }
          />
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
