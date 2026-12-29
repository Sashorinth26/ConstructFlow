// The quotation pages (M1.4; design/06): the list, a new one and one quotation. The list is
// also how the finance manager, who sees no requests for quotation, reads them. Owner: M1.
import { QUOTATION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { dateTime, day } from '../../../shared/format/dates.js';
import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useSteps } from '../../../shared/ui/useSteps.jsx';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { quotationApi, quotationsOf } from '../api/quotationApi.js';
import { rfqApi } from '../api/rfqApi.js';
import { QuotationMarks, QuotationStatus } from '../components/badges.jsx';
import { Comparison } from '../components/Comparison.jsx';
import { QuotationOrder } from '../components/QuotationOrder.jsx';
import { QuotationForm } from '../components/QuotationForm.jsx';

const marked = (quotation) => (
  <span className="inline-flex flex-wrap items-center gap-1">
    <QuotationStatus status={quotation.status} />
    <QuotationMarks quotation={quotation} />
  </span>
);
const columns = [
  { key: 'number', label: 'Quotation' },
  { key: 'rfqNumber', label: 'RFQ' },
  { key: 'supplier', label: 'Supplier', render: (q) => q.supplier.name },
  { key: 'total', label: 'Total (LKR)', numeric: true },
  { key: 'validUntil', label: 'Valid until', render: (q) => day(q.validUntil) },
  { key: 'status', label: 'Status', render: marked },
];
const filters = [{ name: 'status', label: 'Status', options: Object.entries(QUOTATION_STATUSES) }];
const back = (
  <p className="mb-2">
    <Link to="/quotations" className="font-semibold text-positive underline">
      Back to quotations
    </Link>
  </p>
);

export function QuotationListPage() {
  const navigate = useNavigate();
  return (
    <RecordListPage
      title="Quotations"
      description="The prices suppliers offered. A new one is added on its request for quotation."
      noun="quotation"
      queryKey="quotations"
      api={quotationApi}
      columns={columns}
      filters={filters}
      searchLabel={null}
      canManage={false}
      onOpenRow={(made) => navigate(`/quotations/${made.id}`)}
    />
  );
}

export function QuotationNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const rfqId = params.get('rfq') ?? '';
  const { onDirty, dialog } = useUnsavedGuard();
  const rfq = useQuery({ queryKey: ['rfqs', 'detail', rfqId], queryFn: () => rfqApi.get(rfqId), enabled: Boolean(rfqId) });
  const entered = useQuery({
    queryKey: ['quotations', 'list', rfqId],
    queryFn: () => quotationsOf(rfqId),
    enabled: Boolean(rfqId),
  });
  const save = useMutation({
    mutationFn: quotationApi.create,
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['quotations'] });
      navigate(`/quotations/${made.id}`);
    },
  });
  if (!rfqId) return <Alert>Open a sent request for quotation and add the quotation from there.</Alert>;
  if (rfq.isPending || entered.isPending) return <LoadingState />;
  if (rfq.error || entered.error) return <ErrorState error={rfq.error ?? entered.error} />;

  // A supplier has one quotation; a withdrawn one does not count.
  const has = new Set(entered.data.items.filter((q) => q.status !== 'WITHDRAWN').map((q) => q.supplier.id));
  const suppliers = rfq.data.suppliers.filter((s) => s.active && !has.has(s.id)).map((s) => [s.id, s.name]);
  return (
    <>
      {back}
      <PageHeader title="New quotation" description={`For ${rfq.data.number}`} />
      {rfq.data.status !== 'SENT' ? (
        <Alert tone="warning">Quotations are entered only while the request is sent.</Alert>
      ) : suppliers.length === 0 ? (
        <Alert>Every invited, active supplier already has a quotation.</Alert>
      ) : (
        <QuotationForm
          rfq={rfq.data}
          suppliers={suppliers}
          error={save.error}
          saving={save.isPending}
          onDirty={onDirty}
          onSave={(input) => save.mutate(input)}
        />
      )}
      {dialog}
    </>
  );
}

const STEPS = {
  record: { title: 'Record this quotation?', message: 'It can no longer be edited. The first recorded quotation fixes the scoring weights.', label: 'Record', done: 'Recorded.' },
  withdraw: { title: 'Withdraw this quotation?', message: 'It stays visible. A corrected one can then be entered.', label: 'Withdraw', reason: true, done: 'Withdrawn.' },
  remove: { title: 'Delete this draft?', message: 'It was never recorded, so it is removed.', label: 'Delete', leave: true },
};

