// Shared by the fakes (design/10, section 8). Fakes are deleted at IC2. Owner: M4.
import { NotFoundError } from '../../src/common/errors/errors.js';

// Every method that writes needs the session of an open transaction (T-A02). A fake saves
// in memory, so it cannot undo: rolling back is tested with the real services.
export function requireSession(session) {
  if (!session?.inTransaction()) throw new Error('This method needs the session of an open transaction.');
}

// A stand-in for a session, for tests that use fakes only.
export const fakeSession = Object.freeze({ inTransaction: () => true });

// The record with this value in this field, or NOT_FOUND.
export function find(list, field, value) {
  const found = list.find((record) => record[field] === value);
  if (!found) throw new NotFoundError();
  return found;
}

// Copies the starting records, so that a test's own data is never changed.
export const copy = (records = []) => records.map((record) => ({ ...record }));
