// The delivery note, the date and, for each line of the order, what arrived (M2.3).
// A line with nothing typed is left out. The server checks every quantity. Owner: M2.
import { useState } from 'react';

import { FormField } from '../../../shared/ui/FormField.jsx';
import { ErrorState } from '../../../shared/ui/states.jsx';
import { primaryButton } from '../../../shared/ui/styles.js';

const EMPTY = { delivered: '', accepted: '', rejected: '', reason: '' };
const NUMBERS = ['delivered', 'accepted', 'rejected'];
const LABELS = { delivered: 'Delivered', accepted: 'Accepted', rejected: 'Rejected', reason: 'Why rejected' };

// orderLines: the lines of the order. record: a draft to change, or nothing.
export function ReceiptForm({ orderLines, record, today, error, saving, onSave, onDirty }) {
  const [note, setNote] = useState(record?.deliveryNoteNumber ?? '');
  const [date, setDate] = useState(record?.receivedDate ?? today);
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      (record?.lines ?? []).map((line) => [
        line.orderLineId,
        { delivered: line.delivered, accepted: line.accepted, rejected: line.rejected, reason: line.reason ?? '' },
      ]),
    ),
  );
  const [missing, setMissing] = useState('');
  // The lines as they were sent: the server names a wrong one by its place among these.
  const [sent, setSent] = useState([]);
  const wrong = new Map((error?.fieldErrors ?? []).map((entry) => [entry.field, entry.message]));
  const of = (id) => values[id] ?? EMPTY;
  const wrongLine = (id, name) => wrong.get(`lines.${sent.indexOf(id)}.${name}`);
  const change = (id, name, value) => {
    setValues({ ...values, [id]: { ...of(id), [name]: value } });
    onDirty(true);
  };
  const submit = (event) => {
    event.preventDefault();
    const typed = orderLines.filter((line) => NUMBERS.some((name) => of(line.id)[name].trim()));
    if (!note.trim()) return setMissing('Enter the delivery note number.');
    if (typed.length === 0) return setMissing('Type what was delivered on at least one line.');
    setMissing('');
    setSent(typed.map((line) => line.id));
    onSave({
      deliveryNoteNumber: note.trim(),
      receivedDate: date,
      lines: typed.map((line) => {
        const { delivered, accepted, rejected, reason } = of(line.id);
        return {
          orderLineId: line.id,
          delivered: delivered.trim() || '0',
          accepted: accepted.trim() || '0',
          rejected: rejected.trim() || '0',
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        };
      }),
    });
  };
  const shown = ['deliveryNoteNumber', 'receivedDate'];
  const general =
    error && ![...wrong.keys()].every((field) => shown.includes(field) || field.startsWith('lines.'));
  return (
    <form noValidate className="space-y-4" onSubmit={submit}>
      {(general || (error && wrong.size === 0)) && <ErrorState error={error} />}
      {missing && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {missing}
        </p>
      )}
      <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
        <FormField
          label="Delivery note number"
          value={note}
          maxLength={50}
          error={wrong.get('deliveryNoteNumber')}
          onChange={(event) => {
            setNote(event.target.value);
            onDirty(true);
          }}
        />
        <FormField
          label="Received date"
          type="date"
          hint="Today or earlier, not before the order was issued."
          value={date}
          max={today}
          error={wrong.get('receivedDate')}
          onChange={(event) => {
            setDate(event.target.value);
            onDirty(true);
          }}
        />
      </div>
      <p className="text-sm text-muted">
        Delivered is accepted plus rejected. Anything above what is outstanding is recorded as rejected.
      </p>
      {orderLines.map((line) => (
        <fieldset key={line.id} className="rounded-md border border-line p-3">
          <legend className="px-1 font-semibold">
            {line.material.name}: {line.outstanding} {line.material.unit} outstanding
          </legend>
          <div className="grid gap-3 sm:grid-cols-4">
            {[...NUMBERS, 'reason'].map((name) => (
              <FormField
                key={name}
                label={`${LABELS[name]} (${line.material.name})`}
                inputMode={name === 'reason' ? 'text' : 'decimal'}
                value={of(line.id)[name]}
                error={wrongLine(line.id, name)}
                onChange={(event) => change(line.id, name, event.target.value)}
              />
            ))}
          </div>
          {Number(of(line.id).accepted) > 0 && (
            <p className="mt-2 text-sm">
              On posting: +{of(line.id).accepted.trim()} {line.material.unit} into stock.
            </p>
          )}
        </fieldset>
      ))}
      <button type="submit" className={primaryButton} disabled={saving}>
        Save draft
      </button>
    </form>
  );
}
