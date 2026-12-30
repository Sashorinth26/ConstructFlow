// Who changed a record and when (D87), at the bottom of its panel. Owner: M3.
import { dateTime } from '../format/dates.js';

const ACTIONS = {
  create: 'Created',
  createFirstAdministrator: 'Created at setup',
  update: 'Edited',
  deactivate: 'Deactivated',
  activate: 'Activated',
  resetPassword: 'Temporary password given',
  hold: 'Put on hold',
  complete: 'Completed',
  close: 'Closed',
  openForCorrection: 'Opened for correction',
  opening: 'Opening stock posted',
  levels: 'Levels changed',
  reverseOpening: 'Opening stock reversed',
  submit: 'Submitted',
  approve: 'Approved',
  reject: 'Returned',
  cancel: 'Cancelled',
  send: 'Marked as sent',
  setWeights: 'Weights changed',
  record: 'Recorded',
  withdraw: 'Withdrawn',
  select: 'Selected',
  notSelected: 'Not selected: another offer was chosen',
  issue: 'Issued',
  closeShort: 'Closed short',
  closeIssuedLines: 'Lines closed short',
  closeReceivingLines: 'Lines closed short',
  release: 'Lines released',
  releaseRest: 'Lines released',
  post: 'Posted',
  reverse: 'Reversed',
  dispatch: 'Dispatched',
  reserve: 'Free stock reserved',
  confirm: 'Delivery confirmed',
  confirmFound: 'Marked as found',
  authorizeLoss: 'Loss authorized',
  returnToStock: 'Returned to stock',
  reverseLoss: 'Loss reversed',
  reverseLossToOpen: 'Loss reversed',
};
const FIELDS = { warehouseIds: 'warehouses', projectIds: 'projects', siteIds: 'sites', mustChangePassword: 'password', categories: 'amounts' };

// ownCard: the list is a card by itself, so it needs no line above it.
export function HistoryList({ history, ownCard }) {
  return (
    <div className={ownCard ? '' : 'mt-5 border-t border-line pt-3'}>
      <h3 className="mb-2 font-bold">History</h3>
      <ul className="space-y-2 text-sm">
        {history.map((entry, index) => (
          <li key={index}>
            <span className="font-semibold">{ACTIONS[entry.action] ?? entry.action}</span> by {entry.by}
            {entry.on && <span className="block text-muted break-words">Site {entry.on}</span>}
            <span className="block text-muted">{dateTime(entry.time)}</span>
            {entry.action === 'update' && entry.changed.length > 0 && (
              <span className="block text-muted">
                Changed: {entry.changed.map((name) => FIELDS[name] ?? name).join(', ')}
              </span>
            )}
            {entry.reason && <span className="block break-words">Reason: {entry.reason}</span>}
            {entry.reasonHidden && <span className="block text-muted">Reason given. You may not see its text.</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
