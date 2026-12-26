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

  // The material is used by a record: its unit and decimals are locked from now on (D14).
  // In: material, session. Out: the material, as `get`. Errors: NOT_FOUND, WRONG_STATUS
  // (inactive: a first or further use is new work).
  async markUsed(materialId, session) {
    if (!session?.inTransaction()) throw new Error('markUsed needs the session of an open transaction.');
    const material = await this.#materials
      .findOneAndUpdate(
        { _id: materialId, active: true },
        { $inc: { useCount: 1 }, $min: { firstUsedAt: new Date() } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (!material) throw new ConflictError('WRONG_STATUS', 'This material is inactive.');
    return this.#view(material);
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
