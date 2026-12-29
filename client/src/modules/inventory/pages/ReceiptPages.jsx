// The goods receipt pages (M2.3; design/06): the list, a new one for an issued order and one
// receipt. A goods receipt shows no price. Owner: M2.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { RECEIPT_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { day } from '../../../shared/format/dates.js';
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
import { openOrders, orderOf, receiptApi } from '../api/receiptApi.js';
import { ReceiptForm } from '../components/ReceiptForm.jsx';

const TONES = { DRAFT: 'muted', POSTED: 'positive', REVERSED: 'warning' };
export const ReceiptStatus = ({ status }) => <StatusBadge label={RECEIPT_STATUSES[status]} tone={TONES[status]} />;

const back = (
  <p className="mb-2">
    <Link to="/goods-receipts" className="font-semibold text-positive underline">
      Back to goods receipts
    </Link>
  </p>
);

export function ReceiptListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const columns = [
    { key: 'number', label: 'Receipt' },
    { key: 'orderNumber', label: 'Order' },
    { key: 'supplier', label: 'Supplier', render: (r) => r.supplier.name },
    { key: 'deliveryNoteNumber', label: 'Delivery note' },
    { key: 'receivedDate', label: 'Received', render: (r) => day(r.receivedDate) },
    { key: 'status', label: 'Status', render: (r) => <ReceiptStatus status={r.status} /> },
  ];
  return (
    <RecordListPage
      title="Goods receipts"
      description="What arrived from suppliers."
      noun="goods receipt"
      queryKey="goodsReceipts"
      api={receiptApi}
      columns={columns}
      filters={[{ name: 'status', label: 'Status', options: Object.entries(RECEIPT_STATUSES) }]}
      searchLabel={null}
      canManage={can(user.roles, 'inventory.receipt.prepare')}
      newPath="/goods-receipts/new"
      onOpenRow={(made) => navigate(`/goods-receipts/${made.id}`)}
    />
  );
}

