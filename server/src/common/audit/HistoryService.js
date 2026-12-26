// The history of one record, for its details page (D87). Owner: M1.
// Who did what and when, from the audit log. Only what succeeded; names, never emails.
import { userModel } from '../auth/user.model.js';
import { auditModel } from './AuditService.js';

const NOT_SHOWN = new Set(['version', 'id']);

function changedFields({ before, after } = {}) {
  if (!before || !after) return [];
  return Object.keys(after).filter(
    (name) => !NOT_SHOWN.has(name) && JSON.stringify(after[name]) !== JSON.stringify(before[name]),
  );
}

export class HistoryService {
  #entries;
  #users;

  constructor(connection) {
    this.#entries = auditModel(connection);
    this.#users = userModel(connection);
  }

  // Newest first, at most 50.
  async of(recordType, recordId) {
    const entries = await this.#entries
      .find({ recordType, recordId, result: 'SUCCESS', action: new RegExp(`^${recordType}\\.`) })
      .sort({ time: -1, _id: -1 })
      .limit(50)
      .lean();
    const users = await this.#users
      .find({ _id: { $in: entries.map((entry) => entry.userId) } })
      .select('name')
      .lean();
    const names = new Map(users.map((user) => [String(user._id), user.name]));
    return entries.map((entry) => ({
      time: entry.time,
      action: entry.action.slice(recordType.length + 1),
      by: names.get(String(entry.userId)) ?? 'Unknown user',
      reason: entry.reason,
      changed: changedFields(entry.changes),
    }));
  }
}
