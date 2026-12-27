// The forms of a material plan and a site request, each with 1 to 20 lines. The server
// checks everything again; the message of a refused line appears at that line. Owner: M3.
import { planSchema, requestSchema } from '@constructflow/shared/src/site/schemas.js';
import { REQUEST_PRIORITIES } from '@constructflow/shared/src/site/statuses.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { materialChoices, planApi, warehouseChoices } from '../api/documentApi.js';
import { projectApi } from '../api/projectApi.js';

const choose = (list) => [['', 'Choose…'], ...list];
const PLAN_LINE = { phaseId: '', materialId: '', quantity: '', wasteLimit: '0' };
const REQUEST_LINE = { planLineId: '', quantity: '' };

function useLinesForm({ schema, defaults, error, onDirty }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
  const lines = useFieldArray({ control: form.control, name: 'lines' });
  const { isDirty } = form.formState;
  useEffect(() => onDirty(isDirty), [isDirty, onDirty]);
  const { setError } = form;
  useEffect(() => {
    for (const { field, message } of error?.fieldErrors ?? []) setError(field, { message });
  }, [error, setError]);
  return { form, lines };
}

function Lines({ lines, empty, saving, error, label, children }) {
  return (
    <>
      {lines.fields.map((field, index) => (
        <fieldset key={field.id} className="space-y-3 rounded-lg border border-line p-3">
          <legend className="px-1 text-sm font-semibold">Line {index + 1}</legend>
          {children(index)}
          {lines.fields.length > 1 && (
            <button type="button" className={secondaryButton} onClick={() => lines.remove(index)}>
              Remove line {index + 1}
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className={secondaryButton}
        disabled={lines.fields.length >= 20}
        onClick={() => lines.append(empty)}
      >
        Add line
      </button>
      {error && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving}>
        {saving ? 'Saving…' : label}
      </button>
    </>
  );
}

// record: the draft being edited, or nothing for a new plan.
export function PlanForm({ record, error, saving, onSave, onDirty }) {
  const { form, lines } = useLinesForm({
    schema: planSchema,
    error,
    onDirty,
    defaults: {
      siteId: record?.siteId ?? '',
      lines: record?.lines.map(({ phaseId, materialId, quantity, wasteLimit }) => ({
        phaseId,
        materialId,
        quantity,
        wasteLimit,
      })) ?? [PLAN_LINE],
    },
  });
  const { errors } = form.formState;
  const siteId = useWatch({ control: form.control, name: 'siteId' });
  const projects = useQuery({ queryKey: ['projects', 'choices'], queryFn: () => projectApi.list({ pageSize: 100 }) });
  const sites = (projects.data?.items ?? []).flatMap((project) =>
    project.sites.map((site) => ({ ...site, projectId: project.id, label: `${site.name} (${project.name})` })),
  );
  const projectId = record?.projectId ?? sites.find((site) => site.id === siteId)?.projectId;
  const project = useQuery({
    queryKey: ['projects', 'detail', projectId],
    queryFn: () => projectApi.get(projectId),
    enabled: Boolean(projectId),
  });
  const materials = useQuery({ queryKey: ['materials', 'active'], queryFn: materialChoices });
  if (projects.isPending || materials.isPending) return <LoadingState />;
  const failed = projects.error ?? materials.error ?? project.error;
  if (failed) return <ErrorState error={failed} />;

  const phases = project.data?.sites.find((site) => site.id === siteId)?.phases ?? [];
  const phaseOptions = choose(phases.map((phase) => [phase.id, phase.name]));
  const materialOptions = choose(materials.data.items.map((m) => [m.id, `${m.name} (${m.unit})`]));
  return (
    <form
      noValidate
      className={`${card} max-w-2xl space-y-3`}
      onSubmit={form.handleSubmit((values) =>
        onSave(record ? { version: record.version, lines: values.lines } : values),
      )}
    >
      {!record && (
        <SelectField
          label="Site"
          options={choose(sites.filter((site) => site.status === 'ACTIVE').map((site) => [site.id, site.label]))}
          error={errors.siteId?.message}
          {...form.register('siteId')}
        />
      )}
      {project.data && phases.length === 0 && (
        <p className="rounded-md bg-info-soft p-3 text-info">
          This site has no phases. A project manager adds them on the project page.
        </p>
      )}
      {/* The options arrive after the site is chosen, so the lines wait for them. */}
      {(!projectId || project.data) && (
        <Lines lines={lines} empty={PLAN_LINE} saving={saving} error={error} label="Save plan">
          {(index) => (
            <>
              <SelectField label="Phase" options={phaseOptions} error={errors.lines?.[index]?.phaseId?.message} {...form.register(`lines.${index}.phaseId`)} />
              <SelectField label="Material" options={materialOptions} error={errors.lines?.[index]?.materialId?.message} {...form.register(`lines.${index}.materialId`)} />
              <FormField label="Planned quantity" inputMode="decimal" error={errors.lines?.[index]?.quantity?.message} {...form.register(`lines.${index}.quantity`)} />
              <FormField label="Waste limit (%)" inputMode="decimal" error={errors.lines?.[index]?.wasteLimit?.message} {...form.register(`lines.${index}.wasteLimit`)} />
            </>
          )}
        </Lines>
      )}
    </form>
  );
}

export function RequestForm({ record, error, saving, onSave, onDirty }) {
  const { form, lines } = useLinesForm({
    schema: requestSchema,
    error,
    onDirty,
    defaults: {
      materialPlanId: record?.materialPlanId ?? '',
      warehouseId: record?.warehouseId ?? '',
      priority: record?.priority ?? 'NORMAL',
      requiredDate: record?.requiredDate ?? '',
      lines: record?.lines.map(({ planLineId, quantity }) => ({ planLineId, quantity })) ?? [REQUEST_LINE],
    },
  });
  const { errors } = form.formState;
  const planId = useWatch({ control: form.control, name: 'materialPlanId' });
  const plans = useQuery({
    queryKey: ['material-plans', 'approved'],
    queryFn: () => planApi.list({ status: 'APPROVED', pageSize: 100 }),
  });
  const warehouses = useQuery({ queryKey: ['warehouses', 'active'], queryFn: warehouseChoices });
  if (plans.isPending || warehouses.isPending) return <LoadingState />;
  const failed = plans.error ?? warehouses.error;
  if (failed) return <ErrorState error={failed} />;
  if (!record && plans.data.items.length === 0) {
    return <p className="rounded-md bg-info-soft p-3 text-info">There is no approved material plan for your sites yet.</p>;
  }

  const plan = plans.data.items.find((entry) => entry.id === planId);
  const lineOptions = choose(
    (plan?.lines ?? []).map((line) => [
      line.id,
      `${line.material.name}, ${line.phaseName}: ${line.free} ${line.material.unit} left`,
    ]),
  );
  return (
    <form
      noValidate
      className={`${card} max-w-2xl space-y-3`}
      onSubmit={form.handleSubmit(({ materialPlanId, ...values }) =>
        onSave(record ? { version: record.version, ...values } : { materialPlanId, ...values }),
      )}
    >
      {!record && (
        <SelectField
          label="Material plan"
          options={choose(plans.data.items.map((entry) => [entry.id, `${entry.number}, ${entry.site.name}`]))}
          error={errors.materialPlanId?.message}
          {...form.register('materialPlanId')}
        />
      )}
      <SelectField
        label="From warehouse"
        options={choose(warehouses.data.items.map((w) => [w.id, `${w.name} (${w.code})`]))}
        error={errors.warehouseId?.message}
        {...form.register('warehouseId')}
      />
      <SelectField label="Priority" options={Object.entries(REQUEST_PRIORITIES)} error={errors.priority?.message} {...form.register('priority')} />
      <FormField label="Needed by" type="date" error={errors.requiredDate?.message} {...form.register('requiredDate')} />
      <Lines lines={lines} empty={REQUEST_LINE} saving={saving} error={error} label="Save request">
        {(index) => (
          <>
            <SelectField label="Plan line" options={lineOptions} error={errors.lines?.[index]?.planLineId?.message} {...form.register(`lines.${index}.planLineId`)} />
            <FormField label="Quantity" inputMode="decimal" error={errors.lines?.[index]?.quantity?.message} {...form.register(`lines.${index}.quantity`)} />
          </>
        )}
      </Lines>
    </form>
  );
}