export function ReceiptNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const orderId = params.get('order') ?? '';
  const { onDirty, dialog } = useUnsavedGuard();
  const orders = useQuery({ queryKey: ['purchaseOrders', 'open'], queryFn: openOrders });
  const order = useQuery({
    queryKey: ['purchaseOrders', 'detail', orderId],
    queryFn: () => orderOf(orderId),
    enabled: Boolean(orderId),
  });
  const save = useMutation({
    mutationFn: (input) => receiptApi.create({ purchaseOrderId: orderId, ...input }),
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['goodsReceipts'] });
      navigate(`/goods-receipts/${made.id}`);
    },
  });
  if (orders.isPending) return <LoadingState />;
  if (orders.error) return <ErrorState error={orders.error} />;
  return (
    <>
      {back}
      <PageHeader title="New goods receipt" description="For an issued purchase order." />
      {orders.data.length === 0 && !orderId ? (
        <Alert>No issued order is waiting for goods.</Alert>
      ) : (
        <div className="space-y-4">
          <div className="max-w-md">
            <SelectField
              label="Purchase order"
              value={orderId}
              options={[['', 'Choose…'], ...orders.data.map((o) => [o.id, `${o.number}, ${o.supplier.name}`])]}
              onChange={(event) => {
                save.reset();
                setParams(event.target.value ? { order: event.target.value } : {});
              }}
            />
          </div>
          {order.error && <ErrorState error={order.error} />}
          {order.data && (
            <section className={card} aria-label="What arrived">
              <ReceiptForm
                key={order.data.id}
                orderLines={order.data.lines}
                today={businessDay()}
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
  post: {
    title: 'Post this receipt?',
    message: 'The accepted quantities go into stock. A posted receipt is never edited.',
    label: 'Post',
    done: 'Posted.',
  },
  reverse: {
    title: 'Reverse this receipt?',
    message: 'What it added is taken out again. The receipt stays visible.',
    label: 'Reverse',
    reason: true,
    done: 'Reversed.',
  },
  remove: { title: 'Delete this draft?', message: 'It was never posted, so it is removed.', label: 'Delete', leave: true },
};

export function ReceiptDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const detail = useQuery({ queryKey: ['goodsReceipts', 'detail', id], queryFn: () => receiptApi.get(id) });
  const receipt = detail.data;
  const editing = receipt?.status === 'DRAFT' && can(user.roles, 'inventory.receipt.prepare') && params.get('panel') === 'edit';
  const order = useQuery({
    queryKey: ['purchaseOrders', 'detail', receipt?.purchaseOrderId],
    queryFn: () => orderOf(receipt.purchaseOrderId),
    enabled: Boolean(editing),
  });
  const version = receipt?.version;
  const steps = useSteps({
    steps: STEPS,
    send: (name, reason, key) => {
      if (name === 'remove') return receiptApi.remove(id, version);
      return receiptApi.step(id, name, name === 'reverse' ? { version, reason } : { version }, key);
    },
    queryKey: 'goodsReceipts',
    listPath: '/goods-receipts',
    onSaved: () => {
      onDirty(false);
      setParams({});
    },
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const { status } = receipt;
  const may = (name) => can(user.roles, `inventory.receipt.${name}`);
  const button = (name, label, style = secondaryButton) => (
    <button type="button" className={style} disabled={steps.busy} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );
  const waits = (status === 'DRAFT' && may('post')) || (status === 'POSTED' && may('reverse'));
  return (
    <>
      {back}
      <PageHeader title={`Goods receipt ${receipt.number}`} description={receipt.supplier.name} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ReceiptStatus status={status} />
        {status === 'DRAFT' && may('prepare') && !editing && (
          <>
            <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
              Edit
            </button>
            {button('remove', 'Delete draft')}
          </>
        )}
        {status === 'DRAFT' && may('post') && !receipt.youWorkedOnIt && button('post', 'Post', primaryButton)}
        {status === 'POSTED' && may('reverse') && !receipt.youWorkedOnIt && button('reverse', 'Reverse')}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {waits && receipt.youWorkedOnIt && (
          <Alert tone="warning">
            You worked on this receipt, so another warehouse manager must {status === 'DRAFT' ? 'post' : 'reverse'} it.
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
          {order.isPending && <LoadingState />}
          {order.error && <ErrorState error={order.error} />}
          {order.data && (
            <ReceiptForm
              key={receipt.version}
              record={receipt}
              orderLines={order.data.lines}
              today={businessDay()}
              error={steps.error}
              saving={steps.busy}
              onDirty={onDirty}
              onSave={(input) => steps.run({ run: () => receiptApi.update(id, { version, ...input }), done: 'Saved.' })}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Details">
            <dl className="grid gap-3 sm:grid-cols-4">
              {[
                [
                  'Purchase order',
                  can(user.roles, 'procurement.order.read') ? (
                    <Link to={`/purchase-orders/${receipt.purchaseOrderId}`} className="text-positive underline">
                      {receipt.orderNumber}
                    </Link>
                  ) : (
                    receipt.orderNumber
                  ),
                ],
                ['Warehouse', receipt.warehouseName],
                ['Delivery note', receipt.deliveryNoteNumber],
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
              caption="Lines of the receipt"
              rows={receipt.lines}
              columns={[
                { key: 'material', label: 'Material', render: (l) => l.material.name },
                { key: 'delivered', label: 'Delivered', numeric: true, render: (l) => `${l.delivered} ${l.material.unit}` },
                { key: 'accepted', label: 'Accepted', numeric: true, render: (l) => `${l.accepted} ${l.material.unit}` },
                { key: 'rejected', label: 'Rejected', numeric: true, render: (l) => `${l.rejected} ${l.material.unit}` },
                { key: 'reason', label: 'Why rejected', render: (l) => l.reason ?? '–' },
                { key: 'effect', label: 'Stock effect', render: (l) => effect(status, l) },
              ]}
            />
          </section>
          <section className={card}>
            <HistoryList history={receipt.history} ownCard />
          </section>
        </div>
      )}
      {steps.dialog}
      {unsaved}
    </>
  );
}

function effect(status, line) {
  if (Number(line.accepted) === 0) return 'Nothing';
  const { unit } = line.material;
  if (status === 'REVERSED') return 'Taken out again';
  if (status === 'DRAFT') return `+${line.accepted} ${unit} when posted`;
  if (!line.forSiteRequest) return `+${line.accepted} ${unit} free stock`;
  return `+${line.accepted} ${unit}, ${line.reserved} ${unit} reserved for the site request`;
}
