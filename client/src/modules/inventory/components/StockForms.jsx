// The inputs of an opening stock and of the levels. Owner: M2.
import { levelsSchema, openingStockSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { useQuery } from '@tanstack/react-query';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';
import { useRecordForm } from '../../../shared/ui/useRecordForm.js';
import { materialApi, warehouseApi } from '../api/inventoryApi.js';

// Active warehouses (those this user may see) and active materials, for new work.
function useChoices() {
  const warehouses = useQuery({
    queryKey: ['warehouses', 'active'],
    queryFn: () => warehouseApi.list({ active: 'true', pageSize: 100 }),
  });
  const materials = useQuery({
    queryKey: ['materials', 'active'],
    queryFn: () => materialApi.list({ active: 'true', pageSize: 100 }),
  });
  const options = (data, label) => [['', 'Choose…'], ...(data?.items ?? []).map((r) => [r.id, label(r)])];
  return {
    loading: warehouses.isPending || materials.isPending,
    error: warehouses.error ?? materials.error,
    warehouses: options(warehouses.data, (w) => `${w.name} (${w.code})`),
    materials: options(materials.data, (m) => `${m.name} (${m.unit})`),
  };
}

function PairFields({ choices, form }) {
  const { errors } = form.formState;
  return (
    <>
      <SelectField label="Warehouse" options={choices.warehouses} error={errors.warehouseId?.message} {...form.register('warehouseId')} />
      <SelectField label="Material" options={choices.materials} error={errors.materialId?.message} {...form.register('materialId')} />
    </>
  );
}

export function OpeningForm({ error, saving, onSave, onDirty }) {
  const choices = useChoices();
  const { form, submit, unshown } = useRecordForm({
    schema: openingStockSchema,
    defaults: { warehouseId: '', materialId: '', quantity: '', unitCost: '' },
    record: null,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  if (choices.loading) return <LoadingState />;
  if (choices.error) return <ErrorState error={choices.error} />;
  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      <PairFields choices={choices} form={form} />
      <FormField label="Quantity" inputMode="decimal" error={errors.quantity?.message} {...form.register('quantity')} />
      <FormField
        label="Cost of one unit (LKR)"
        inputMode="decimal"
        hint="Finance keeps the cost. The stock pages never show it again."
        error={errors.unitCost?.message}
        {...form.register('unitCost')}
      />
      <p className="rounded-md bg-info-soft p-3 text-sm text-info">
        Posting cannot be edited. A wrong one is reversed by another warehouse manager.
      </p>
      {unshown && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>
        {saving ? 'Posting…' : 'Post opening stock'}
      </button>
    </form>
  );
}

// balance: the pair whose levels are set, or null to choose warehouse and material.
export function LevelsForm({ balance, error, saving, onSave, onDirty }) {
  const choices = useChoices();
  const { form, submit, unshown } = useRecordForm({
    schema: levelsSchema,
    defaults: {
      warehouseId: balance?.warehouse.warehouseId ?? '',
      materialId: balance?.material.materialId ?? '',
      reorderLevel: balance?.reorderLevel ?? '0',
      targetLevel: balance?.targetLevel ?? '0',
      version: balance?.version ?? 0,
    },
    record: null,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  if (!balance && choices.loading) return <LoadingState />;
  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      {!balance && <PairFields choices={choices} form={form} />}
      <FormField label="Reorder level" inputMode="decimal" error={errors.reorderLevel?.message} {...form.register('reorderLevel')} />
      <FormField
        label="Target level"
        inputMode="decimal"
        hint="0 means no level. The target is never below the reorder level."
        error={errors.targetLevel?.message}
        {...form.register('targetLevel')}
      />
      {unshown && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>
        {saving ? 'Saving…' : 'Save levels'}
      </button>
    </form>
  );
}
