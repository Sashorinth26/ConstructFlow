// Owner: M3.
import { useController } from 'react-hook-form';

// Several boxes to tick; the value is the list of the ticked ones.
export function CheckboxGroup({ control, name: field, label, options, disabled, hint }) {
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
