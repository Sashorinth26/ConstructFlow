// The inputs of a project. A new one also asks for its first site. Owner: M3.
import { projectCreateSchema } from '@constructflow/shared/src/site/schemas.js';
import { z } from 'zod';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';
import { useRecordForm } from '../../../shared/ui/useRecordForm.js';

const { name, clientName, location, startDate, site } = projectCreateSchema.shape;
const edit = {
  name,
  clientName,
  location,
  startDate,
  // An empty date box means no end date.
  endDate: z.string().transform((value) => value || null),
};
const editSchema = z.object(edit);
const createSchema = z.object({ ...edit, site });

export function ProjectForm({ record, error, saving, onSave, onDirty }) {
  const { form, submit, canSave, unshown } = useRecordForm({
    schema: record ? editSchema : createSchema,
    defaults: {
      name: record?.name ?? '',
      clientName: record?.clientName ?? '',
      location: record?.location ?? '',
      startDate: record?.startDate ?? '',
      endDate: record?.endDate ?? '',
      ...(record ? {} : { site: { name: '', address: '' } }),
    },
    record,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      <FormField label="Project name" error={errors.name?.message} {...form.register('name')} />
      <FormField label="Client" error={errors.clientName?.message} {...form.register('clientName')} />
      <FormField label="Location" error={errors.location?.message} {...form.register('location')} />
      <FormField label="Start date" type="date" error={errors.startDate?.message} {...form.register('startDate')} />
      <FormField
        label="End date (optional)"
        type="date"
        error={errors.endDate?.message}
        {...form.register('endDate')}
      />
      {!record && (
        <fieldset className="space-y-3 border-t border-line pt-3">
          <legend className="font-bold">First site</legend>
          <FormField label="Site name" error={errors.site?.name?.message} {...form.register('site.name')} />
          <FormField label="Site address" error={errors.site?.address?.message} {...form.register('site.address')} />
        </fieldset>
      )}
      {unshown && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving || !canSave}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
