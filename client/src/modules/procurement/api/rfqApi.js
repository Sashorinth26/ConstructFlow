// The request for quotation addresses (05_API_CONTRACT.md, M1.3). Owner: M1.
import { BUYABLE_REQUISITION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';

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
// Approved, also when a part is already ordered.
export async function approvedRequisitions() {
  const found = await Promise.all(
    BUYABLE_REQUISITION_STATUSES.map((status) => recordApi('/requisitions').list({ status, pageSize: 100 })),
  );
  return { items: found.flatMap((page) => page.items) };
}
export const requisitionOf = (id) => recordApi('/requisitions').get(id);
export const rfqsOf = (requisitionId) => rfqApi.list({ requisitionId, pageSize: 100 });
export const supplierChoices = () => recordApi('/suppliers').list({ active: 'true', pageSize: 100 });
export const materialOf = (id) => recordApi('/materials').get(id);
