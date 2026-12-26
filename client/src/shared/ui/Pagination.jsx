// "1 to 25 of 40", with the pages before and after. Owner: M3.
import { secondaryButton } from './styles.js';

export function Pagination({ page, pageSize, total, onPage }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <nav aria-label="Pages" className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">
        {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total}
      </p>
      {last > 1 && (
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Previous
          </button>
          <button type="button" className={secondaryButton} disabled={page >= last} onClick={() => onPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </nav>
  );
}
