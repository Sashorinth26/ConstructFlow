// Stock balances, levels and opening stock (rest of M2.2). Owner: M2.
// No cost appears here for anybody (D105); the value is in the finance report.
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { FilterBar } from '../../../shared/ui/FilterBar.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { Pagination } from '../../../shared/ui/Pagination.jsx';
import { ReasonDialog } from '../../../shared/ui/ReasonDialog.jsx';
import { SidePanel } from '../../../shared/ui/SidePanel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { materialApi, warehouseApi } from '../api/inventoryApi.js';
import { stockApi } from '../api/stockApi.js';
import { LevelsForm, OpeningForm } from '../components/StockForms.jsx';

const amount = (field) => (row) => `${row[field]} ${row.material.unit}`;
const columns = [
  { key: 'material', label: 'Material', render: (row) => row.material.name },
  { key: 'warehouse', label: 'Warehouse', render: (row) => row.warehouse.name },
  { key: 'onHand', label: 'On hand', numeric: true, render: amount('onHand') },
  { key: 'reserved', label: 'Reserved', numeric: true, render: amount('reserved') },
  { key: 'available', label: 'Available', numeric: true, render: amount('available') },
  { key: 'reorderLevel', label: 'Reorder', numeric: true, render: amount('reorderLevel') },
  { key: 'targetLevel', label: 'Target', numeric: true, render: amount('targetLevel') },
];
const PAGE_SIZE = 25;

