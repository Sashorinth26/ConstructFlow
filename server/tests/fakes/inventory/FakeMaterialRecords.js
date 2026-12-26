// Fake of MaterialRecords (05_API_CONTRACT.md, section 5). Owner: M2. Deleted at IC2.
import { ConflictError } from '../../../src/common/errors/errors.js';
import { copy, find } from '../fake.js';

export class FakeMaterialRecords {
  // materials: { materialId, code, name, unit, decimals, active }
  constructor({ materials } = {}) {
    this.materials = copy(materials);
  }

  // In: material. Out: { materialId, code, name, unit, decimals }, also when inactive: for
  // finishing and correcting existing work (D61). Errors: NOT_FOUND.
  async get(materialId) {
    const { active, ...material } = find(this.materials, 'materialId', materialId);
    void active;
    return material;
  }

  // The same, only for NEW work. Errors: NOT_FOUND, WRONG_STATUS (inactive).
  async requireActive(materialId) {
    if (!find(this.materials, 'materialId', materialId).active) {
      throw new ConflictError('WRONG_STATUS', 'This material is inactive.');
    }
    return this.get(materialId);
  }
}
