// The purchase order pages (M1.5; design/06): the list, a new one from a selected quotation
// and one order. Prices are shown only when the server sent them. Owner: M1.
import { ORDER_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { dateTime, day } from '../../../shared/format/dates.js';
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
import { latestOrders, orderApi, quotationOf, selectedQuotations } from '../api/orderApi.js';
import { OrderStatus } from '../components/badges.jsx';
import { OrderForm } from '../components/OrderForm.jsx';
import { OrderLines } from '../components/OrderLines.jsx';
import { OrderReceipts } from '../components/OrderReceipts.jsx';

const marked = (order) => (
  <span className="inline-flex flex-wrap items-center gap-1">
    <OrderStatus status={order.status} />
    {order.late && <StatusBadge label="Late" tone="warning" />}
  </span>
);
const back = (
  <p className="mb-2">
    <Link to="/purchase-orders" className="font-semibold text-positive underline">
      Back to purchase orders
    </Link>
  </p>
);
const facts = (list) => (
  <dl className="grid gap-3 sm:grid-cols-4">
    {list.filter(Boolean).map(([label, value]) => (
      <div key={label}>
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="break-words font-semibold">{value}</dd>
      </div>
    ))}
  </dl>
);
const link = (to, text) => (
  <Link key={to} to={to} className="text-positive underline">
    {text}
  </Link>
);

export function OrderListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  // Only hides an empty column: the server decides for every order.
  const prices = can(user.roles, 'procurement.quotation.read') || can(user.roles, 'finance.cost.read');
  const columns = [
    { key: 'number', label: 'Order' },
    { key: 'supplier', label: 'Supplier', render: (o) => o.supplier.name },
    { key: 'project', label: 'Project', render: (o) => o.projectName ?? 'Refill' },
    prices && { key: 'total', label: 'Total (LKR)', numeric: true, render: (o) => o.total ?? '–' },
    { key: 'promisedDate', label: 'Promised', render: (o) => day(o.promisedDate) },
    { key: 'status', label: 'Status', render: marked },
  ].filter(Boolean);
  return (
    <RecordListPage
      title="Purchase orders"
      description="What was ordered from suppliers."
      noun="purchase order"
      queryKey="purchaseOrders"
      api={orderApi}
      columns={columns}
      filters={[{ name: 'status', label: 'Status', options: Object.entries(ORDER_STATUSES) }]}
      searchLabel={null}
      canManage={can(user.roles, 'procurement.order.prepare')}
      newPath="/purchase-orders/new"
      onOpenRow={(made) => navigate(`/purchase-orders/${made.id}`)}
    />
  );
}

export function OrderNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const quotationId = params.get('quotation') ?? '';
  const { onDirty, dialog } = useUnsavedGuard();
  const selected = useQuery({ queryKey: ['quotations', 'selected'], queryFn: selectedQuotations });
  const ordered = useQuery({ queryKey: ['purchaseOrders', 'list', 'latest'], queryFn: latestOrders });
  const chosen = useQuery({
    queryKey: ['quotations', 'detail', quotationId],
    queryFn: () => quotationOf(quotationId),
    enabled: Boolean(quotationId),
  });
  const save = useMutation({
    mutationFn: orderApi.create,
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['purchaseOrders'] });
      navigate(`/purchase-orders/${made.id}`);
    },
  });
  if (selected.isPending || ordered.isPending) return <LoadingState />;
  if (selected.error || ordered.error) return <ErrorState error={selected.error ?? ordered.error} />;

  // The server refuses a second order anyway; this only leaves out what is known to have one.
  const has = new Set(ordered.data.items.filter((o) => o.status !== 'CANCELLED').map((o) => o.quotationId));
  const open = selected.data.items.filter((q) => !q.requisitionCancelled && !q.released && !has.has(q.id));
  const quotation = chosen.data;
  return (
    <>
      {back}
      <PageHeader title="New purchase order" description="From a selected quotation." />
      {open.length === 0 && !quotationId ? (
        <Alert>There is no selected quotation without an order.</Alert>
      ) : (
        <div className="space-y-4">
          <div className="max-w-md">
            <SelectField
              label="Selected quotation"
              value={quotationId}
              options={[['', 'Choose…'], ...open.map((q) => [q.id, `${q.number}, ${q.supplier.name}`])]}
              onChange={(event) => {
                save.reset();
                setParams(event.target.value ? { quotation: event.target.value } : {});
              }}
            />
          </div>
          {chosen.error && <ErrorState error={chosen.error} />}
          {quotation && (
            <>
              {quotation.expired && (
                <Alert tone="warning">
                  This quotation has expired. It can still be ordered; whoever issues the order has to type how the
                  supplier confirmed the price.
                </Alert>
              )}
              <section className={card} aria-label="Fixed lines and prices">
                {facts([
                  ['Supplier', quotation.supplier.name],
                  ['Requisition', quotation.requisitionNumber],
                  ['Valid until', day(quotation.validUntil)],
                  ['Delivery days', quotation.deliveryDays],
                  ['Delivery charge (LKR)', quotation.deliveryCharge],
                  ['Total (LKR)', quotation.total],
                ])}
                <div className="mt-3">
                  <DataTable
                    caption="Lines of the quotation"
                    rows={quotation.lines}
                    columns={[
                      { key: 'material', label: 'Material', render: (line) => line.material.name },
                      { key: 'quantity', label: 'Quantity', numeric: true, render: (line) => `${line.quantity} ${line.material.unit}` },
                      { key: 'netUnitPrice', label: 'Net price (LKR)', numeric: true },
                      { key: 'lineTotal', label: 'Amount (LKR)', numeric: true },
                    ]}
                  />
                </div>
              </section>
              <OrderForm
                error={save.error}
                saving={save.isPending}
                onDirty={onDirty}
                onSave={(input) => save.mutate({ quotationId: quotation.id, ...input })}
              />
            </>
          )}
        </div>
      )}
      {dialog}
    </>
  );
}

