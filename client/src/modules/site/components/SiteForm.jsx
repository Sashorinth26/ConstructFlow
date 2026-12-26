// The inputs of a site: name, address and, for one that exists, its phases. Owner: M3.
import { phaseSchema, siteSchema } from '@constructflow/shared/src/site/schemas.js';
import { PHASE_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { useFieldArray, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useRecordForm } from '../../../shared/ui/useRecordForm.js';

// A new site has no phases yet, and a zod object drops what it does not name.
const newSchema = z.object(siteSchema.shape);
const schema = z.object({ ...siteSchema.shape, phases: z.array(phaseSchema).optional() });
// Planned is 0 and completed is 100 (D93).
const FIXED = { PLANNED: 0, COMPLETED: 100 };

function Phase({ form, index, onRemove }) {
  const status = useWatch({ control: form.control, name: `phases.${index}.status` });
  const errors = form.formState.errors.phases?.[index];
  return (
    <fieldset className="space-y-2 rounded-md border border-line p-3">
      <legend className="px-1 text-sm font-semibold">Phase {index + 1}</legend>
      <FormField label="Phase name" error={errors?.name?.message} {...form.register(`phases.${index}.name`)} />
      <SelectField
        label="Phase status"
        options={Object.entries(PHASE_STATUSES)}
        {...form.register(`phases.${index}.status`, {
          onChange: (event) => {
            const fixed = FIXED[event.target.value];
            if (fixed !== undefined) form.setValue(`phases.${index}.progress`, fixed, { shouldDirty: true });
          },
        })}
      />
      <FormField
        label="Progress (%)"
        type="number"
        min={0}
        max={100}
        readOnly={status in FIXED}
        error={errors?.progress?.message}
        {...form.register(`phases.${index}.progress`, { valueAsNumber: true })}
      />
      {onRemove && (
        <button type="button" className={secondaryButton} onClick={onRemove}>
          Remove phase {index + 1}
        </button>
      )}
    </fieldset>
  );
}

export function SiteForm({ record, error, saving, onSave, onDirty }) {
  const { form, submit, canSave, unshown } = useRecordForm({
    schema: record ? schema : newSchema,
    defaults: {
      name: record?.name ?? '',
      address: record?.address ?? '',
      ...(record ? { phases: record.phases } : {}),
    },
    record,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  // "key": a phase has an "id" of its own, which must not be replaced.
  const phases = useFieldArray({ control: form.control, name: 'phases', keyName: 'key' });
  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      <FormField label="Site name" error={errors.name?.message} {...form.register('name')} />
      <FormField label="Site address" error={errors.address?.message} {...form.register('address')} />
      {record && (
        <div className="space-y-3">
          <h3 className="font-bold">Phases</h3>
          {errors.phases?.message && <p className="text-sm text-danger">{errors.phases.message}</p>}
          {phases.fields.map((field, index) => (
            <Phase
              key={field.key}
              form={form}
              index={index}
              // Only a phase that was never saved can be taken out again.
              onRemove={field.id ? undefined : () => phases.remove(index)}
            />
          ))}
          <button
            type="button"
            className={secondaryButton}
            onClick={() => phases.append({ name: '', status: 'PLANNED', progress: 0 })}
          >
            Add phase
          </button>
        </div>
      )}
      {unshown && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving || !canSave}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
