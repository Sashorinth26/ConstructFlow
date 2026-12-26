// The inputs of one warehouse. Owner: M2.
import { warehouseSchema } from '@constructflow/shared/src/inventory/schemas.js';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';
import { useRecordForm } from '../../../shared/ui/useRecordForm.js';

export function WarehouseForm({ record, error, saving, onSave, onDirty }) {
  const { form, submit, canSave, unshown } = useRecordForm({
    schema: warehouseSchema,
    defaults: { name: record?.name ?? '', address: record?.address ?? '' },
    record,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      <FormField label="Name" error={errors.name?.message} {...form.register('name')} />
      <FormField label="Address" error={errors.address?.message} {...form.register('address')} />
      {unshown && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving || !canSave}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
