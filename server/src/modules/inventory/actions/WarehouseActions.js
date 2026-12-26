// Warehouses (M2.2). Owner: M2.
import { ConflictError } from '../../../common/errors/errors.js';
import { stockBalanceModel } from '../models/stockBalance.model.js';
import { warehouseModel } from '../models/warehouse.model.js';
import { MasterDataActions } from '../../../common/actions/MasterDataActions.js';

export class WarehouseActions extends MasterDataActions {
  #balances;

  constructor({ connection, ...services }) {
    super({ ...services, model: warehouseModel(connection), kind: 'warehouse', fields: ['name', 'address'] });
    this.#balances = stockBalanceModel(connection);
  }

  // A warehouse that holds stock stays active (F054). A posting at the same moment writes
  // the warehouse too (StockRecords.lockWarehouse), so one of the two is repeated.
  async beforeDeactivate(warehouse, session) {
    const holds = await this.#balances
      .exists({ warehouseId: warehouse._id, $or: [{ onHandQuantity: { $gt: 0 } }, { reservedQuantity: { $gt: 0 } }] })
      .session(session);
    if (holds) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'This warehouse holds stock. It cannot be deactivated.');
    }
  }
}
