// The material plan and site request addresses (05_API_CONTRACT.md, M3.2, M3.3). Owner: M3.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

const documentApi = (path) => ({
  ...recordApi(path),
  remove: (id, version) => api('DELETE', `${path}/${id}`, { version }),
  // Every step sends the version that the person is looking at (D112).
  // key: the Idempotency-Key of approve and close, so that a repeated request counts once.
  step: (id, action, input, key) =>
    api('POST', `${path}/${id}/${action}`, input, key && { 'idempotency-key': key }),
});

export const planApi = documentApi('/material-plans');
export const requestApi = documentApi('/site-requests');
// Choices for the forms. Only read here.
export const materialChoices = () => recordApi('/materials').list({ active: 'true', pageSize: 100 });
export const warehouseChoices = () => recordApi('/warehouses').list({ active: 'true', pageSize: 100 });
