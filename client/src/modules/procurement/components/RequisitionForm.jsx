// The form of a requisition (design/06): for the shortage of a site request, or to refill a
// warehouse. The delivery warehouse of a site request is only shown; the server sets it
// (D122). Owner: M1.
import { refillRequisitionSchema, siteRequisitionSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useWatch } from 'react-hook-form';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { Lines, useLinesForm } from '../../../shared/ui/linesForm.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card } from '../../../shared/ui/styles.js';
import { materialChoices, siteRequests, stockOf, warehouseChoices } from '../api/requisitionApi.js';

const choose = (list) => [['', 'Choose…'], ...list];
// The draft's own choices stay in the list when they became inactive (D61): the server
// lets an unchanged one stay and refuses a newly chosen inactive one.
const withOwn = (active, own) => [
  ...active,
  ...own.filter((mine) => !active.some((entry) => entry.id === mine.id)),
];
const SITE_LINE = { siteRequestLineId: '', quantity: '' };
const REFILL_LINE = { materialId: '', quantity: '' };
// Requests that can still be bought for.
const BUYABLE = ['APPROVED', 'PARTLY_DELIVERED'];

// The free stock of the delivery warehouse beside a line (D123).
function Available({ warehouseId, materialId, unit }) {
  const stock = useQuery({
    queryKey: ['stock', 'available', warehouseId, materialId],
    queryFn: () => stockOf(warehouseId, materialId),
    enabled: Boolean(warehouseId && materialId),
  });
  if (stock.error) return <p className="text-sm text-danger">The available stock could not be loaded.</p>;
  if (!stock.data) return null;
  return (
    <p className="text-sm text-muted">
      Available in the warehouse: {stock.data.items[0]?.available ?? '0'} {unit}
    </p>
  );
}

// record: the draft being edited, or nothing for a new one.
export function SiteRequisitionForm({ record, error, saving, onSave, onDirty }) {
  const { form, lines } = useLinesForm({
    schema: siteRequisitionSchema,
    error,
    onDirty,
    defaults: {
      sourceType: 'SITE_REQUEST',
      siteRequestId: record?.siteRequestId ?? '',
      requiredDate: record?.requiredDate ?? '',
      lines: record?.lines.map(({ siteRequestLineId, quantity }) => ({ siteRequestLineId, quantity })) ?? [SITE_LINE],
    },
  });
  const { errors } = form.formState;
  const requestId = useWatch({ control: form.control, name: 'siteRequestId' });
  const chosen = useWatch({ control: form.control, name: 'lines' });
  const requests = useQuery({
    queryKey: ['site-requests', 'buyable'],
    queryFn: async () => {
      const pages = await Promise.all(BUYABLE.map((status) => siteRequests.list({ status, pageSize: 100 })));
      return pages.flatMap((page) => page.items);
    },
    enabled: !record,
  });
  const request = useQuery({
    queryKey: ['site-requests', 'detail', requestId],
    queryFn: () => siteRequests.get(requestId),
    enabled: Boolean(requestId),
  });

  // A newly chosen request fills the lines with what is still short.
  const filled = useRef(record?.siteRequestId ?? '');
  const { replace } = lines;
  useEffect(() => {
    if (record || !request.data || filled.current === request.data.id) return;
    filled.current = request.data.id;
    const short = request.data.lines.filter((line) => Number(line.shortage) > 0);
    replace(short.length ? short.map((line) => ({ siteRequestLineId: line.id, quantity: line.shortage })) : [SITE_LINE]);
  }, [record, request.data, replace]);

  if ((!record && requests.isPending) || (requestId && request.isPending)) return <LoadingState />;
  const failed = requests.error ?? request.error;
  if (failed) return <ErrorState error={failed} />;
  if (!record && requests.data.length === 0) {
    return <p className="rounded-md bg-info-soft p-3 text-info">There is no approved site request to buy for.</p>;
  }

  const requestLines = request.data?.lines ?? [];
  const lineOf = (id) => requestLines.find((line) => line.id === id);
  const lineOptions = choose(
    requestLines.map((line) => [line.id, `${line.material.name}: ${line.shortage} ${line.material.unit} short`]),
  );
  return (
    <form
      noValidate
      className={`${card} max-w-2xl space-y-3`}
      onSubmit={form.handleSubmit((values) =>
        onSave(record ? { version: record.version, requiredDate: values.requiredDate, lines: values.lines } : values),
      )}
    >
      {!record && (
        <SelectField
          label="Site request"
          options={choose(requests.data.map((entry) => [entry.id, `${entry.number}, ${entry.site.name}`]))}
          error={errors.siteRequestId?.message}
          {...form.register('siteRequestId')}
        />
      )}
      {request.data && (
        <p>
          Delivery warehouse: <strong>{request.data.warehouseName}</strong> (the supply warehouse of the request)
        </p>
      )}
      <FormField label="Needed by" type="date" error={errors.requiredDate?.message} {...form.register('requiredDate')} />
      <Lines lines={lines} empty={SITE_LINE} saving={saving} error={error} label="Save requisition">
        {(index) => {
          const line = lineOf(chosen?.[index]?.siteRequestLineId);
          return (
            <>
              <SelectField label="Request line" options={lineOptions} error={errors.lines?.[index]?.siteRequestLineId?.message} {...form.register(`lines.${index}.siteRequestLineId`)} />
              <FormField label="Quantity" inputMode="decimal" error={errors.lines?.[index]?.quantity?.message} {...form.register(`lines.${index}.quantity`)} />
              {line && <Available warehouseId={request.data.warehouseId} materialId={line.materialId} unit={line.material.unit} />}
            </>
          );
        }}
      </Lines>
    </form>
  );
}

