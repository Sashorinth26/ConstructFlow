// Asks before unsaved changes of a panel are lost (design/06, rule 15). Owner: M3.
import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';

import { ConfirmDialog } from './ConfirmDialog.jsx';

// onDirty(true|false): the form says whether it holds changes. dialog: render it in the page.
export function useUnsavedGuard() {
  const dirty = useRef(false);
  const onDirty = useCallback((value) => {
    dirty.current = value;
  }, []);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty.current &&
      // Never in the way of the login page after a session ended.
      nextLocation.pathname !== '/login' &&
      `${currentLocation.pathname}${currentLocation.search}` !== `${nextLocation.pathname}${nextLocation.search}`,
  );
  useEffect(() => {
    const warn = (event) => dirty.current && event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const dialog = blocker.state === 'blocked' && (
    <ConfirmDialog
      title="Leave without saving?"
      message="Your changes are not saved."
      confirmLabel="Discard changes"
      onCancel={() => blocker.reset()}
      onConfirm={() => {
        dirty.current = false;
        blocker.proceed();
      }}
    />
  );
  return { onDirty, dialog };
}
