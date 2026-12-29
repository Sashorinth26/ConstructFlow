// What the details page of a document does with a step: ask, send it once, and load the
// record again when somebody else was faster. Owner: M3.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { ConfirmDialog } from './ConfirmDialog.jsx';
import { ReasonDialog } from './ReasonDialog.jsx';

// steps: { name: { title, message, label, reason, reasonLabel, done, leave } }.
// send(name, reason, key) does the call. listPath: where a deleted draft leads.
export function useSteps({ steps, send, queryKey, listPath, onSaved }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(null);
  const [saved, setSaved] = useState('');
  // One key for each step a person starts: pressing twice sends the same key.
  const [key, setKey] = useState(() => crypto.randomUUID());
  const busy = useRef(false);
  const reload = () => queryClient.invalidateQueries({ queryKey: [queryKey] });
  const action = useMutation({
    mutationFn: ({ run }) => run(),
    onMutate: () => setSaved(''),
    onSuccess: async (result, { done, leave }) => {
      setKey(crypto.randomUUID());
      onSaved?.();
      if (leave) {
        queryClient.removeQueries({ queryKey: [queryKey] });
        navigate(listPath);
        return;
      }
      await reload();
      setSaved(done);
    },
    onError: (error) => {
      // Waited for, so that the buttons stay blocked until the new record is there.
      if (['OLD_VERSION', 'WRONG_STATUS'].includes(error.code)) return reload();
    },
    onSettled: () => {
      busy.current = false;
      setAsking(null);
    },
  });
  const run = (work) => {
    if (busy.current) return;
    busy.current = true;
    action.mutate(work);
  };
  const confirm = (reason) => {
    const { done, leave } = steps[asking];
    run({ run: () => send(asking, reason, key), done, leave });
  };
  const step = asking && steps[asking];
  const dialog =
    step &&
    (step.reason ? (
      <ReasonDialog title={step.title} message={step.message} confirmLabel={step.label} label={step.reasonLabel} busy={action.isPending} onCancel={() => setAsking(null)} onConfirm={confirm} />
    ) : (
      <ConfirmDialog title={step.title} message={step.message} confirmLabel={step.label} busy={action.isPending} onCancel={() => setAsking(null)} onConfirm={() => confirm()} />
    ));
  const clear = () => {
    setSaved('');
    action.reset();
  };
  return { ask: setAsking, run, dialog, saved, error: action.error, busy: action.isPending, clear };
}
