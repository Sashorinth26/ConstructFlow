// What other modules may ask about stock and warehouses (05_API_CONTRACT.md, section 5).
// Owner: M2. Only requireActiveWarehouse is built; the stock methods come with stock.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { warehouseModel } from '../models/warehouse.model.js';

export class StockRecords {
  #warehouses;

  constructor({ connection }) {
    this.#warehouses = warehouseModel(connection);
  }

  // In: warehouse. Out: { warehouseId, code, name }. Only for NEW work (D61). Read only.
  // Errors: NOT_FOUND, WRONG_STATUS (inactive).
  async requireActiveWarehouse(warehouseId) {
    const warehouse =
      isObjectIdOrHexString(warehouseId) && (await this.#warehouses.findById(warehouseId).lean());
    if (!warehouse) throw new NotFoundError();
    if (!warehouse.active) throw new ConflictError('WRONG_STATUS', 'This warehouse is inactive.');
    return { warehouseId: String(warehouse._id), code: warehouse.code, name: warehouse.name };
  }
}
