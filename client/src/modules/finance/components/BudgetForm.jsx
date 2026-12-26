// The inputs of a budget: a project (for a new one) and an amount for each category.
// An empty box means the category is not budgeted; 0 is saved as 0 (D109). The server
// adds up the total. Owner: M4.
import { InputError } from '@constructflow/shared/src/inputError.js';
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { Money } from '@constructflow/shared/src/money.js';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { SelectField } from '../../../shared/ui/SelectField.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';
import { projectChoices } from '../api/budgetApi.js';

const CATEGORIES = Object.entries(MATERIAL_CATEGORIES);

export function BudgetForm({ record, error, saving, onSave, onDirty }) {
  const saved = new Map(record?.categories.map((line) => [line.category, line.amount]));
  const form = useForm({
    defaultValues: {
      projectId: '',
      amounts: Object.fromEntries(CATEGORIES.map(([key]) => [key, saved.get(key) ?? ''])),
    },
  });
  const { isDirty, errors } = form.formState;
  useEffect(() => onDirty(isDirty), [isDirty, onDirty]);
  // A completed project takes no budget (D110); the server checks it again.
  const projects = useQuery({
    queryKey: ['projects', 'forBudget'],
    queryFn: projectChoices,
    enabled: !record,
  });

  const submit = form.handleSubmit(({ projectId, amounts }) => {
    if (!record && !projectId) return form.setError('projectId', { message: 'Choose a project.' });
    const categories = [];
    let wrong = false;
    for (const [category] of CATEGORIES) {
      const amount = amounts[category].trim();
      if (!amount) continue;
      try {
        Money.parse(amount, { field: category, allowZero: true });
        categories.push({ category, amount });
      } catch (problem) {
        if (!(problem instanceof InputError)) throw problem;
        form.setError(`amounts.${category}`, { message: problem.message }, { shouldFocus: !wrong });
        wrong = true;
      }
    }
    if (!wrong) onSave(record ? { version: record.version, categories } : { projectId, categories });
  });

  if (!record && projects.isPending) return <LoadingState />;
  if (projects.error) return <ErrorState error={projects.error} />;
  const open = projects.data?.items.filter((project) => project.status !== 'COMPLETED') ?? [];
  return (
    <form noValidate className="space-y-3" onSubmit={submit}>
      {!record && (
        <SelectField
          label="Project"
          options={[['', 'Choose…'], ...open.map((p) => [p.id, `${p.name} (${p.code})`])]}
          error={errors.projectId?.message}
          {...form.register('projectId')}
        />
      )}
      <p className="text-sm text-muted">
        Amounts in LKR. Leave a box empty for a category that is not budgeted. The total is calculated when you save.
      </p>
      {CATEGORIES.map(([key, label]) => (
        <FormField
          key={key}
          label={label}
          inputMode="decimal"
          error={errors.amounts?.[key]?.message}
          {...form.register(`amounts.${key}`)}
        />
      ))}
      {error && <ErrorState error={error} />}
      <button type="submit" className={`${primaryButton} w-full`} disabled={saving || (record && !isDirty)}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
