// The quotation addresses (05_API_CONTRACT.md, M1.4). Owner: M1.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const quotationApi = {
  ...recordApi('/quotations'),
  remove: (id, version) => api('DELETE', `/quotations/${id}`, { version }),
  // record, withdraw, select: with the version that the person is looking at (D112).
  step: (id, action, input) => api('POST', `/quotations/${id}/${action}`, input),
};

export const quotationsOf = (rfqId) => quotationApi.list({ rfqId, pageSize: 100 });
export const comparisonOf = (rfqId) => api('GET', `/rfqs/${rfqId}/comparison`);
