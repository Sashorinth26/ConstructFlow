// Small parts used by the documents with lines of every module (design/09). Owner: M1.
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { AppError, ConflictError, NotFoundError, ValidationError } from '../errors/errors.js';

// Refusals that are a repeated click, or are already logged where they are made.
const NOT_LOGGED = ['WRONG_STATUS', 'OLD_VERSION', 'NOT_ALLOWED', 'SAME_PERSON', 'NOT_FOUND', 'KEY_REUSED', 'NOT_LOGGED_IN'];

export const fieldError = (field, message) => new ValidationError(message, [{ field, message }]);
export const stale = () => new ConflictError('OLD_VERSION', 'Somebody else changed this. Load it again.');

// A quantity of a line as text, in the unit saved on the line.
export const text = (thousandths, { unit, decimals }) =>
  Quantity.fromThousandths(thousandths, { unit, decimals }).toText();

export const saved = ({ code, name, unit, decimals }) => ({ code, name, unit, decimals });

// Did this user prepare, edit or submit the record? Then they cannot approve it.
export const workedOn = (record, actor) =>
  [record.createdBy, record.submittedBy, ...record.editedBy].map(String).includes(String(actor.id));

export const returned = (record) =>
  record.status === 'DRAFT' && record.lastRejection
    ? { reason: record.lastRejection.reason, time: record.lastRejection.time }
    : null;

export async function readRecord(model, id, session) {
  const record = await model.findById(id).session(session ?? null).lean();
  if (!record) throw new NotFoundError();
  return record;
}

// Logs a refused action on a record. The reason is the code only.
export async function logged(audit, entry, work) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AppError && !NOT_LOGGED.includes(error.code)) {
      await audit.writeRefused({ ...entry, reason: error.code });
    }
    throw error;
  }
}
