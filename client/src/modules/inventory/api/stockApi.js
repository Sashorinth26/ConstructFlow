// The stock addresses (05_API_CONTRACT.md, M2.2). Owner: M2.
import { api, apiList } from '../../../shared/api/apiClient.js';
import { query } from '../../../shared/api/query.js';

// key: the Idempotency-Key, so that a repeated request counts once.
const keyed = (key) => ({ 'idempotency-key': key });

export const stockApi = {
  list: (values) => apiList(`/stock-balances${query(values)}`),
  get: (id) => api('GET', `/stock-balances/${id}`),
  movements: (values) => apiList(`/stock-movements${query(values)}`),
  setLevels: (input) => api('PUT', '/stock-balances/settings', input),
  postOpening: (input, key) => api('POST', '/opening-stock', input, keyed(key)),
  reverseOpening: (id, reason, key) => api('POST', `/opening-stock/${id}/reverse`, { reason }, keyed(key)),
};