export function StockPage() {
  const user = useOutletContext();
  const configure = can(user.roles, 'inventory.stock.configure');
  const [params, setParams] = useSearchParams();
  const openId = params.get('id');
  const panel = configure ? params.get('panel') : null;
  const [values, setValues] = useState({});
  const [page, setPage] = useState(1);
  const [saved, setSaved] = useState('');
  const [asking, setAsking] = useState(false);
  // One key for each posting a person starts: pressing twice sends the same key.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const queryClient = useQueryClient();
  const { onDirty, dialog } = useUnsavedGuard();

  const list = useQuery({
    queryKey: ['stock', 'list', values, page],
    queryFn: () => stockApi.list({ ...values, page, pageSize: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  });
  const warehouses = useQuery({ queryKey: ['warehouses', 'all'], queryFn: () => warehouseApi.list({ pageSize: 100 }) });
  const materials = useQuery({
    queryKey: ['materials', 'all'],
    queryFn: () => materialApi.list({ pageSize: 100 }),
    enabled: can(user.roles, 'inventory.material.read'),
  });
  const detail = useQuery({
    queryKey: ['stock', 'detail', openId],
    queryFn: () => stockApi.get(openId),
    enabled: Boolean(openId),
  });
  const reload = () => queryClient.invalidateQueries({ queryKey: ['stock'] });
  const show = (next) => {
    setSaved('');
    action.reset();
    setParams(next);
  };
  // Two clicks can both arrive before the button is drawn as blocked: only the first is sent.
  const busy = useRef(false);
  const action = useMutation({
    mutationFn: ({ run }) => run(),
    onMutate: () => setSaved(''),
    onSuccess: async (result, { done }) => {
      onDirty(false);
      setKey(crypto.randomUUID());
      await reload();
      setParams({ id: result.id });
      setSaved(done);
    },
    onError: (error) => {
      if (['OLD_VERSION', 'WRONG_STATUS', 'ALREADY_REVERSED'].includes(error.code)) {
        onDirty(false);
        reload();
      }
    },
    onSettled: () => {
      busy.current = false;
      setAsking(false);
    },
  });
  const send = (request) => {
    if (busy.current) return;
    busy.current = true;
    action.mutate(request);
  };

  const options = (data) => (data?.items ?? []).map((record) => [record.id, record.name]);
  const filters = [
    { name: 'warehouseId', label: 'Warehouse', options: options(warehouses.data) },
    { name: 'materialId', label: 'Material', options: options(materials.data) },
  ];
  const balance = openId ? detail.data : null;
  const failed = action.error;
  const open = panel || openId;

  return (
    <>
      <PageHeader title="Stock" description="How much of each material is in each warehouse." />
      {configure && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" className={primaryButton} onClick={() => show({ panel: 'opening' })}>
            Post opening stock
          </button>
          <button type="button" className={secondaryButton} onClick={() => show({ panel: 'levels' })}>
            Set levels
          </button>
        </div>
      )}
      <div className="mb-4 space-y-2 empty:hidden">
        {saved && <Alert tone="positive">{saved}</Alert>}
        {failed && !failed.fieldErrors?.length && <ErrorState error={failed} />}
      </div>
      <div className={`grid gap-4 ${open ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <section className={`${card} min-w-0 self-start ${open ? 'max-lg:hidden' : ''}`} aria-label="Stock">
          <FilterBar
            filters={filters}
            values={values}
            onChange={(next) => {
              setValues(next);
              setPage(1);
            }}
          />
          {list.isPending && <LoadingState />}
          {list.error && <ErrorState error={list.error} onRetry={list.refetch} />}
          {list.data?.total === 0 && (
            <EmptyState
              message={
                Object.values(values).some(Boolean)
                  ? 'No stock matches. Change the filters.'
                  : 'There is no stock yet.'
              }
            />
          )}
          {list.data?.total > 0 && (
            <>
              <DataTable caption="Stock" columns={columns} rows={list.data.items} selectedId={openId} onOpen={(row) => show({ id: row.id })} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onPage={setPage} />
            </>
          )}
        </section>

        {panel === 'opening' && (
          <SidePanel key="opening" title="Opening stock" onClose={() => show({})}>
            <OpeningForm
              error={failed}
              saving={action.isPending}
              onDirty={onDirty}
              onSave={(input) =>
                send({ run: () => stockApi.postOpening(input, key), done: 'Opening stock posted.' })
              }
            />
          </SidePanel>
        )}
        {panel === 'levels' && (
          <SidePanel key="levels" title="Set levels" onClose={() => show({})}>
            <LevelsForm
              balance={null}
              error={failed}
              saving={action.isPending}
              onDirty={onDirty}
              onSave={(input) => send({ run: () => stockApi.setLevels(input), done: 'Levels saved.' })}
            />
          </SidePanel>
        )}
        {openId && !panel && (
          <SidePanel key={openId} title={balance ? balance.material.name : 'Stock'} onClose={() => show({})}>
            {detail.isPending && <LoadingState />}
            {detail.error && <ErrorState error={detail.error} onRetry={detail.refetch} />}
            {balance && (
              <>
                <dl className="grid grid-cols-3 gap-2">
                  {[
                    ['On hand', 'onHand'],
                    ['Reserved', 'reserved'],
                    ['Available', 'available'],
                  ].map(([label, field]) => (
                    <div key={field}>
                      <dt className="text-sm text-muted">{label}</dt>
                      <dd className="font-semibold">{amount(field)(balance)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-sm text-muted">{balance.warehouse.name}</p>
                {balance.opening && (
                  <div className="mt-4 border-t border-line pt-3">
                    <h3 className="font-bold">Opening stock</h3>
                    <p>
                      {balance.opening.quantity} {balance.material.unit}
                    </p>
                    {configure &&
                      (balance.opening.postedById === user.id ? (
                        <p className="text-sm text-muted">
                          You posted this. Another warehouse manager can reverse it if it is wrong.
                        </p>
                      ) : (
                        <button type="button" className={`${secondaryButton} mt-2`} onClick={() => setAsking(true)}>
                          Reverse opening stock
                        </button>
                      ))}
                  </div>
                )}
                {configure ? (
                  <div className="mt-4 border-t border-line pt-3">
                    <h3 className="mb-2 font-bold">Levels</h3>
                    <LevelsForm
                      key={balance.version}
                      balance={balance}
                      error={failed}
                      saving={action.isPending}
                      onDirty={onDirty}
                      onSave={(input) => send({ run: () => stockApi.setLevels(input), done: 'Levels saved.' })}
                    />
                  </div>
                ) : (
                  <p className="mt-3 text-sm">
                    Reorder at {amount('reorderLevel')(balance)}, up to {amount('targetLevel')(balance)}.
                  </p>
                )}
                <HistoryList history={balance.history} />
              </>
            )}
          </SidePanel>
        )}
      </div>
      {asking && (
        <ReasonDialog
          title="Reverse this opening stock?"
          message="The quantity and its value are taken out again. Both records stay. A new opening stock can then be posted."
          confirmLabel="Reverse"
          busy={action.isPending}
          onCancel={() => setAsking(false)}
          onConfirm={(reason) =>
            send({
              run: () => stockApi.reverseOpening(balance.opening.id, reason, key),
              done: 'Opening stock reversed.',
            })
          }
        />
      )}
      {dialog}
    </>
  );
}
