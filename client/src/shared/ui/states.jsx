// The four states of every page (design/06, rule 6). Owner: M3.
import { secondaryButton } from './styles.js';

// Said by the website, so that the words match the "Error reference" below it.
const UNEXPECTED_MESSAGE = 'Something went wrong. Give the error reference to your administrator.';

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

// error: an ApiError. Only an unexpected error shows its reference (D80): with it the
// administrator finds the problem in the server log. Other errors explain themselves.
export function ErrorState({ error, onRetry }) {
  if (error?.code === 'NOT_ALLOWED') return <NotAllowedState />;
  const unexpected = error?.code === 'UNEXPECTED';
  return (
    <div role="alert" className="rounded-lg bg-danger-soft p-5 text-danger">
      <p>{unexpected ? UNEXPECTED_MESSAGE : (error?.message ?? 'Something went wrong.')}</p>
      {unexpected && error.requestId && (
        <p className="mt-1 text-xs break-all">Error reference: {error.requestId}</p>
      )}
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${secondaryButton} mt-3`}>
          Try again
        </button>
      )}
    </div>
  );
}
