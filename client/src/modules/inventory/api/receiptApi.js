// The goods receipt addresses (05_API_CONTRACT.md, M2.3). Owner: M2.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const receiptApi = {
  ...recordApi('/goods-receipts'),
  remove: (id, version) => api('DELETE', `/goods-receipts/${id}`, { version }),
  // post and reverse send the version the person is looking at and a repeat key.
  step: (id, action, input, key) =>
    api('POST', `/goods-receipts/${id}/${action}`, input, { 'idempotency-key': key }),
};

// Read only: the orders that can still be received.
const orders = recordApi('/purchase-orders');
export const orderOf = (id) => orders.get(id);
export const openOrders = async () => {
  const lists = await Promise.all(['ISSUED', 'PARTLY_RECEIVED'].map((status) => orders.list({ status, pageSize: 100 })));
  return lists.flatMap((list) => list.items);
};
