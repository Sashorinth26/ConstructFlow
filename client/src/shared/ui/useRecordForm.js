// What every form in a side panel does with react-hook-form. Owner: M3.
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import { showFieldErrors } from './formErrors.js';

// A new record sends every field. An edit sends only what was changed, and the version.
export function useRecordForm({ schema, defaults, record, error, onSave, onDirty }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
  const { isDirty, dirtyFields } = form.formState;
  useEffect(() => onDirty(isDirty), [isDirty, onDirty]);
  // Only a new error moves the marks and the keyboard.
  const { setError, getValues } = form;
  useEffect(() => {
    if (error) showFieldErrors(error, setError, Object.keys(getValues()));
  }, [error, setError, getValues]);

  const submit = form.handleSubmit((values) => {
    if (!record) return onSave(values);
    const changed = Object.entries(values).filter(([name]) => dirtyFields[name]);
    onSave({ version: record.version, ...Object.fromEntries(changed) });
  });
  // True when the server refused something that no input of this form shows. The form
  // then shows the error itself, so that a refusal is never silent.
  const unshown = Boolean(error?.fieldErrors?.some(({ field }) => !Object.hasOwn(getValues(), field)));
  return { form, submit, canSave: !record || isDirty, unshown };
}
