// A drop-down with its label and error, like FormField. Owner: M3.
import { useId } from 'react';

// options: [[value, label]].
export function SelectField({ label, error, options, ...select }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <select
        id={id}
        className="min-h-11 w-full rounded-md border border-field bg-surface px-3 py-2 aria-invalid:border-danger"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...select}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
