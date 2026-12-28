// The form of a quotation (design/06): the supplier, how long the offer is valid, the days
// to deliver, the delivery charge, and a price and discount for every line of the request.
// The total shown is a preview with the shared money helper; the server calculates its own.
// Owner: M1.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { Money } from '@constructflow/shared/src/money.js';
import { discountHundredths, quotationSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { card, primaryButton } from '../../../shared/ui/styles.js';

// null while something typed is not yet a number.
function preview(rfqLines, lines, deliveryCharge) {
  try {
    return rfqLines
      .reduce(
        (total, line, index) => {
          const { unitPrice, discount } = lines[index];
          if (!/^[0-9]{1,2}(\.[0-9]{1,2})?$/.test(discount.trim())) throw new Error('discount');
          const net = Money.parseUnitPrice(unitPrice.trim()).lessPercent(discountHundredths(discount.trim()));
          const { unit, decimals } = line.material;
          return total.add(net.times(Quantity.parse(line.quantity, { unit, decimals })));
        },
        Money.parse(deliveryCharge.trim(), { allowZero: true }),
      )
      .toText();
  } catch {
    return null;
  }
}

// rfq: the request, with its lines. suppliers: [[id, name]] that may answer.
// record: the draft being edited, or nothing for a new one.
export function QuotationForm({ rfq, suppliers, record, error, saving, onSave, onDirty }) {
  const own = new Map(record?.lines.map((line) => [line.rfqLineId, line]));
  const form = useForm({
    resolver: zodResolver(quotationSchema),
    defaultValues: {
      rfqId: rfq.id,
      supplierId: record?.supplier.id ?? '',
      supplierReference: record?.supplierReference ?? '',
      validUntil: record?.validUntil ?? '',
      deliveryDays: record?.deliveryDays ?? '',
      deliveryCharge: record?.deliveryCharge ?? '0',
      lines: rfq.lines.map((line) => ({
        rfqLineId: line.id,
        unitPrice: own.get(line.id)?.unitPrice ?? '',
        discount: own.get(line.id)?.discount ?? '0',
      })),
    },
  });
  const { errors, isDirty } = form.formState;
  useEffect(() => onDirty(isDirty), [isDirty, onDirty]);
  const { setError } = form;
  useEffect(() => {
    for (const { field, message } of error?.fieldErrors ?? []) setError(field, { message });
  }, [error, setError]);
  const lines = useWatch({ control: form.control, name: 'lines' });
  const deliveryCharge = useWatch({ control: form.control, name: 'deliveryCharge' });
  const total = preview(rfq.lines, lines, deliveryCharge);

  return (
    <form
      noValidate
      className={`${card} max-w-2xl space-y-3`}
      onSubmit={form.handleSubmit(({ rfqId, supplierId, ...values }) =>
        onSave(record ? { version: record.version, ...values } : { rfqId, supplierId, ...values }),
      )}
    >
      {!record && (
        <SelectField
          label="Supplier"
          options={[['', 'Choose…'], ...suppliers]}
          error={errors.supplierId?.message}
          {...form.register('supplierId')}
        />
      )}
      <FormField label="Supplier's reference (optional)" error={errors.supplierReference?.message} {...form.register('supplierReference')} />
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField
          label="Valid until"
          type="date"
          min={businessDay()}
          error={errors.validUntil?.message}
          {...form.register('validUntil')}
        />
        <FormField
          label="Delivery days"
          inputMode="numeric"
          error={errors.deliveryDays?.message}
          {...form.register('deliveryDays', { setValueAs: (value) => (String(value).trim() === '' ? undefined : Number(value)) })}
        />
        <FormField
          label="Delivery charge (LKR)"
          inputMode="decimal"
          error={errors.deliveryCharge?.message}
          {...form.register('deliveryCharge')}
        />
      </div>
      {rfq.lines.map((line, index) => (
        <fieldset key={line.id} className="rounded-md border border-line p-3">
          <legend className="px-1 font-semibold break-words">
            {line.material.name}: {line.quantity} {line.material.unit}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Unit price (LKR)"
              inputMode="decimal"
              error={errors.lines?.[index]?.unitPrice?.message}
              {...form.register(`lines.${index}.unitPrice`)}
            />
            <FormField
              label="Discount (%)"
              inputMode="decimal"
              error={errors.lines?.[index]?.discount?.message}
              {...form.register(`lines.${index}.discount`)}
            />
          </div>
        </fieldset>
      ))}
      <p className="font-semibold" aria-live="polite">
        Total with delivery: {total === null ? '—' : `LKR ${total}`}
      </p>
      {error && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>
        {saving ? 'Saving…' : 'Save draft'}
      </button>
    </form>
  );
}