const STEPS = {
  submit: { title: 'Submit this order?', message: 'A procurement manager decides.', label: 'Submit', done: 'Submitted.' },
  approve: { title: 'Approve this order?', message: 'It can then be issued. The budget is checked when it is issued.', label: 'Approve', done: 'Approved.' },
  reject: { title: 'Return this order?', message: 'It goes back to draft, with your reason.', label: 'Return', reason: true, done: 'Returned.' },
  issue: { title: 'Issue this order?', message: 'The quantities count as ordered. The system sends no email: give the order to the supplier yourself.', label: 'Issue', done: 'Issued.' },
  issueExpired: {
    title: 'Issue an expired offer?',
    message: 'The quotation has expired. Type how the supplier confirmed the price. It is kept with your name and the time.',
    label: 'Issue',
    reason: true,
    reasonLabel: 'Price confirmation',
    done: 'Issued.',
  },
  cancel: { title: 'Cancel this order?', message: 'It stays visible. The quotation can be ordered again.', label: 'Cancel order', reason: true, done: 'Cancelled.' },
  closeShort: { title: 'Close short?', message: 'What the chosen lines still miss is not expected any more. For an open site request it is short again.', label: 'Close short', reason: true, done: 'Closed short.' },
  remove: { title: 'Delete this draft?', message: 'It was never submitted, so it is removed.', label: 'Delete', leave: true },
};

const BUDGET = {
  WITHIN: ['info', 'Within the budget of the project.'],
  OVER: ['warning', 'Over the budget of the project. It cannot be issued.'],
  NO_BUDGET: ['warning', 'The project has no approved budget. The order cannot be issued.'],
};

