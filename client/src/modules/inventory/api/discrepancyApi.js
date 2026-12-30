// The missing delivery addresses (05_API_CONTRACT.md, M2.4). Owner: M2.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const discrepancyApi = {
  ...recordApi('/transit-discrepancies'),
  // confirm-found, decide and reverse send the version the person is looking at and a repeat key.
  step: (id, action, input, key) =>
    api('POST', `/transit-discrepancies/${id}/${action}`, input, { 'idempotency-key': key }),
};
