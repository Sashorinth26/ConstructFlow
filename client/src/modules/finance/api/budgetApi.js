// The budget addresses (05_API_CONTRACT.md, M4.1). Owner: M4.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

// The projects a budget can be for. Only read here.
export const projectChoices = () => recordApi('/projects').list({ pageSize: 100 });

export const budgetApi = {
  ...recordApi('/budgets'),
  remove: (id, version) => api('DELETE', `/budgets/${id}`, { version }),
  // action: submit, approve, reject or cancel. version: what the person is looking at.
  change: (id, action, version, reason) => api('POST', `/budgets/${id}/${action}`, { version, reason }),
};
