// The material issue and reservation addresses (05_API_CONTRACT.md, M2.4). Owner: M2.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const issueApi = {
  ...recordApi('/material-issues'),
  remove: (id, version) => api('DELETE', `/material-issues/${id}`, { version }),
  // dispatch and reverse send the version the person is looking at and a repeat key.
  step: (id, action, input, key) =>
    api('POST', `/material-issues/${id}/${action}`, input, { 'idempotency-key': key }),
};

// Read only: the site receipt that counts for a confirmed issue.
export const receiptsOf = (materialIssueId) =>
  recordApi('/site-receipts').list({ materialIssueId, status: 'POSTED' });

// Read only: the requests that goods can still be sent for.
const requests = recordApi('/site-requests');
export const requestOf = (id) => requests.get(id);
export const openRequests = async () => {
  const lists = await Promise.all(
    ['APPROVED', 'PARTLY_DELIVERED'].map((status) => requests.list({ status, pageSize: 100 })),
  );
  return lists.flatMap((list) => list.items);
};
