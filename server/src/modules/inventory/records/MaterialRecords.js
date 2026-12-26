// What other modules may ask about materials (05_API_CONTRACT.md, section 5). Owner: M2.
// Read only.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { materialModel } from '../models/material.model.js';

export class MaterialRecords {
  #materials;

  constructor({ connection }) {
    this.#materials = materialModel(connection);
  }

  async #read(materialId) {
    const material = isObjectIdOrHexString(materialId) && (await this.#materials.findById(materialId).lean());
    if (!material) throw new NotFoundError();
    return material;
  }

  #view({ _id, code, name, unit, decimals }) {
    return { materialId: String(_id), code, name, unit, decimals };
  }

  // In: material. Out: { materialId, code, name, unit, decimals }, also when inactive: for
  // finishing and correcting existing work (D61). Errors: NOT_FOUND.
  async get(materialId) {
    return this.#view(await this.#read(materialId));
  }

  // The same, only for NEW work. Errors: NOT_FOUND, WRONG_STATUS (inactive).
  async requireActive(materialId) {
    const material = await this.#read(materialId);
    if (!material.active) throw new ConflictError('WRONG_STATUS', 'This material is inactive.');
    return this.#view(material);
  }
}
