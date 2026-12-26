// How the contract tests run one implementation of a service (design/10, section 8).
// A real service is added to a contract test as a second entry that gives back the same
// shape: { service, write(work) }, after saving the starting records in the database.
import { expect } from 'vitest';

import { fakeSession } from '../fakes/fake.js';

export const asFake = (service) => ({ service, write: (work) => work(fakeSession) });

// T-A02: a method that writes refuses without the session of an open transaction.
export async function refusesWithoutSession(call) {
  await expect(call(undefined)).rejects.toThrow(/open transaction/);
  await expect(call({ inTransaction: () => false })).rejects.toThrow(/open transaction/);
}
