// "Are you sure?" before a step that matters (design/06, rule 7). Owner: M3.
import { Dialog } from './Dialog.jsx';
import { primaryButton, secondaryButton } from './styles.js';

export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel, busy }) {
  return (
    <Dialog title={title} onCancel={onCancel}>
      <p className="mb-4 text-muted">{message}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={primaryButton} disabled={busy} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