export function RefillRequisitionForm({ record, error, saving, onSave, onDirty }) {
  const { form, lines } = useLinesForm({
    schema: refillRequisitionSchema,
    error,
    onDirty,
    defaults: {
      sourceType: 'REPLENISHMENT',
      warehouseId: record?.warehouseId ?? '',
      requiredDate: record?.requiredDate ?? '',
      lines: record?.lines.map(({ materialId, quantity }) => ({ materialId, quantity })) ?? [REFILL_LINE],
    },
  });
  const { errors } = form.formState;
  const warehouseId = useWatch({ control: form.control, name: 'warehouseId' });
  const chosen = useWatch({ control: form.control, name: 'lines' });
  const warehouses = useQuery({ queryKey: ['warehouses', 'active'], queryFn: warehouseChoices });
  const materials = useQuery({ queryKey: ['materials', 'active'], queryFn: materialChoices });
  if (warehouses.isPending || materials.isPending) return <LoadingState />;
  const failed = warehouses.error ?? materials.error;
  if (failed) return <ErrorState error={failed} />;

  const warehouseList = withOwn(
    warehouses.data.items,
    record ? [{ id: record.warehouseId, name: record.warehouseName }] : [],
  );
  const materialList = withOwn(
    materials.data.items,
    record?.lines.map((line) => ({ id: line.materialId, name: line.material.name, unit: line.material.unit })) ?? [],
  );
  const materialOptions = choose(materialList.map((m) => [m.id, `${m.name} (${m.unit})`]));
  return (
    <form
      noValidate
      className={`${card} max-w-2xl space-y-3`}
      onSubmit={form.handleSubmit(({ sourceType, ...values }) =>
        onSave(record ? { version: record.version, ...values } : { sourceType, ...values }),
      )}
    >
      <SelectField
        label="Delivery warehouse"
        options={choose(warehouseList.map((w) => [w.id, w.code ? `${w.name} (${w.code})` : w.name]))}
        error={errors.warehouseId?.message}
        {...form.register('warehouseId')}
      />
      <FormField label="Needed by" type="date" error={errors.requiredDate?.message} {...form.register('requiredDate')} />
      <Lines lines={lines} empty={REFILL_LINE} saving={saving} error={error} label="Save requisition">
        {(index) => {
          const material = materialList.find((m) => m.id === chosen?.[index]?.materialId);
          return (
            <>
              <SelectField label="Material" options={materialOptions} error={errors.lines?.[index]?.materialId?.message} {...form.register(`lines.${index}.materialId`)} />
              <FormField label="Quantity" inputMode="decimal" error={errors.lines?.[index]?.quantity?.message} {...form.register(`lines.${index}.quantity`)} />
              {material && <Available warehouseId={warehouseId} materialId={material.id} unit={material.unit} />}
            </>
          );
        }}
      </Lines>
    </form>
  );
}
