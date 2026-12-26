// Fake of SupplierRecords (05_API_CONTRACT.md, section 5). Owner: M1. Deleted at IC2.
import { ConflictError } from '../../../src/common/errors/errors.js';
import { copy, find } from '../fake.js';

export class FakeSupplierRecords {
  // suppliers: { supplierId, code, name, active }
  constructor({ suppliers } = {}) {
    this.suppliers = copy(suppliers);
  }

  // In: supplier. Out: { supplierId, code, name }. Errors: NOT_FOUND, WRONG_STATUS (inactive).
  async requireActive(supplierId) {
    const { active, ...supplier } = find(this.suppliers, 'supplierId', supplierId);
    if (!active) throw new ConflictError('WRONG_STATUS', 'This supplier is inactive.');
    return supplier;
  }
}
