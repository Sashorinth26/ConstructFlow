// Warehouses (M2.2). Owner: M2.
// NOT BUILT: "refused while it holds stock" (05_API_CONTRACT.md). There is no stock yet;
// deactivate must check it when stock is built (F054).
import { warehouseModel } from '../models/warehouse.model.js';
import { MasterDataActions } from './MasterDataActions.js';

export class WarehouseActions extends MasterDataActions {
  constructor({ connection, ...services }) {
    super({ ...services, model: warehouseModel(connection), kind: 'warehouse', fields: ['name', 'address'] });
  }
}
