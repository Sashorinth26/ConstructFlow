// The inputs of one material. Owner: M2.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { materialSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { UNIT_DECIMALS } from '@constructflow/shared/src/quantity.js';
import { useWatch } from 'react-hook-form';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';
import { useRecordForm } from '../../../shared/ui/useRecordForm.js';

export function MaterialForm({ record, error, saving, onSave, onDirty }) {
  const { form, submit, canSave, unshown } = useRecordForm({
    schema: materialSchema,
    defaults: {
      name: record?.name ?? '',
      category: record?.category ?? '',
      unit: record?.unit ?? 'BAG',
      decimals: record?.decimals ?? 0,
    },
    record,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  const unit = useWatch({ control: form.control, name: 'unit' });
  const choices = Array.from({ length: UNIT_DECIMALS[unit] + 1 }, (_, n) => [n, String(n)]);

  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      <FormField label="Name" error={errors.name?.message} {...form.register('name')} />
      <SelectField
        label="Category"
        options={[['', 'Choose…'], ...Object.entries(MATERIAL_CATEGORIES)]}
        error={errors.category?.message}
        {...form.register('category')}
      />
      <SelectField
        label="Unit"
        options={Object.keys(UNIT_DECIMALS).map((name) => [name, name])}
        error={errors.unit?.message}
        {...form.register('unit', {
          // A unit that allows fewer decimals takes them down with it.
          onChange: (event) => {
            const most = UNIT_DECIMALS[event.target.value];
            if (form.getValues('decimals') > most) form.setValue('decimals', most, { shouldDirty: true });
          },
        })}
      />
      <SelectField
        label="Decimals"
        options={choices}
        error={errors.decimals?.message}
        {...form.register('decimals', { setValueAs: Number })}
      />
      {unshown && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving || !canSave}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
