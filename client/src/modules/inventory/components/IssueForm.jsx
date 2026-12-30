// The vehicle number and, for each line of the request with reserved stock, how much to
// send. A line with nothing typed is left out. The server checks every quantity. Owner: M2.
import { useState } from 'react';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';

// requestLines: the lines of the site request. record: a draft to change, or nothing.
export function IssueForm({ requestLines, record, error, saving, onSave, onDirty }) {
  const [vehicle, setVehicle] = useState(record?.vehicleNumber ?? '');
  const [values, setValues] = useState(() =>
    Object.fromEntries((record?.lines ?? []).map((line) => [line.requestLineId, line.quantity])),
  );
  const [missing, setMissing] = useState('');
  // The lines as they were sent: the server names a wrong one by its place among these.
  const [sent, setSent] = useState([]);
  const lines = requestLines.filter((line) => Number(line.reserved) > 0 || values[line.id] !== undefined);
  const wrong = new Map((error?.fieldErrors ?? []).map((entry) => [entry.field, entry.message]));
  const submit = (event) => {
    event.preventDefault();
    const typed = lines.filter((line) => values[line.id]?.trim());
    if (!vehicle.trim()) return setMissing('Enter the vehicle number.');
    if (typed.length === 0) return setMissing('Type how much to send on at least one line.');
    setMissing('');
    setSent(typed.map((line) => line.id));
    onSave({
      vehicleNumber: vehicle.trim(),
      lines: typed.map((line) => ({ requestLineId: line.id, quantity: values[line.id].trim() })),
    });
  };
  const shown = (field) => field === 'vehicleNumber' || field.startsWith('lines.');
  if (lines.length === 0) {
    return <p>Nothing is reserved for this request, so nothing can be sent for it.</p>;
  }
  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      {error && (wrong.size === 0 || ![...wrong.keys()].every(shown)) && <ErrorState error={error} />}
      {missing && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {missing}
        </p>
      )}
      <div className="max-w-xs">
        <FormField
          label="Vehicle number"
          value={vehicle}
          maxLength={20}
          error={wrong.get('vehicleNumber')}
          onChange={(event) => {
            setVehicle(event.target.value);
            onDirty(true);
          }}
        />
      </div>
      <p className="text-sm text-muted">Only what is reserved for the request can be sent.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {lines.map((line) => (
          <FormField
            key={line.id}
            label={`Send (${line.material.name})`}
            hint={`${line.reserved} ${line.material.unit} reserved`}
            inputMode="decimal"
            value={values[line.id] ?? ''}
            error={wrong.get(`lines.${sent.indexOf(line.id)}.quantity`)}
            onChange={(event) => {
              setValues({ ...values, [line.id]: event.target.value });
              onDirty(true);
            }}
          />
        ))}
      </div>
      <button type="submit" className={primaryButton} disabled={saving}>
        Save draft
      </button>
    </form>
  );
}
