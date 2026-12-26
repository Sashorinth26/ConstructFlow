// The four states of every page (design/06, rule 6). Owner: M3.
import { secondaryButton } from './styles.js';

export function LoadingState({ label = 'Loading…' }) {
  return (
    <p role="status" className="p-6 text-center text-muted">
      {label}
    </p>
  );
}

// message: what is missing. children: the next step.
export function EmptyState({ message, children }) {
  return (
    <div className="p-6 text-center">
      <p className="text-muted">{message}</p>
      {children}
    </div>
  );
}

export function NotAllowedState() {
  return (
    <div role="alert" className="rounded-lg bg-warning-soft p-5 text-warning">
      <h2 className="font-bold">Not allowed</h2>
      <p>Your role does not allow this. Ask the administrator if you need it.</p>
    </div>
  );
}

// error: an ApiError. The request ID lets the administrator find the problem in the log.
export function ErrorState({ error, onRetry }) {
  if (error?.code === 'NOT_ALLOWED') return <NotAllowedState />;
  return (
    <div role="alert" className="rounded-lg bg-danger-soft p-5 text-danger">
      <p>{error?.message ?? 'Something went wrong.'}</p>
      {error?.requestId && (
        <p className="mt-1 text-sm break-all">Request ID: {error.requestId}</p>
      )}
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${secondaryButton} mt-3`}>
          Try again
        </button>
      )}
    </div>
  );
}
