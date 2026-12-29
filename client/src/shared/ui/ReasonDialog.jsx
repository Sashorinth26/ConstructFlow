// A step that needs a reason, such as deactivating (design/06, rule 7). Owner: M3.
import { useId, useState } from 'react';

import { Dialog } from './Dialog.jsx';
import { primaryButton, secondaryButton } from './styles.js';

// label: what the box asks for, when it is not a reason.
export function ReasonDialog({ title, message, confirmLabel, label = 'Reason', onConfirm, onCancel, busy }) {
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const id = useId();
  return (
    <Dialog title={title} onCancel={onCancel}>
      <p className="mb-3 text-muted">{message}</p>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim()) onConfirm(reason.trim());
          else setMissing(true);
        }}
      >
        <label htmlFor={id} className="mb-1 block text-sm font-semibold">
          {label}
        </label>
        <textarea
          id={id}
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          aria-invalid={missing && !reason.trim() ? 'true' : undefined}
          className="w-full rounded-md border border-field px-3 py-2 aria-invalid:border-danger"
        />
        {missing && !reason.trim() && <p className="text-sm text-danger">{label === 'Reason' ? 'Give a reason.' : 'Fill in this box.'}</p>}
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className={primaryButton} disabled={busy}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
