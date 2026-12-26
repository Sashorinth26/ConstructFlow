// The inputs of one supplier. Owner: M1.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { supplierSchema } from '@constructflow/shared/src/procurement/schemas.js';

import { CheckboxGroup } from '../../../shared/ui/CheckboxGroup.jsx';
import { FormField } from '../../../shared/ui/FormField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';
import { useRecordForm } from '../../../shared/ui/useRecordForm.js';

export function SupplierForm({ record, error, saving, onSave, onDirty }) {
  const { form, submit, canSave, unshown } = useRecordForm({
    schema: supplierSchema,
    defaults: {
      name: record?.name ?? '',
      contactName: record?.contactName ?? '',
      phone: record?.phone ?? '',
      email: record?.email ?? '',
      address: record?.address ?? '',
      categories: record?.categories ?? [],
    },
    record,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      <FormField label="Supplier name" error={errors.name?.message} {...form.register('name')} />
      <FormField label="Contact person" error={errors.contactName?.message} {...form.register('contactName')} />
      <FormField label="Phone" type="tel" error={errors.phone?.message} {...form.register('phone')} />
      <FormField label="Email (optional)" type="email" error={errors.email?.message} {...form.register('email')} />
      <FormField label="Address (optional)" error={errors.address?.message} {...form.register('address')} />
      <CheckboxGroup
        control={form.control}
        name="categories"
        label="Categories"
        options={Object.entries(MATERIAL_CATEGORIES)}
      />
      {unshown && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving || !canSave}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
