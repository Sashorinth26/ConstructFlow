// The site receipt and site stock addresses (05_API_CONTRACT.md, M3.4). Owner: M3.
import { api, apiList } from '../../../shared/api/apiClient.js';
import { query } from '../../../shared/api/query.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const siteReceiptApi = {
  ...recordApi('/site-receipts'),
  // Confirming and reversing send a repeat key.
  confirm: (input, key) => api('POST', '/site-receipts', input, { 'idempotency-key': key }),
  reverse: (id, input, key) => api('POST', `/site-receipts/${id}/reverse`, input, { 'idempotency-key': key }),
  balances: (values) => apiList(`/site-balances${query(values)}`),
};

// Read only: the dispatches that are still on the way, and one of them.
const issues = recordApi('/material-issues');
export const waitingDeliveries = () => issues.list({ status: 'DISPATCHED', pageSize: 100 });
export const issueOf = (id) => issues.get(id);
