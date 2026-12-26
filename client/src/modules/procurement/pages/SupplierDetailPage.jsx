// One supplier (design "new 5"). Performance and evaluations are not built. Owner: M1.
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { ReasonDialog } from '../../../shared/ui/ReasonDialog.jsx';
import { SidePanel } from '../../../shared/ui/SidePanel.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { StatusBadge } from '../../../shared/ui/StatusBadge.jsx';
import { card, secondaryButton } from '../../../shared/ui/styles.js';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { supplierApi } from '../api/supplierApi.js';
import { SupplierForm } from '../components/SupplierForm.jsx';
import { categoryNames, ratingText } from '../components/text.js';

export function SupplierDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { onDirty, dialog } = useUnsavedGuard();
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState(false);
  const detail = useQuery({ queryKey: ['suppliers', 'detail', id], queryFn: () => supplierApi.get(id) });
  const reload = () => queryClient.invalidateQueries({ queryKey: ['suppliers'] });
  const action = useMutation({
    mutationFn: (run) => run(),
    onMutate: () => setSaved(false),
    onSuccess: async () => {
      onDirty(false);
      await reload();
      setSaved(true);
    },
    onError: (error) => {
      if (['OLD_VERSION', 'WRONG_STATUS'].includes(error.code)) {
        onDirty(false);
        reload();
      }
    },
    onSettled: () => setAsking(false),
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const supplier = detail.data;
  const manage = can(user.roles, 'procurement.supplier.manage');
  const activation = can(user.roles, 'procurement.supplier.deactivate');
  const editing = manage && params.get('panel') === 'edit';
  const failed = action.error;
  const facts = [
    ['Status', <StatusBadge key="status" active={supplier.active} />],
    ['Rating', ratingText(supplier.rating)],
    ['Categories', categoryNames(supplier.categories)],
    ['Contact person', supplier.contactName],
    ['Phone', supplier.phone],
    ['Email', supplier.email || 'Not given'],
    ['Address', supplier.address || 'Not given'],
  ];
  const show = (next) => {
    setSaved(false);
    action.reset();
    setParams(next);
  };

  return (
    <>
      <p className="mb-2">
        <Link to="/suppliers" className="font-semibold text-positive underline">
          Back to suppliers
        </Link>
      </p>
      <PageHeader title={supplier.name} description={supplier.code} />
      <div className="mb-4 flex flex-wrap gap-2">
        {manage && (
          <button type="button" className={secondaryButton} onClick={() => show({ panel: 'edit' })}>
            Edit supplier
          </button>
        )}
        {activation && (
          <button
            type="button"
            className={secondaryButton}
            disabled={action.isPending}
            onClick={() => (supplier.active ? setAsking(true) : action.mutate(() => supplierApi.activate(id)))}
          >
            {supplier.active ? 'Deactivate' : 'Activate'}
          </button>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {saved && <Alert tone="positive">Saved.</Alert>}
        {failed && !failed.fieldErrors?.length && <ErrorState error={failed} />}
      </div>
      <div className={`grid gap-4 ${editing ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <div className={`min-w-0 space-y-4 ${editing ? 'max-lg:hidden' : ''}`}>
          <section className={card} aria-label="Supplier details">
            <dl className="grid gap-3 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="break-words">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-muted">
              Delivery performance and evaluations appear here when purchase orders and goods receipts are built.
            </p>
          </section>
          <section className={card}>
            <HistoryList history={supplier.history} ownCard />
          </section>
        </div>
        {editing && (
          <SidePanel title="Edit supplier" onClose={() => show({})}>
            <SupplierForm
              key={supplier.version}
              record={supplier}
              error={failed}
              saving={action.isPending}
              onDirty={onDirty}
              onSave={(input) => action.mutate(() => supplierApi.update(id, input))}
            />
          </SidePanel>
        )}
      </div>
      {asking && (
        <ReasonDialog
          title={`Deactivate ${supplier.name}?`}
          message="No new quotation or order can be made with this supplier. Its history stays."
          confirmLabel="Deactivate"
          busy={action.isPending}
          onCancel={() => setAsking(false)}
          onConfirm={(reason) => action.mutate(() => supplierApi.deactivate(id, reason))}
        />
      )}
      {dialog}
    </>
  );
}
