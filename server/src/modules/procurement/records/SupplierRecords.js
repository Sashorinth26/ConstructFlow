// What other modules may ask about suppliers (05_API_CONTRACT.md, section 5). Owner: M1.
// Read only.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { supplierModel } from '../models/supplier.model.js';

export class SupplierRecords {
  #suppliers;

  constructor({ connection }) {
    this.#suppliers = supplierModel(connection);
  }

  // In: supplier. Out: { supplierId, code, name }. Errors: NOT_FOUND, WRONG_STATUS (inactive).
  async requireActive(supplierId) {
    const supplier = isObjectIdOrHexString(supplierId) && (await this.#suppliers.findById(supplierId).lean());
    if (!supplier) throw new NotFoundError();
    if (!supplier.active) throw new ConflictError('WRONG_STATUS', 'This supplier is inactive.');
    return { supplierId: String(supplier._id), code: supplier.code, name: supplier.name };
  }
}
