// A database of its own, on the shared server, for one test file. Owner: M4.
// It disappears with the server at the end of the run.
import { randomBytes } from 'node:crypto';

import { inject } from 'vitest';

export function fileDatabase() {
  const name = `constructflow_test_${randomBytes(6).toString('hex')}`;
  return { uri: inject('testServerUri').replace('/constructflow_test?', `/${name}?`), name };
}
