// Material plans (M3.2; design/06): the list, a new plan and one plan. The buttons only
// hide what the server would refuse. Owner: M3.
import { can } from '@constructflow/shared/src/roles.js';
import { PLAN_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { RecordListPage } from '../../../shared/ui/RecordListPage.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { planApi } from '../api/documentApi.js';
import { PlanStatus } from '../components/badges.jsx';
import { PlanForm } from '../components/DocumentForms.jsx';
import { useSteps } from '../../../shared/ui/useSteps.jsx';

const columns = [
  { key: 'number', label: 'Plan' },
  { key: 'project', label: 'Project', render: (plan) => plan.site.projectName },
  { key: 'site', label: 'Site', render: (plan) => plan.site.name },
  { key: 'status', label: 'Status', render: (plan) => <PlanStatus status={plan.status} /> },
];
const filters = [{ name: 'status', label: 'Status', options: Object.entries(PLAN_STATUSES) }];
const back = (
  <p className="mb-2">
    <Link to="/material-plans" className="font-semibold text-positive underline">
      Back to material plans
    </Link>
  </p>
);

export function PlanListPage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  return (
    <RecordListPage
      title="Material plans"
      description="How much material each site may ask for."
      noun="plan"
      queryKey="material-plans"
      api={planApi}
      columns={columns}
      filters={filters}
      searchLabel={null}
      canManage={can(user.roles, 'site.plan.prepare')}
      newPath="/material-plans/new"
      onOpenRow={(plan) => navigate(`/material-plans/${plan.id}`)}
    />
  );
}

export function PlanNewPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { onDirty, dialog } = useUnsavedGuard();
  const save = useMutation({
    mutationFn: planApi.create,
    onSuccess: async (made) => {
      onDirty(false);
      await queryClient.invalidateQueries({ queryKey: ['material-plans'] });
      navigate(`/material-plans/${made.id}`);
    },
  });
  return (
    <>
      {back}
      <PageHeader title="New material plan" />
      <PlanForm error={save.error} saving={save.isPending} onDirty={onDirty} onSave={(input) => save.mutate(input)} />
      {dialog}
    </>
  );
}

const STEPS = {
  submit: { title: 'Submit this plan?', message: 'A project manager decides. It cannot be edited while it waits.', label: 'Submit', done: 'Submitted.' },
  approve: { title: 'Approve this plan?', message: 'Site requests can then use it. An approved plan cannot be edited; revisions are not built yet.', label: 'Approve', done: 'Approved.' },
  reject: { title: 'Return this plan?', message: 'It goes back to draft, with your reason.', label: 'Return', reason: true, done: 'Returned.' },
  cancel: { title: 'Cancel this plan?', message: 'It stays visible and cannot be used.', label: 'Cancel plan', reason: true, done: 'Cancelled.' },
  remove: { title: 'Delete this draft?', message: 'It was never submitted, so it is removed.', label: 'Delete', leave: true },
};

export function PlanDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { onDirty, dialog: unsaved } = useUnsavedGuard();
  const detail = useQuery({ queryKey: ['material-plans', 'detail', id], queryFn: () => planApi.get(id) });
  const version = detail.data?.version;
  const steps = useSteps({
    steps: STEPS,
    queryKey: 'material-plans',
    listPath: '/material-plans',
    onSaved: () => {
      onDirty(false);
      setParams({});
    },
    send: (name, reason) =>
      name === 'remove' ? planApi.remove(id, version) : planApi.step(id, name, { version, reason }),
  });

  if (detail.isPending) return <LoadingState />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={detail.refetch} />;
  const plan = detail.data;
  const draft = plan.status === 'DRAFT';
  const waiting = plan.status === 'SUBMITTED';
  const prepare = can(user.roles, 'site.plan.prepare');
  const decide = can(user.roles, 'site.plan.approve');
  const editing = draft && prepare && params.get('panel') === 'edit';
  const button = (name, label, style = secondaryButton) => (
    <button type="button" className={style} disabled={steps.busy} onClick={() => steps.ask(name)}>
      {label}
    </button>
  );
  const amount = (key) => (line) => `${line[key]} ${line.material.unit}`;

  return (
    <>
      {back}
      <PageHeader title={`Material plan ${plan.number}`} description={`${plan.site.name}, ${plan.site.projectName}`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <PlanStatus status={plan.status} />
        {draft && prepare && !editing && (
          <>
            {button('submit', 'Submit', primaryButton)}
            <button type="button" className={secondaryButton} onClick={() => { steps.clear(); setParams({ panel: 'edit' }); }}>
              Edit lines
            </button>
            {button('cancel', 'Cancel plan')}
            {plan.submissionCount === 0 && button('remove', 'Delete draft')}
          </>
        )}
        {waiting && decide && (
          <>
            {!plan.youWorkedOnIt && button('approve', 'Approve', primaryButton)}
            {button('reject', 'Return')}
          </>
        )}
      </div>
      <div className="mb-4 space-y-2 empty:hidden">
        {waiting && decide && plan.youWorkedOnIt && (
          <Alert tone="warning">You worked on this plan, so another project manager must approve it.</Alert>
        )}
        {plan.returned && <Alert tone="warning">Returned: {plan.returned.reason}</Alert>}
        {steps.saved && <Alert tone="positive">{steps.saved}</Alert>}
        {steps.error && !editing && <ErrorState error={steps.error} />}
      </div>
      {editing ? (
        <div className="space-y-3">
          <button type="button" className={secondaryButton} onClick={() => setParams({})}>
            Stop editing
          </button>
          <PlanForm
            key={plan.version}
            record={plan}
            error={steps.error}
            saving={steps.busy}
            onDirty={onDirty}
            onSave={(input) => steps.run({ run: () => planApi.update(id, input), done: 'Saved.' })}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <section className={card} aria-label="Lines">
            <DataTable
              caption="Lines"
              rows={plan.lines}
              columns={[
                { key: 'material', label: 'Material', render: (line) => line.material.name },
                { key: 'phaseName', label: 'Phase' },
                { key: 'quantity', label: 'Planned', numeric: true, render: amount('quantity') },
                { key: 'requested', label: 'Requested', numeric: true, render: amount('requested') },
                { key: 'free', label: 'Left', numeric: true, render: amount('free') },
                { key: 'wasteLimit', label: 'Waste limit', numeric: true, render: (line) => `${line.wasteLimit}%` },
              ]}
            />
          </section>
          <section className={card}>
            <HistoryList history={plan.history} ownCard />
          </section>
        </div>
      )}
      {steps.dialog}
      {unsaved}
    </>
  );
}
