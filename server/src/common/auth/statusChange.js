// The general part of submit, approve, reject, cancel and the like (D55 S7). Owner: M1.
//
// It checks permission, place, status, "different person" and reason, saves the submitted
// copy and writes the audit entry, all inside the caller's transaction. Everything that
// happens besides the status stays in the module's own action service.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';

import { ConflictError, ForbiddenError, ValidationError } from '../errors/errors.js';
import { PLACE_KINDS } from './ScopeService.js';

// A submit or a decision must send the version the person was looking at (D112). Actions
// with these names or flags need it; another decision asks for it with "versioned: true".
const DECISIONS = ['submit', 'approve', 'reject', 'cancel'];
const needsVersion = (name, action) =>
  Boolean(DECISIONS.includes(name) || action.submits || action.approves || action.rejects || action.versioned);

// Who worked on a record before. "Another person" means none of these (design/03).
// "editedBy" is a list, for records whose editors may not decide (D108).
const MADE_BY = ['createdBy', 'submittedBy', 'postedBy', 'editedBy'];

function checkDefinition({ recordType, scope, actions }, table) {
  const refuse = (problem) => {
    throw new Error(`statusChange ${recordType}: ${problem}`);
  };
  if (!recordType) refuse('give the record type.');
  const none = typeof scope?.none === 'string' && scope.none.trim().length > 0;
  const placed =
    Array.isArray(scope?.places) &&
    scope.places.length > 0 &&
    scope.places.every((kind) => PLACE_KINDS.includes(kind)) &&
    typeof scope.of === 'function';
  if (!none && !placed) refuse("give a scope rule: noPlace('why'), or places and of.");
  const list = Object.entries(actions ?? {});
  if (list.length === 0) refuse('give its actions.');
  for (const [name, action] of list) {
    if (!Object.hasOwn(table, action.permission ?? '')) refuse(`give "${name}" a known permission.`);
    if (!action.from?.length || !action.to) refuse(`give "${name}" its statuses (from, to).`);
  }
}

// Build it when the server starts, so that a missing rule stops the start.
//   recordType: 'requisition'
//   scope:      noPlace('why'), or { places, of: (record) => ({ warehouse: record.warehouseId }) }
//   actions:    { approve: { permission, from: ['SUBMITTED'], to: 'APPROVED',
//                            otherPerson, reason, submits, rejects, approves, versioned } }
export function statusChange({ audit, scope: scopes }, definition, { table = PERMISSIONS } = {}) {
  checkDefinition(definition, table);
  const { recordType, scope, actions } = definition;

  return Object.freeze({
    // record: a plain object with _id and status, read in this transaction (use .lean()).
    // save(changes, session): writes the changes to the record, in the same session.
    // content: the full copy to keep when the action submits. Default: the record.
    // version: what the person was looking at, for the actions that need it.
    // Gives back the changes. Throws ForbiddenError (NOT_ALLOWED, SAME_PERSON),
    // NotFoundError (another place), ConflictError (WRONG_STATUS, OLD_VERSION),
    // ValidationError (no reason, no version).
    async apply({ action: name, actor, record, version, reason, content, requestId, session, save }) {
      if (!session?.inTransaction()) throw new Error('statusChange needs the session of an open transaction.');
      if (!Object.hasOwn(actions, name)) throw new Error(`${recordType} has no action "${name}".`);
      if (!record?._id || typeof record.toObject === 'function') {
        throw new Error('statusChange needs the record as a plain object.');
      }
      const action = actions[name];

      // Saved outside the transaction, so it stays when the action is cancelled.
      const refused = async (error) => {
        await audit.writeRefused({
          userId: actor.id,
          action: `${recordType}.${name}`,
          recordType,
          recordId: record._id,
          reason: error.code,
          requestId,
        });
        throw error;
      };

      const actingRoles = actor.roles.filter((role) => table[action.permission].includes(role));
      if (actingRoles.length === 0) await refused(new ForbiddenError('Your role does not allow this.'));
      if (!scope.none) await scopes.require({ ...actor, actingRoles }, scope.of(record));

      // A repeated click ends here. It is not a refused attempt, so it is not logged.
      if (!action.from.includes(record.status)) {
        throw new ConflictError('WRONG_STATUS', 'The status has changed. Load the record again.');
      }
      // After the status, so that a repeated click still gets WRONG_STATUS (D55 S8).
      if (needsVersion(name, action)) {
        if (!Number.isInteger(record.version)) throw new Error(`${recordType} records need a version.`);
        if (!Number.isInteger(version)) {
          const message = 'Send the version of the record you are looking at.';
          throw new ValidationError(message, [{ field: 'version', message }]);
        }
        if (version !== record.version) {
          throw new ConflictError('OLD_VERSION', 'Somebody changed this after you opened it. Check it again.');
        }
      }
      const worked = MADE_BY.flatMap((field) => record[field] ?? []).map(String);
      if (action.otherPerson && worked.includes(String(actor.id))) {
        await refused(new ForbiddenError('Another person must do this.', 'SAME_PERSON'));
      }
      const why = reason?.trim();
      if (action.reason && !why) {
        throw new ValidationError('Give a reason.', [{ field: 'reason', message: 'Give a reason.' }]);
      }

      const time = new Date();
      const changes = { status: action.to, updatedBy: actor.id };
      if (Number.isInteger(record.version)) changes.version = record.version + 1;
      if (action.submits) {
        Object.assign(changes, {
          submissionCount: (record.submissionCount ?? 0) + 1,
          submittedAt: time,
          submittedBy: actor.id,
        });
      }
      if (action.rejects) changes.lastRejection = { by: actor.id, time, reason: why };
      if (action.approves) changes.approval = { by: actor.id, time, reason: why };

      await save(changes, session);
      await audit.write(
        {
          userId: actor.id,
          action: `${recordType}.${name}`,
          recordType,
          recordId: record._id,
          reason: why,
          requestId,
          changes: { before: { status: record.status }, after: { status: action.to } },
          submissionNumber: action.submits ? changes.submissionCount : undefined,
          submittedContent: action.submits ? (content ?? record) : undefined,
        },
        session,
      );
      return changes;
    },
  });
}
