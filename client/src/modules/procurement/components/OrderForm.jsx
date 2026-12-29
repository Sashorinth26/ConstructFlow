// The only thing a person types on a purchase order: the promised date (M1.5). Supplier,
// lines, quantities, prices and the delivery charge are copied by the server. Owner: M1.
import { useState } from 'react';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';

export function OrderForm({ record, error, saving, onSave, onDirty }) {
  const [date, setDate] = useState(record?.promisedDate ?? '');
  const [missing, setMissing] = useState(false);
  const wrong = error?.fieldErrors?.find((entry) => entry.field === 'promisedDate')?.message;
  return (
    <form
      noValidate
      className="max-w-md space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!date) return setMissing(true);
        onSave({ promisedDate: date });
      }}
    >
      {error && !wrong && <ErrorState error={error} />}
      <FormField
        label="Promised delivery date"
        type="date"
        hint="Today or later."
        value={date}
        error={missing && !date ? 'Enter a date.' : wrong}
        onChange={(event) => {
          setDate(event.target.value);
          onDirty(true);
        }}
      />
      <button type="submit" className={primaryButton} disabled={saving}>
        Save order
      </button>
    </form>
  );
}
