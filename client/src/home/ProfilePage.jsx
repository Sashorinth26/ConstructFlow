// My account and my active logins. Owner: M3.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useOutletContext } from 'react-router';

import { endSession, listSessions } from '../auth/authApi.js';
import { dateTime } from '../shared/format/dates.js';
import { deviceName } from '../shared/format/deviceName.js';
import { PageHeader } from '../shared/ui/PageHeader.jsx';
import { EmptyState, ErrorState, LoadingState } from '../shared/ui/states.jsx';
import { card, secondaryButton } from '../shared/ui/styles.js';

const SESSIONS = ['sessions'];

export function ProfilePage() {
  const user = useOutletContext();
  const queryClient = useQueryClient();
  const sessions = useQuery({ queryKey: SESSIONS, queryFn: listSessions });
  const end = useMutation({
    mutationFn: endSession,
    // Also after an error: the list on screen may be out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: SESSIONS }),
  });

  return (
    <>
      <PageHeader title="My profile" description={`${user.name}, ${user.email}`} />
      <p className="mb-5">
        <Link to="/change-password" className={secondaryButton}>
          Change password
        </Link>
      </p>
      <section className={card} aria-labelledby="sessions">
        <h2 id="sessions" className="text-lg font-bold">
          My active logins
        </h2>
        <p className="mb-3 text-muted">Log out a device you no longer use or do not know.</p>
        {end.error && <ErrorState error={end.error} />}
        {sessions.isPending && <LoadingState />}
        {sessions.error && <ErrorState error={sessions.error} onRetry={sessions.refetch} />}
        {sessions.data?.length === 0 && <EmptyState message="No active logins." />}
        <ul className="divide-y divide-line">
          {sessions.data?.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-semibold break-words">{deviceName(session.device)}</p>
                <p className="text-sm text-muted">Last used {dateTime(session.lastUsedAt)}</p>
              </div>
              {session.current ? (
                <span className="rounded-md bg-positive-soft px-3 py-1 text-sm font-semibold text-positive">
                  This device
                </span>
              ) : (
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={end.isPending}
                  onClick={() => end.mutate(session.id)}
                  aria-label={`Log out the login last used ${dateTime(session.lastUsedAt)}`}
                >
                  Log out
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
