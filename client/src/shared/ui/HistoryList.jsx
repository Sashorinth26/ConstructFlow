// Who changed a record and when (D87), at the bottom of its panel. Owner: M3.
import { dateTime } from '../format/dates.js';

const ACTIONS = {
  create: 'Created',
  createFirstAdministrator: 'Created at setup',
  update: 'Edited',
  deactivate: 'Deactivated',
  activate: 'Activated',
  resetPassword: 'Temporary password given',
};
const FIELDS = { warehouseIds: 'warehouses', projectIds: 'projects', siteIds: 'sites', mustChangePassword: 'password' };

export function HistoryList({ history }) {
  return (
    <div className="mt-5 border-t border-line pt-3">
      <h3 className="mb-2 font-bold">History</h3>
      <ul className="space-y-2 text-sm">
        {history.map((entry, index) => (
          <li key={index}>
            <span className="font-semibold">{ACTIONS[entry.action] ?? entry.action}</span> by {entry.by}
            <span className="block text-muted">{dateTime(entry.time)}</span>
            {entry.action === 'update' && entry.changed.length > 0 && (
              <span className="block text-muted">
                Changed: {entry.changed.map((name) => FIELDS[name] ?? name).join(', ')}
              </span>
            )}
            {entry.reason && <span className="block break-words">Reason: {entry.reason}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