export function QuotationDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const detail = useQuery({ queryKey: ['quotations', 'detail', id], queryFn: () => quotationApi.get(id) });
  const quotation = detail.data;
  const record = can(user.roles, 'procurement.quotation.record');
  const readsRfqs = can(user.roles, 'procurement.rfq.read');
  const editing = quotation?.status === 'DRAFT' && record && params.get('panel') === 'edit';
  // The lines of the request, for the form.
  const rfq = useQuery({
    queryKey: ['rfqs', 'detail', quotation?.rfqId],
    queryFn: () => rfqApi.get(quotation.rfqId),
    enabled: Boolean(editing),
  });
  const steps = useSteps({
    steps: STEPS,
    send: (name, reason) =>
      name === 'remove'
        ? quotationApi.remove(id, quotation.version)
        : quotationApi.step(id, name, { version: quotation.version, reason }),
    queryKey: 'quotations',
    listPath: '/quotations',
    onSaved: () => {
      onDirty(false);
      setParams({});
    },
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const { status, selection } = quotation;
  const button = (name, label, style = secondaryButton) => (
    <button type="button" className={style} disabled={steps.busy} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );

  return (
    <>
      {back}
      <PageHeader title={`Quotation ${quotation.number}`} description={quotation.supplier.name} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {marked(quotation)}
        {record && !editing && (
          <>
            {status === 'DRAFT' && quotation.rfqStatus === 'SENT' && button('record', 'Record', primaryButton)}
            {status === 'DRAFT' && quotation.rfqStatus === 'SENT' && (
              <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
                Edit
              </button>
            )}
            {status === 'DRAFT' && button('remove', 'Delete draft')}
            {status === 'RECORDED' && button('withdraw', 'Withdraw')}
          </>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {status === 'SELECTED' && can(user.roles, 'procurement.order.read') && (
          <QuotationOrder quotation={quotation} user={user} />
        )}
        {status === 'SELECTED' && quotation.requisitionCancelled && (
          <Alert tone="warning">The requisition is cancelled, so this quotation can never become an order.</Alert>
        )}
        {status === 'SELECTED' && quotation.released && (
          <Alert tone="warning">A line was released from the requisition, so this quotation cannot be ordered.</Alert>
        )}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && !editing && <ErrorState error={steps.error} />}
      </div>
      {editing ? (
        <div className="space-y-3">
          <button type="button" className={secondaryButton} onClick={() => setParams({})}>
            Stop editing
          </button>
          {rfq.isPending && <LoadingState />}
          {rfq.error && <ErrorState error={rfq.error} />}
          {rfq.data && (
            <QuotationForm
              key={quotation.version}
              rfq={rfq.data}
              suppliers={[]}
              record={quotation}
              error={steps.error}
              saving={steps.busy}
              onDirty={onDirty}
              onSave={(input) => steps.run({ run: () => quotationApi.update(id, input), done: 'Saved.' })}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Details">
            <dl className="grid gap-3 sm:grid-cols-4">
              {[
                [
                  'Request for quotation',
                  readsRfqs ? (
                    <Link key="r" to={`/rfqs/${quotation.rfqId}`} className="text-positive underline">
                      {quotation.rfqNumber}
                    </Link>
                  ) : (
                    quotation.rfqNumber
                  ),
                ],
                ['Requisition', quotation.requisitionNumber],
                ["Supplier's reference", quotation.supplierReference || '—'],
                ['Valid until', day(quotation.validUntil)],
                ['Delivery days', quotation.deliveryDays],
                ['Rating', quotation.rating === null ? 'New, counted as 3.0' : `${quotation.rating} of 5`],
                ['Delivery charge (LKR)', quotation.deliveryCharge],
                ['Total (LKR)', quotation.total],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="break-words font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            {quotation.withdrawal && <p className="mt-3 break-words">Withdrawn: {quotation.withdrawal.reason}</p>}
          </section>
          <section className={card} aria-label="Prices">
            <DataTable
              caption="Prices in LKR"
              rows={quotation.lines}
              columns={[
                { key: 'material', label: 'Material', render: (line) => line.material.name },
                { key: 'quantity', label: 'Quantity', numeric: true, render: (line) => `${line.quantity} ${line.material.unit}` },
                { key: 'unitPrice', label: 'Unit price', numeric: true },
                { key: 'discount', label: 'Discount (%)', numeric: true },
                { key: 'netUnitPrice', label: 'Net price', numeric: true },
                { key: 'lineTotal', label: 'Amount', numeric: true },
              ]}
            />
          </section>
          {selection && (
            <section className={card} aria-label="Selection">
              <h2 className="mb-1 font-bold">Selection</h2>
              <p>
                Score {selection.score.toFixed(1)} ({selection.priceScore.toFixed(1)} price,{' '}
                {selection.deliveryScore.toFixed(1)} delivery, {selection.qualityScore.toFixed(1)} quality), rank{' '}
                {selection.rank} of {selection.compared}, by {selection.by} on {dateTime(selection.at)}.
              </p>
              {selection.reason && <p className="break-words">Reason: {selection.reason}</p>}
            </section>
          )}
          {/* Who cannot open the request compares here. */}
          {!readsRfqs && <Comparison rfqId={quotation.rfqId} user={user} />}
          <section className={card}>
            <HistoryList history={quotation.history} ownCard />
          </section>
        </div>
      )}
      {steps.dialog}
      {unsaved}
    </>
  );
}
