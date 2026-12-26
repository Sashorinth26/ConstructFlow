// The material and warehouse addresses (05_API_CONTRACT.md, M2.1 and M2.2). Owner: M2.
import { recordApi } from '../../../shared/api/recordApi.js';

export const materialApi = recordApi('/materials');
export const warehouseApi = recordApi('/warehouses');
