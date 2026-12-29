// The form of a request for quotation (design/06): an approved requisition, its lines with
// their full quantity, the invited suppliers and the day to answer by. The server checks
// everything again. Owner: M1.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { rfqSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { OPEN_RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { CheckboxGroup } from '../../../shared/ui/CheckboxGroup.jsx';
import { FormField } from '../../../shared/ui/FormField.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton } from '../../../shared/ui/styles.js';
import { approvedRequisitions, materialOf, requisitionOf, rfqsOf, supplierChoices } from '../api/rfqApi.js';

export const ONE_SUPPLIER = 'Only one supplier is invited. With 2 or more you can compare their prices.';

const categoryNames = (list) => list.map((key) => MATERIAL_CATEGORIES[key]).join(', ');

// record: the draft being edited, or nothing for a new one. chosen: a requisition to start with.
export function RfqForm({ record, chosen = '', error, saving, onSave, onDirty }) {
  const form = useForm({
    resolver: zodResolver(rfqSchema),
    defaultValues: {
      requisitionId: record?.requisitionId ?? chosen,
      supplierIds: record?.suppliers.map((supplier) => supplier.id) ?? [],
      dueDate: record?.dueDate ?? '',
      lineIds: record?.lines.map((line) => line.requisitionLineId) ?? [],
    },
  });
  const { errors, isDirty } = form.formState;
  useEffect(() => onDirty(isDirty), [isDirty, onDirty]);
  const { setError, setValue, getValues } = form;
  useEffect(() => {
    for (const { field, message } of error?.fieldErrors ?? []) setError(field, { message });
  }, [error, setError]);

  const requisitionId = useWatch({ control: form.control, name: 'requisitionId' });
  const supplierIds = useWatch({ control: form.control, name: 'supplierIds' });
  const lineIds = useWatch({ control: form.control, name: 'lineIds' });
  const requisitions = useQuery({
    queryKey: ['requisitions', 'approved'],
    queryFn: approvedRequisitions,
    enabled: !record,
  });
  const requisition = useQuery({
    queryKey: ['requisitions', 'detail', requisitionId],
    queryFn: () => requisitionOf(requisitionId),
    enabled: Boolean(requisitionId),
  });
  const asked = useQuery({
    queryKey: ['rfqs', 'list', requisitionId],
    queryFn: () => rfqsOf(requisitionId),
    enabled: Boolean(requisitionId),
  });
  const suppliers = useQuery({ queryKey: ['suppliers', 'active'], queryFn: supplierChoices });
  // Only for the categories of the materials, to show which suppliers match.
  const materials = useQueries({
    queries: (requisition.data?.lines ?? []).map((line) => ({
      queryKey: ['materials', 'detail', line.materialId],
      queryFn: () => materialOf(line.materialId),
    })),
  });

  // Lines that another open request already has cannot be chosen.
  const taken = new Map();
  for (const other of asked.data?.items ?? []) {
    if (other.id === record?.id || !OPEN_RFQ_STATUSES.includes(other.status)) continue;
    for (const line of other.lines) taken.set(line.requisitionLineId, other.number);
  }
  const requisitionLines = requisition.data?.lines ?? [];
  const free = requisitionLines.filter((line) => !taken.has(line.id) && !line.released);

  // A newly chosen requisition starts with every free line ticked.
  const filled = useRef(record?.requisitionId ?? '');
  const loaded = requisition.data && asked.data ? requisitionId : '';
  const freeIds = free.map((line) => line.id).join();
  useEffect(() => {
    if (!loaded || filled.current === loaded) return;
    filled.current = loaded;
    setValue('lineIds', freeIds ? freeIds.split(',') : [], { shouldDirty: getValues('lineIds').length > 0 });
  }, [loaded, freeIds, setValue, getValues]);

  if ((!record && requisitions.isPending) || suppliers.isPending) return <LoadingState />;
  if (requisitionId && (requisition.isPending || asked.isPending)) return <LoadingState />;
  const failed = requisitions.error ?? suppliers.error ?? requisition.error ?? asked.error;
  if (failed) return <ErrorState error={failed} />;
  const open = requisitions.data?.items.filter((entry) => !entry.requestClosed) ?? [];
  if (!record && open.length === 0) {
    return <p className="rounded-md bg-info-soft p-3 text-info">There is no approved requisition to ask for.</p>;
  }

  const wanted = new Set(
    requisitionLines.flatMap((line, index) =>
      lineIds.includes(line.id) && materials[index]?.data ? [materials[index].data.category] : [],
    ),
  );
  // An invited supplier who became inactive stays in the list (D61).
  const invited = record?.suppliers ?? [];
  const all = [...suppliers.data.items, ...invited.filter((own) => !suppliers.data.items.some((s) => s.id === own.id))];
  const supplierOptions = all.map((supplier) => {
    const matches = supplier.categories.some((category) => wanted.has(category));
    const note = wanted.size > 0 && !matches ? '. No chosen line is in these categories' : '';
    const state = supplier.active === false ? ' (inactive)' : '';
    return [supplier.id, `${supplier.name}${state}: ${categoryNames(supplier.categories)}${note}`];
  });
  return (
    <form
      noValidate
      className={`${card} max-w-2xl space-y-3`}
      onSubmit={form.handleSubmit(({ requisitionId: from, ...values }) =>
        onSave(record ? { version: record.version, ...values } : { requisitionId: from, ...values }),
      )}
    >
      {!record && (
        <SelectField
          label="Requisition"
          options={[
            ['', 'Choose…'],
            ...open.map((entry) => [entry.id, `${entry.number}, ${entry.projectName ?? 'Refill'}, ${entry.warehouseName}`]),
          ]}
          error={errors.requisitionId?.message}
          {...form.register('requisitionId')}
        />
      )}
      {requisition.data && (
        <>
          <CheckboxGroup
            control={form.control}
            name="lineIds"
            label="Lines, each with its full quantity"
            options={free.map((line) => [line.id, `${line.material.name}: ${line.quantity} ${line.material.unit}`])}
          />
          {[...taken].map(([lineId, number]) => {
            const line = requisitionLines.find((entry) => entry.id === lineId);
            return (
              line && (
                <p key={lineId} className="text-sm text-muted">
                  {line.material.name} is already in {number}.
                </p>
              )
            );
          })}
        </>
      )}
      <CheckboxGroup control={form.control} name="supplierIds" label="Invited suppliers" options={supplierOptions} />
      {supplierIds.length === 1 && <Alert>{ONE_SUPPLIER}</Alert>}
      <FormField
        label="Answer by"
        type="date"
        min={businessDay()}
        error={errors.dueDate?.message}
        {...form.register('dueDate')}
      />
      {error && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>
        {saving ? 'Saving…' : 'Save request'}
      </button>
    </form>
  );
}
