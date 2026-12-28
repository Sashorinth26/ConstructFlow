// The scoring weights of one request for quotation (D25). Only the procurement manager
// changes them, and only until the first quotation is recorded. Owner: M1.
import { weightsSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { useState } from 'react';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { card, secondaryButton } from '../../../shared/ui/styles.js';

const PARTS = [
  ['price', 'Price'],
  ['delivery', 'Delivery'],
  ['quality', 'Quality'],
];

// onSave: null when this person cannot change them.
export function WeightsCard({ record, busy, onSave }) {
  const [values, setValues] = useState(() => ({ ...record.weights }));
  const [problem, setProblem] = useState('');
  const submit = (event) => {
    event.preventDefault();
    const input = { version: record.version };
    for (const [key] of PARTS) input[key] = String(values[key]).trim() === '' ? undefined : Number(values[key]);
    const checked = weightsSchema.safeParse(input);
    if (!checked.success) {
      setProblem('Use whole numbers from 0 to 100 that total 100.');
      return;
    }
    setProblem('');
    onSave(checked.data);
  };
  return (
    <section className={card} aria-label="Weights">
      <h2 className="mb-2 font-bold">Scoring weights (%)</h2>
      {onSave ? (
        <form noValidate className="space-y-3" onSubmit={submit}>
          <div className="grid gap-3 sm:grid-cols-3">
            {PARTS.map(([key, label]) => (
              <FormField
                key={key}
                label={label}
                inputMode="numeric"
                value={values[key]}
                onChange={(event) => setValues({ ...values, [key]: event.target.value })}
              />
            ))}
          </div>
          {problem && (
            <p role="alert" className="text-sm text-danger">
              {problem}
            </p>
          )}
          <button type="submit" className={secondaryButton} disabled={busy}>
            Save weights
          </button>
        </form>
      ) : (
        <p>{PARTS.map(([key, label]) => `${label} ${record.weights[key]}`).join(', ')}</p>
      )}
      {record.weightsLocked && <p className="mt-2 text-sm text-muted">A quotation is recorded, so they are fixed.</p>}
    </section>
  );
}
