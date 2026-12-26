// A list with a side panel, for simple records (design "new 13", D55 S6). Owner: M3.
// The address keeps the ID (?id=...), so a link opens the record. Closing with unsaved
// changes asks first. The server decides everything; this only hides what would be refused.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker, useSearchParams } from 'react-router';

import { Alert } from './Alert.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { DataTable } from './DataTable.jsx';
import { FilterBar } from './FilterBar.jsx';
import { HistoryList } from './HistoryList.jsx';
import { PageHeader } from './PageHeader.jsx';
import { Pagination } from './Pagination.jsx';
import { ReasonDialog } from './ReasonDialog.jsx';
import { SidePanel } from './SidePanel.jsx';
import { EmptyState, ErrorState, LoadingState } from './states.jsx';
import { card, primaryButton, secondaryButton } from './styles.js';

const PAGE_SIZE = 25;

// api: { list(params), get(id), create(input), update(id, input), deactivate(id, reason), activate(id) }
// Form({ record, error, saving, onSave, onDirty }) shows the inputs; record is null for a new one.
export function RecordListPage({
  title,
  description,
  noun,
  queryKey,
  api,
  columns,
  filters,
  canManage,
  Form,
  canSwitch = () => true,
  extraActions,
}) {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const openId = params.get('id');
  const [values, setValues] = useState({ search: '' });
  const [page, setPage] = useState(1);

  const list = useQuery({
    queryKey: [queryKey, 'list', values, page],
    queryFn: () => api.list({ ...values, page, pageSize: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  });

  // Unsaved changes in the panel.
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

  const open = (id) => setParams(id ? { id } : {});

  return (
    <>
      <PageHeader title={title} description={description} />
      {canManage && (
        <p className="mb-4">
          <button type="button" className={primaryButton} onClick={() => open('new')}>
            Add {noun}
          </button>
        </p>
      )}
      <div className={`grid gap-4 ${openId ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        {/* On a phone the open panel takes the whole screen. */}
        <section className={`${card} min-w-0 self-start ${openId ? 'max-lg:hidden' : ''}`} aria-label={title}>
          <FilterBar
            searchLabel="Search"
            filters={filters}
            values={values}
            onChange={(next) => {
              setValues(next);
              setPage(1);
            }}
          />
          {list.isPending && <LoadingState />}
          {list.error && <ErrorState error={list.error} onRetry={list.refetch} />}
          {list.data?.total === 0 && (
            <EmptyState
              message={
                Object.values(values).some(Boolean)
                  ? `No ${noun} matches. Change the search or the filters.`
                  : `There is no ${noun} yet.`
              }
            />
          )}
          {list.data?.total > 0 && (
            <>
              <DataTable
                caption={title}
                columns={columns}
                rows={list.data.items}
                selectedId={openId}
                onOpen={(row) => open(row.id)}
              />
              <Pagination page={page} pageSize={PAGE_SIZE} total={list.data.total} onPage={setPage} />
            </>
          )}
        </section>
        {openId && (
          <Panel
            key={openId}
            id={openId}
            {...{ noun, queryKey, api, columns, canManage, Form, canSwitch, extraActions, onDirty, open }}
            onChanged={() => queryClient.invalidateQueries({ queryKey: [queryKey] })}
          />
        )}
      </div>
      {blocker.state === 'blocked' && (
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
      )}
    </>
  );
}

function Panel({ id, noun, queryKey, api, columns, canManage, Form, canSwitch, extraActions, onDirty, open, onChanged }) {
  const isNew = id === 'new';
  const [saved, setSaved] = useState(false);
  const [asking, setAsking] = useState(false);
  const detail = useQuery({ queryKey: [queryKey, 'detail', id], queryFn: () => api.get(id), enabled: !isNew });
  const record = isNew ? null : detail.data;

  // A panel that closes leaves nothing unsaved behind.
  useEffect(() => () => onDirty(false), [onDirty]);

  const save = useMutation({
    mutationFn: (input) => (isNew ? api.create(input) : api.update(id, input)),
    onMutate: () => setSaved(false),
    onSuccess: async (result) => {
      onDirty(false);
      await onChanged();
      if (isNew) open(result.id);
      else setSaved(true);
    },
    // Somebody else was faster: load what is there now (design/06, rule 16).
    onError: (error) => {
      if (['OLD_VERSION', 'WRONG_STATUS'].includes(error.code)) {
        onDirty(false);
        onChanged();
      }
    },
  });
  const toggle = useMutation({
    mutationFn: (reason) => (record.active ? api.deactivate(id, reason) : api.activate(id)),
    onMutate: () => setSaved(false),
    onSettled: () => {
      setAsking(false);
      onChanged();
    },
  });

  const title = isNew ? `New ${noun}` : (record?.name ?? noun);
  const failed = save.error ?? toggle.error;
  // Field errors are shown next to their inputs by the form.
  const general = failed && !failed.fieldErrors?.length;

  return (
    <SidePanel title={title} onClose={() => open(null)}>
      {!isNew && detail.isPending && <LoadingState />}
      {detail.error && <ErrorState error={detail.error} onRetry={detail.refetch} />}
      <div className="mb-3 space-y-2 empty:hidden">
        {saved && <Alert tone="positive">Saved.</Alert>}
        {general && <ErrorState error={failed} />}
      </div>
      {(isNew || record) && canManage && (
        <Form
          // A new version from the server starts the form again with its values.
          key={record ? `${record.id}:${record.version}` : 'new'}
          record={record}
          error={save.error}
          saving={save.isPending}
          onSave={(input) => save.mutate(input)}
          onDirty={onDirty}
        />
      )}
      {record && !canManage && (
        <dl className="space-y-2">
          {columns.map((column) => (
            <div key={column.key}>
              <dt className="text-sm text-muted">{column.label}</dt>
              <dd className="break-words">{column.render ? column.render(record) : record[column.key]}</dd>
            </div>
          ))}
        </dl>
      )}
      {record && canManage && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canSwitch(record) && (
            <button
              type="button"
              className={secondaryButton}
              disabled={toggle.isPending}
              onClick={() => (record.active ? setAsking(true) : toggle.mutate())}
            >
              {record.active ? 'Deactivate' : 'Activate'}
            </button>
          )}
          {extraActions?.(record, onChanged)}
        </div>
      )}
      {record?.history && <HistoryList history={record.history} />}
      {asking && (
        <ReasonDialog
          title={`Deactivate ${record.name}?`}
          message={`It can no longer be used for new work. Its history stays.`}
          confirmLabel="Deactivate"
          busy={toggle.isPending}
          onCancel={() => setAsking(false)}
          onConfirm={(reason) => toggle.mutate(reason)}
        />
      )}
    </SidePanel>
  );
}
