// The request for quotation addresses (05_API_CONTRACT.md, M1.3). Owner: M1.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const rfqApi = {
  ...recordApi('/rfqs'),
  remove: (id, version) => api('DELETE', `/rfqs/${id}`, { version }),
  // send, close, cancel: with the version that the person is looking at (D112).
  step: (id, action, input) => api('POST', `/rfqs/${id}/${action}`, input),
  setWeights: (id, input) => api('PUT', `/rfqs/${id}/weights`, input),
};

// Read only: choices for the form.
export const approvedRequisitions = () => recordApi('/requisitions').list({ status: 'APPROVED', pageSize: 100 });
export const requisitionOf = (id) => recordApi('/requisitions').get(id);
export const rfqsOf = (requisitionId) => rfqApi.list({ requisitionId, pageSize: 100 });
export const supplierChoices = () => recordApi('/suppliers').list({ active: 'true', pageSize: 100 });
export const materialOf = (id) => recordApi('/materials').get(id);
