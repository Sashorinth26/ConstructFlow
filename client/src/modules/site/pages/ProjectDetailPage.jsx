// One project with its sites and phases (design "new 1"). Owner: M3.
// Buttons only hide what the server would refuse.
import { can } from '@constructflow/shared/src/roles.js';
import { PROJECT_CHANGES, PROJECT_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router';

import { day } from '../../../shared/format/dates.js';
import { Alert } from '../../../shared/ui/Alert.jsx';
import { DataTable } from '../../../shared/ui/DataTable.jsx';
import { HistoryList } from '../../../shared/ui/HistoryList.jsx';
import { PageHeader } from '../../../shared/ui/PageHeader.jsx';
import { ReasonDialog } from '../../../shared/ui/ReasonDialog.jsx';
import { SidePanel } from '../../../shared/ui/SidePanel.jsx';
import { ErrorState, LoadingState } from '../../../shared/ui/states.jsx';
import { card, primaryButton, secondaryButton } from '../../../shared/ui/styles.js';
import { useUnsavedGuard } from '../../../shared/ui/useUnsavedGuard.jsx';
import { projectApi } from '../api/projectApi.js';
import { PhaseStatus, ProjectStatus, SiteStatus } from '../components/badges.jsx';
import { ProjectForm } from '../components/ProjectForm.jsx';
import { SiteForm } from '../components/SiteForm.jsx';

const STATUS_BUTTONS = { ACTIVE: 'Set to active', ON_HOLD: 'Put on hold', COMPLETED: 'Complete project' };

// What closing a site does, and what it does not check yet (D97).
const CLOSE_MESSAGE =
  'Nothing more can be recorded for this site. Material on the site, unfinished requests, deliveries, missing quantities and returns are NOT checked yet.';

const activePhases = (site) => site.phases.filter((phase) => phase.status === 'IN_PROGRESS');
const columns = [
  { key: 'name', label: 'Site' },
  { key: 'code', label: 'Code' },
  { key: 'address', label: 'Address' },
  { key: 'phase', label: 'Active phase', render: (site) => activePhases(site).map((p) => p.name).join(', ') || 'None' },
  {
    key: 'progress',
    label: 'Progress',
    render: (site) => activePhases(site).map((p) => `${p.progress}%`).join(', ') || 'N/A',
  },
  { key: 'status', label: 'Status', render: (site) => <SiteStatus status={site.status} /> },
];

function Facts({ items }) {
  return (
    <dl className="space-y-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProjectDetailPage() {
  const user = useOutletContext();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { onDirty, dialog } = useUnsavedGuard();
  const [asking, setAsking] = useState(null);
  const [saved, setSaved] = useState(false);

  const project = useQuery({ queryKey: ['projects', 'detail', id], queryFn: () => projectApi.get(id) });
  const reload = () => queryClient.invalidateQueries({ queryKey: ['projects'] });
  const show = (next) => {
    setSaved(false);
    action.reset();
    setParams(next);
  };

  // Every change of this page runs here: "run" does it, "then" says what comes after.
  const action = useMutation({
    mutationFn: ({ run }) => run(),
    onMutate: () => setSaved(false),
    onSuccess: async (result, { then }) => {
      onDirty(false);
      setAsking(null);
      await reload();
      setSaved(true);
      then?.(result);
    },
    onError: (error) => {
      setAsking(null);
      // Somebody else was faster: load what is there now (design/06, rule 16).
      if (['OLD_VERSION', 'WRONG_STATUS'].includes(error.code)) {
        onDirty(false);
        reload();
      }
    },
  });

  if (project.isPending) return <LoadingState />;
  if (project.error) return <ErrorState error={project.error} onRetry={project.refetch} />;
  const data = project.data;
  const manage = can(user.roles, 'site.project.manage');
  const open = data.status !== 'COMPLETED';
  const panel = params.get('panel');
  const site = data.sites.find((entry) => entry.id === params.get('site'));
  const editable = manage && open && site?.status === 'ACTIVE';
  const failed = action.error;
  const general = failed && !failed.fieldErrors?.length;

  return (
    <>
      <p className="mb-2">
        <Link to="/projects" className="font-semibold text-positive underline">
          Back to projects
        </Link>
      </p>
      <PageHeader title={data.name} description={`${data.code}. ${data.clientName}.`} />
      {manage && (
        <div className="mb-4 flex flex-wrap gap-2">
          {open && (
            <>
              <button type="button" className={secondaryButton} onClick={() => show({ panel: 'edit' })}>
                Edit project
              </button>
              <button type="button" className={primaryButton} onClick={() => show({ panel: 'site' })}>
                Add site
              </button>
            </>
          )}
          {PROJECT_CHANGES[data.status].map((status) => (
            <button
              key={status}
              type="button"
              className={secondaryButton}
              onClick={() =>
                setAsking({
                  title: `${STATUS_BUTTONS[status]}?`,
                  message: `The project changes to "${PROJECT_STATUSES[status]}".`,
                  confirmLabel: STATUS_BUTTONS[status],
                  run: (reason) => () => projectApi.changeStatus(id, status, reason),
                })
              }
            >
              {STATUS_BUTTONS[status]}
            </button>
          ))}
        </div>
      )}
      <div className="mb-4 space-y-2 empty:hidden">
        {saved && <Alert tone="positive">Saved.</Alert>}
        {general && <ErrorState error={failed} />}
      </div>

      <div className={`grid gap-4 ${panel || site ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <div className={`min-w-0 space-y-4 ${panel || site ? 'max-lg:hidden' : ''}`}>
          <section className={`${card} grid gap-4 sm:grid-cols-2 xl:grid-cols-4`} aria-label="Project facts">
            <Facts items={[['Status', <ProjectStatus key="s" status={data.status} />]]} />
            <Facts items={[['Location', data.location]]} />
            <Facts items={[['Start date', day(data.startDate)]]} />
            <Facts items={[['End date', day(data.endDate)]]} />
          </section>
          <section className={card} aria-labelledby="sites">
            <h2 id="sites" className="text-lg font-bold">
              Sites
            </h2>
            <p className="mb-3 text-muted">
              Stock, use and staff access belong to a site. The budget belongs to the whole project.
            </p>
            <DataTable
              caption="Sites"
              columns={columns}
              rows={data.sites}
              selectedId={site?.id}
              onOpen={(row) => show({ site: row.id })}
            />
          </section>
          <section className={card}>
            <HistoryList history={data.history} ownCard />
          </section>
        </div>

        {panel === 'edit' && manage && open && (
          <SidePanel key="edit" title="Edit project" onClose={() => show({})}>
            <ProjectForm
              key={data.version}
              record={data}
              error={failed}
              saving={action.isPending}
              onDirty={onDirty}
              onSave={(input) => action.mutate({ run: () => projectApi.update(id, input) })}
            />
          </SidePanel>
        )}
        {panel === 'site' && manage && open && (
          <SidePanel key="new-site" title="New site" onClose={() => show({})}>
            <SiteForm
              record={null}
              error={failed}
              saving={action.isPending}
              onDirty={onDirty}
              onSave={(input) =>
                action.mutate({
                  run: () => projectApi.addSite(id, input),
                  then: (made) => setParams({ site: made.id }),
                })
              }
            />
          </SidePanel>
        )}
        {site && (
          <SidePanel key={site.id} title={`${site.code} ${site.name}`} onClose={() => show({})}>
            <p className="mb-3">
              <SiteStatus status={site.status} />
            </p>
            {editable ? (
              <SiteForm
                key={site.version}
                record={site}
                error={failed}
                saving={action.isPending}
                onDirty={onDirty}
                onSave={(input) => action.mutate({ run: () => projectApi.updateSite(site.id, input) })}
              />
            ) : (
              <>
                <Facts items={[['Address', site.address]]} />
                <h3 className="mt-3 font-bold">Phases</h3>
                {site.phases.length === 0 && <p className="text-muted">No phase yet.</p>}
                <ul className="divide-y divide-line">
                  {site.phases.map((phase) => (
                    <li key={phase.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="break-words">{phase.name}</span>
                      <span className="flex items-center gap-2">
                        {phase.progress}% <PhaseStatus status={phase.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {manage && site.status !== 'CLOSED' && (
              <button
                type="button"
                className={`${secondaryButton} mt-4`}
                onClick={() =>
                  setAsking({
                    title: `Close ${site.name}?`,
                    message: CLOSE_MESSAGE,
                    confirmLabel: 'Close site',
                    run: (reason) => () => projectApi.closeSite(site.id, reason),
                  })
                }
              >
                Close site
              </button>
            )}
            {manage && open && site.status === 'CLOSED' && (
              <button
                type="button"
                className={`${secondaryButton} mt-4`}
                onClick={() =>
                  setAsking({
                    title: `Open ${site.name} for correction?`,
                    message: 'Only wrong entries can be corrected. New requests stay blocked. Close it again afterwards.',
                    confirmLabel: 'Open for correction',
                    run: (reason) => () => projectApi.openSite(site.id, reason),
                  })
                }
              >
                Open for correction
              </button>
            )}
          </SidePanel>
        )}
      </div>

      {asking && (
        <ReasonDialog
          title={asking.title}
          message={asking.message}
          confirmLabel={asking.confirmLabel}
          busy={action.isPending}
          onCancel={() => setAsking(null)}
          onConfirm={(reason) => action.mutate({ run: asking.run(reason) })}
        />
      )}
      {dialog}
    </>
  );
}
