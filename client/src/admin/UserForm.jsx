// The inputs of one user. Owner: M1.
import { ADMIN_ROLE, ROLE_NAMES, ROLES } from '@constructflow/shared/src/roles.js';
import { userFields } from '@constructflow/shared/src/userSchemas.js';
import { useQuery } from '@tanstack/react-query';
import { useController } from 'react-hook-form';
import { useOutletContext } from 'react-router';
import { z } from 'zod';

import { warehouseApi } from '../modules/inventory/api/inventoryApi.js';
import { FormField } from '../shared/ui/FormField.jsx';
import { ErrorState } from '../shared/ui/states.jsx';
import { primaryButton } from '../shared/ui/styles.js';
import { useRecordForm } from '../shared/ui/useRecordForm.js';

const { name, email, roles, warehouseIds } = userFields;
const schema = z.object({ name, email, roles, warehouseIds });

// Several boxes to tick; the value is the list of the ticked ones.
function CheckboxGroup({ control, name: field, label, options, disabled, hint }) {
  const { field: input, fieldState } = useController({ control, name: field });
  const toggle = (value, on) =>
    input.onChange(on ? [...input.value, value] : input.value.filter((other) => other !== value));
  return (
    <fieldset disabled={disabled} aria-invalid={fieldState.error ? 'true' : undefined}>
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      {hint && <p className="mb-1 text-sm text-muted">{hint}</p>}
      <div className="rounded-md border border-field p-2">
        {options.length === 0 && <p className="text-sm text-muted">None to choose.</p>}
        {options.map(([value, text]) => (
          <label key={value} className="flex min-h-9 items-center gap-2">
            <input
              type="checkbox"
              className="size-4"
              checked={input.value.includes(value)}
              onChange={(event) => toggle(value, event.target.checked)}
            />
            {text}
          </label>
        ))}
      </div>
      {fieldState.error && <p className="mt-1 text-sm text-danger">{fieldState.error.message}</p>}
    </fieldset>
  );
}

export function UserForm({ record, error, saving, onSave, onDirty }) {
  const me = useOutletContext();
  // Nobody changes their own roles or places (D60). The server refuses it too.
  const self = record?.id === me.id;
  const warehouses = useQuery({
    queryKey: ['warehouses', 'choices'],
    queryFn: () => warehouseApi.list({ pageSize: 100 }),
  });
  const { form, submit, canSave } = useRecordForm({
    schema,
    defaults: {
      name: record?.name ?? '',
      email: record?.email ?? '',
      roles: record?.roles ?? [],
      warehouseIds: record?.warehouseIds ?? [],
    },
    record,
    error,
    onSave,
    onDirty,
  });
  const { errors } = form.formState;
  // An inactive warehouse cannot be newly given (D88); one the user has stays listed.
  const choices = (warehouses.data?.items ?? [])
    .filter((w) => w.active || record?.warehouseIds.includes(w.id))
    .map((w) => [w.id, `${w.name} (${w.code})${w.active ? '' : ', inactive'}`]);

  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      <FormField label="Name" autoComplete="off" error={errors.name?.message} {...form.register('name')} />
      <FormField label="Email" type="email" autoComplete="off" error={errors.email?.message} {...form.register('email')} />
      {self && (
        <p className="text-sm text-warning">
          This is your own account: another administrator changes your roles and places. Saving logs you out.
        </p>
      )}
      <CheckboxGroup
        control={form.control}
        name="roles"
        label="Roles"
        hint={`${ROLE_NAMES[ADMIN_ROLE]} is never combined with another role.`}
        options={ROLES.map((role) => [role, ROLE_NAMES[role]])}
        disabled={self}
      />
      {warehouses.error && <ErrorState error={warehouses.error} onRetry={warehouses.refetch} />}
      <CheckboxGroup
        control={form.control}
        name="warehouseIds"
        label="Warehouses"
        options={choices}
        disabled={self}
      />
      <p className="text-sm text-muted">Projects and sites can be chosen when those pages are built.</p>
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving || !canSave}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
