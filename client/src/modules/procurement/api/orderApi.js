// The purchase order addresses (05_API_CONTRACT.md, M1.5). Owner: M1.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const orderApi = {
  ...recordApi('/purchase-orders'),
  remove: (id, version) => api('DELETE', `/purchase-orders/${id}`, { version }),
  // Every step sends the version that the person is looking at (D112).
  // key: the Idempotency-Key of issue, close-short and cancel, so that a repeat counts once.
  step: (id, action, input, key) =>
    api('POST', `/purchase-orders/${id}/${action}`, input, key && { 'idempotency-key': key }),
};

export const ordersOfRequisition = (requisitionId) => orderApi.list({ requisitionId, pageSize: 100 });
export const ordersOfQuotation = (quotationId) => orderApi.list({ quotationId, pageSize: 100 });
// Read only: what can be ordered.
export const selectedQuotations = () => recordApi('/quotations').list({ status: 'SELECTED', pageSize: 100 });
export const latestOrders = () => orderApi.list({ pageSize: 100 });
export const quotationOf = (id) => recordApi('/quotations').get(id);
// Read only: what arrived for this order.
export const receiptsOfOrder = (purchaseOrderId) => recordApi('/goods-receipts').list({ purchaseOrderId, pageSize: 100 });
