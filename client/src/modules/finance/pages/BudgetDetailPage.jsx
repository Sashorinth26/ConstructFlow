// One budget (design "new 11"). Revisions and override requests are not built. The
// buttons only hide what the server would refuse. Owner: M4.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { can } from '@constructflow/shared/src/roles.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { rupees } from '../../../shared/format/money.js';
import { Alert } from '../../../shared/ui/Alert.jsx';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { ReasonDialog } from '../../../shared/ui/ReasonDialog.jsx';
import { SidePanel } from '../../../shared/ui/SidePanel.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { budgetApi } from '../api/budgetApi.js';
import { BudgetStatus } from '../components/badges.jsx';
import { BudgetForm } from '../components/BudgetForm.jsx';

// The question of each step, and whether it needs a reason.
const STEPS = {
  submit: { title: 'Submit this budget?', message: 'A finance manager decides. It cannot be edited while it waits.', label: 'Submit' },
  approve: { title: 'Approve this budget?', message: 'An approved budget cannot be edited or cancelled. Budget revisions are not built yet.', label: 'Approve' },
  reject: { title: 'Return this budget?', message: 'It goes back to draft, with your reason.', label: 'Return', reason: true },
  cancel: { title: 'Cancel this budget?', message: 'It stays visible. The project can then get a new budget.', label: 'Cancel budget', reason: true },
  remove: { title: 'Delete this draft?', message: 'It was never submitted, so it is removed.', label: 'Delete' },
};

export function BudgetDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { onDirty, dialog } = useUnsavedGuard();
  const [asking, setAsking] = useState(null);
  const [saved, setSaved] = useState('');
  const detail = useQuery({ queryKey: ['budgets', 'detail', id], queryFn: () => budgetApi.get(id) });
  const reload = () => queryClient.invalidateQueries({ queryKey: ['budgets'] });
  const action = useMutation({
    mutationFn: ({ run }) => run(),
    onMutate: () => setSaved(''),
    onSuccess: async (result, { done, leave }) => {
      onDirty(false);
      if (leave) {
        queryClient.removeQueries({ queryKey: ['budgets'] });
        navigate('/budgets');
        return;
      }
      await reload();
      setParams({});
      setSaved(done);
    },
    onError: (error) => {
      if (['OLD_VERSION', 'WRONG_STATUS'].includes(error.code)) {
        onDirty(false);
        // Waited for, so that the buttons stay blocked until the new amounts are there.
        return reload();
      }
    },
    onSettled: () => setAsking(null),
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const budget = detail.data;
  const draft = budget.status === 'DRAFT';
  const waiting = budget.status === 'SUBMITTED';
  const prepare = can(user.roles, 'finance.budget.prepare');
  const decide = can(user.roles, 'finance.budget.approve');
  const editing = draft && prepare && params.get('panel') === 'edit';
  const failed = action.error;
  const show = (next) => {
    setSaved('');
    action.reset();
    setParams(next);
  };
  const run = (step, reason) => {
    if (step === 'remove') {
      return action.mutate({ run: () => budgetApi.remove(id, budget.version), leave: true });
    }
    const done = { submit: 'Submitted.', approve: 'Approved.', reject: 'Returned.', cancel: 'Cancelled.' }[step];
    return action.mutate({ run: () => budgetApi.change(id, step, budget.version, reason), done });
  };
  const button = (step, label, style = secondaryButton) => (
    <button type="button" className={style} disabled={action.isPending} onClick={() => setAsking(step)}>
      {label}
    </button>
  );

  return (
    <>
      <p className="mb-2">
        <Link to="/budgets" className="font-semibold text-positive underline">
          Back to budgets
        </Link>
      </p>
      <PageHeader title={`Budget of ${budget.project.name}`} description={budget.project.code} />
      <div className="mb-4 flex flex-wrap gap-2">
        {draft && prepare && (
          <>
            {button('submit', 'Submit', primaryButton)}
            <button type="button" className={secondaryButton} onClick={() => show({ panel: 'edit' })}>
              Edit amounts
            </button>
            {button('cancel', 'Cancel budget')}
            {budget.submissionCount === 0 && button('remove', 'Delete draft')}
          </>
        )}
        {waiting && decide && (
          <>
            {!budget.youWorkedOnIt && button('approve', 'Approve', primaryButton)}
            {button('reject', 'Return')}
          </>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {waiting && decide && budget.youWorkedOnIt && (
          <Alert tone="warning">You worked on this budget, so another finance manager must approve it.</Alert>
        )}
        {budget.returned && <Alert tone="warning">Returned: {budget.returned.reason}</Alert>}
        {saved && <Alert tone="positive">{saved}</Alert>}
        {failed?.code === 'OLD_VERSION' && !editing && (
          <Alert tone="warning">
            This budget changed after you opened it. Nothing was done. Check the amounts again, then decide.
          </Alert>
        )}
        {failed && failed.code !== 'OLD_VERSION' && !editing && <ErrorState error={failed} />}
      </div>
      <div className={`grid gap-4 ${editing ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <div className={`min-w-0 space-y-4 ${editing ? 'max-lg:hidden' : ''}`}>
          <section className={card} aria-label="Position">
            <dl className="grid gap-3 sm:grid-cols-5">
              {[
                ['Status', <BudgetStatus key="status" status={budget.status} />],
                ['Total', rupees(budget.total)],
                ...['Committed', 'Used', 'Available'].map((label) => [
                  label,
                  budget.position ? rupees(budget.position[label.toLowerCase()]) : 'Not shown',
                ]),
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="break-words font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-muted">
              Shown for an approved budget, to people who may see costs. Committed is what approved site requests still
              expect to cost; Used includes it.
            </p>
          </section>
          <section className={card} aria-label="Categories">
            <h2 className="mb-2 font-bold">Categories</h2>
            {budget.categories.length === 0 && <p className="text-muted">No category has an amount yet.</p>}
            <dl className="divide-y divide-line">
              {budget.categories.map((line) => (
                <div key={line.category} className="flex justify-between gap-4 py-2">
                  <dt>{MATERIAL_CATEGORIES[line.category]}</dt>
                  <dd>{rupees(line.amount)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={card}>
            <HistoryList history={budget.history} ownCard />
          </section>
        </div>
        {editing && (
          <SidePanel title="Edit amounts" onClose={() => show({})}>
            <BudgetForm
              key={budget.version}
              record={budget}
              error={failed}
              saving={action.isPending}
              onDirty={onDirty}
              onSave={(input) => action.mutate({ run: () => budgetApi.update(id, input), done: 'Saved.' })}
            />
          </SidePanel>
        )}
      </div>
      {asking && STEPS[asking].reason && (
        <ReasonDialog
          title={STEPS[asking].title}
          message={STEPS[asking].message}
          confirmLabel={STEPS[asking].label}
          busy={action.isPending}
          onCancel={() => setAsking(null)}
          onConfirm={(reason) => run(asking, reason)}
        />
      )}
      {asking && !STEPS[asking].reason && (
        <ConfirmDialog
          title={STEPS[asking].title}
          message={STEPS[asking].message}
          confirmLabel={STEPS[asking].label}
          busy={action.isPending}
          onCancel={() => setAsking(null)}
          onConfirm={() => run(asking)}
        />
      )}
      {dialog}
    </>
  );
}