export function OrderDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  // The lines a person unticked for closing short.
  const [kept, setKept] = useState(() => new Set());
  const detail = useQuery({ queryKey: ['purchaseOrders', 'detail', id], queryFn: () => orderApi.get(id) });
  const version = detail.data?.version;
  const open = detail.data?.lines.filter((line) => Number(line.outstanding) > 0) ?? [];
  const lineIds = open.filter((line) => !kept.has(line.id)).map((line) => line.id);
  const send = (name, reason, key) => {
    if (name === 'remove') return orderApi.remove(id, version);
    if (name === 'issue') return orderApi.step(id, 'issue', { version }, key);
    if (name === 'issueExpired') return orderApi.step(id, 'issue', { version, priceNote: reason }, key);
    if (name === 'cancel') return orderApi.step(id, 'cancel', { version, reason }, key);
    if (name === 'closeShort') return orderApi.step(id, 'close-short', { version, reason, lineIds }, key);
    return orderApi.step(id, name, { version, reason });
  };
  const steps = useSteps({
    steps: STEPS,
    send,
    queryKey: 'purchaseOrders',
    listPath: '/purchase-orders',
    onSaved: () => {
      onDirty(false);
      setKept(new Set());
      setParams({});
    },
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const order = detail.data;
  const { status } = order;
  const may = (name) => can(user.roles, `procurement.order.${name}`);
  const draft = status === 'DRAFT';
  const receiving = status === 'ISSUED' || status === 'PARTLY_RECEIVED';
  const editing = draft && may('prepare') && params.get('panel') === 'edit';
  const button = (name, label, style = secondaryButton, disabled = false) => (
    <button type="button" className={style} disabled={steps.busy || disabled} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );
  const budget = order.budget && BUDGET[order.budget.state];

  return (
    <>
      {back}
      <PageHeader title={`Purchase order ${order.number}`} description={order.supplier.name} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {marked(order)}
        {draft && may('prepare') && !editing && (
          <>
            {!order.requestClosed && button('submit', 'Submit', primaryButton)}
            <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
              Edit
            </button>
            {order.submissionCount === 0 && button('remove', 'Delete draft')}
          </>
        )}
        {status === 'SUBMITTED' && may('approve') && (
          <>
            {!order.requestClosed && !order.youWorkedOnIt && button('approve', 'Approve', primaryButton)}
            {button('reject', 'Return')}
          </>
        )}
        {status === 'APPROVED' && may('issue') && !order.requestClosed &&
          button(order.quotationExpired ? 'issueExpired' : 'issue', 'Issue', primaryButton)}
        {may('close') && !editing && ['DRAFT', 'APPROVED', 'ISSUED'].includes(status) &&
          // After a line was closed short, the rest is closed short too, never cancelled.
          order.lines.every((line) => Number(line.closed) === 0) &&
          button('cancel', 'Cancel order')}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {order.requestClosed && (
          <Alert tone="warning">
            The site request is closed. An order that is not issued can only be returned or cancelled. Goods of an issued
            order become free stock.
          </Alert>
        )}
        {status === 'SUBMITTED' && may('approve') && order.youWorkedOnIt && (
          <Alert tone="warning">You worked on this order, so another procurement manager must approve it.</Alert>
        )}
        {order.returned && (
          <Alert tone="warning">
            Returned{order.returned.reason ? `: ${order.returned.reason}` : '. A reason was given; you may not see its text.'}
          </Alert>
        )}
        {budget && (
          <Alert tone={budget[0]}>
            {budget[1]}
            {order.budget.shortfall && ` Short by LKR ${order.budget.shortfall}.`}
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
          <OrderForm
            key={order.version}
            record={order}
            error={steps.error}
            saving={steps.busy}
            onDirty={onDirty}
            onSave={(input) => steps.run({ run: () => orderApi.update(id, { version, ...input }), done: 'Saved.' })}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Details">
            {facts([
              ['Project', order.projectName ?? 'Refill'],
              ['Delivery warehouse', order.warehouseName],
              ['Promised', day(order.promisedDate)],
              ['Issued', order.issuedAt ? dateTime(order.issuedAt) : 'Not issued'],
              [
                'Requisition',
                can(user.roles, 'procurement.requisition.read')
                  ? link(`/requisitions/${order.requisitionId}`, order.requisitionNumber)
                  : order.requisitionNumber,
              ],
              [
                'Quotation',
                can(user.roles, 'procurement.quotation.read')
                  ? link(`/quotations/${order.quotationId}`, order.quotationNumber)
                  : order.quotationNumber,
              ],
              order.pricesShown && ['Delivery charge (LKR)', order.deliveryCharge],
              order.pricesShown && ['Total (LKR)', order.total],
            ])}
            {order.priceConfirmed && (
              <p className="mt-3 break-words">
                Price confirmed for an expired quotation on {dateTime(order.priceConfirmed.at)}
                {order.priceConfirmed.note
                  ? `: ${order.priceConfirmed.note}`
                  : '. A note was given; you may not see its text.'}
              </p>
            )}
          </section>
          <section className={card} aria-label="Lines">
            <OrderLines order={order} />
          </section>
          {can(user.roles, 'inventory.receipt.read') && order.issuedAt && (
            <OrderReceipts orderId={id} canReceive={receiving && can(user.roles, 'inventory.receipt.prepare')} />
          )}
          {receiving && may('close') && open.length > 0 && (
            <section className={card} aria-label="Close short">
              <h2 className="mb-1 font-bold">Close short</h2>
              <p className="mb-2 text-sm text-muted">Tick the lines the supplier will not deliver in full.</p>
              <ul className="mb-3 space-y-1">
                {open.map((line) => (
                  <li key={line.id}>
                    <label className="flex min-h-8 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!kept.has(line.id)}
                        onChange={() => {
                          const next = new Set(kept);
                          if (!next.delete(line.id)) next.add(line.id);
                          setKept(next);
                        }}
                      />
                      {line.material.name}: {line.outstanding} {line.material.unit} outstanding
                    </label>
                  </li>
                ))}
              </ul>
              {button('closeShort', 'Close short', secondaryButton, lineIds.length === 0)}
            </section>
          )}
          <section className={card}>
            <HistoryList history={order.history} ownCard />
          </section>
        </div>
      )}
      {steps.dialog}
      {unsaved}
    </>
  );
}
