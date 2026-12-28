// The parts of a form with 1 to 20 lines (design/09). The server checks everything again;
// the message of a refused line appears at that line. Owner: M3.
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import { ErrorState } from './states.jsx';
import { primaryButton, secondaryButton } from './styles.js';

export function useLinesForm({ schema, defaults, error, onDirty }) {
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

export function Lines({ lines, empty, saving, error, label, children }) {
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
