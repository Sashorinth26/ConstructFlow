// The requisition addresses (05_API_CONTRACT.md, M1.2). Owner: M1.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const requisitionApi = {
  ...recordApi('/requisitions'),
  remove: (id, version) => api('DELETE', `/requisitions/${id}`, { version }),
  // Every step sends the version that the person is looking at (D112).
  // key: the Idempotency-Key of submit, reject and cancel, so that a repeat counts once.
  step: (id, action, input, key) =>
    api('POST', `/requisitions/${id}/${action}`, input, key && { 'idempotency-key': key }),
};

// Read only: choices and facts of other modules for the form.
export const siteRequests = recordApi('/site-requests');
export const materialChoices = () => recordApi('/materials').list({ active: 'true', pageSize: 100 });
export const warehouseChoices = () => recordApi('/warehouses').list({ active: 'true', pageSize: 100 });
export const stockOf = (warehouseId, materialId) => recordApi('/stock-balances').list({ warehouseId, materialId });
