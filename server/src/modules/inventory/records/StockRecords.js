// What other code may ask about stock and warehouses (05_API_CONTRACT.md, section 5).
// Owner: M2. Every change of a quantity goes through here.
// NOT BUILT: reserve, release, dispatch, getAvailable, getReceiptFacts, getCheckFigures.
// They come with the features that need them.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { stockBalanceModel } from '../models/stockBalance.model.js';
import { stockMovementModel } from '../models/stockMovement.model.js';
import { warehouseModel } from '../models/warehouse.model.js';

// Which movement each kind of source document makes.
const MOVEMENT_OF = { OPENING_STOCK: 'OPENING', GRN: 'GOODS_RECEIPT' };

function requireSession(session) {
  if (!session?.inTransaction()) throw new Error('StockRecords needs the session of an open transaction.');
}

export class StockRecords {
  #warehouses;
  #balances;
  #movements;

  constructor({ connection }) {
    this.#warehouses = warehouseModel(connection);
    this.#balances = stockBalanceModel(connection);
    this.#movements = stockMovementModel(connection);
  }

  // In: warehouse. Out: { warehouseId, code, name }, also when inactive. Read only.
  // Errors: NOT_FOUND.
  async getWarehouse(warehouseId) {
    const warehouse =
      isObjectIdOrHexString(warehouseId) && (await this.#warehouses.findById(warehouseId).lean());
    if (!warehouse) throw new NotFoundError();
    return { warehouseId: String(warehouse._id), code: warehouse.code, name: warehouse.name };
  }

  // In: warehouse. Out: { warehouseId, code, name }. Only for NEW work (D61). Read only.
  // Errors: NOT_FOUND, WRONG_STATUS (inactive).
  async requireActiveWarehouse(warehouseId) {
    const found = await this.getWarehouse(warehouseId);
    if (!(await this.#warehouses.exists({ _id: warehouseId, active: true }))) {
      throw new ConflictError('WRONG_STATUS', 'This warehouse is inactive.');
    }
    return found;
  }

  // Call before posting anything into a warehouse: it conflicts with a deactivation at the
  // same moment. activeOnly: false for a correction of existing work (D61).
  // Errors: WRONG_STATUS (inactive).
  async lockWarehouse(warehouseId, session, { activeOnly = true } = {}) {
    requireSession(session);
    const result = await this.#warehouses.updateOne(
      { _id: warehouseId, ...(activeOnly ? { active: true } : {}) },
      { $inc: { stockActivity: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw new ConflictError('WRONG_STATUS', 'This warehouse is inactive.');
  }

  // Goods come in. In: { sourceType, sourceId, sourceLineId, warehouseId, materialId,
  // quantity (thousandths), userId }. Out: the new balance { onHandQuantity,
  // reservedQuantity }. Errors: DUPLICATE_NUMBER for the same source line.
  async receive(event, session) {
    requireSession(session);
    const type = MOVEMENT_OF[event.sourceType];
    if (!type) throw new Error(`No stock movement for "${event.sourceType}".`);
    const { warehouseId, materialId, quantity } = event;
    const balance = await this.#balances
      .findOneAndUpdate(
        { warehouseId, materialId },
        { $inc: { onHandQuantity: quantity, version: 1 } },
        { upsert: true, returnDocument: 'after', session },
      )
      .lean();
    try {
      await this.#movements.create(
        [
          {
            stockBalanceId: balance._id,
            type,
            signedQuantity: quantity,
            quantityAfter: balance.onHandQuantity,
            sourceType: event.sourceType,
            sourceId: event.sourceId,
            sourceLineId: event.sourceLineId,
            occurredAt: new Date(),
            postedBy: event.userId,
          },
        ],
        { session },
      );
    } catch (error) {
      if (error.code === 11000) throw new ConflictError('DUPLICATE_NUMBER', 'This was already posted.');
      throw error;
    }
    return { onHandQuantity: balance.onHandQuantity, reservedQuantity: balance.reservedQuantity };
  }

  // Takes a wrong opening stock back with a movement of its own (D10, D101).
  // In: the opening movement's ID, who reverses. Out: { sourceType, sourceId, sourceLineId,
  // quantity, onHandQuantity } of what was reversed.
  // Errors: NOT_FOUND, ALREADY_REVERSED, HAS_DEPENDENT_RECORDS (other movements or
  // reserved stock of this warehouse and material).
  async reverseOpening(movementId, userId, session) {
    requireSession(session);
    const opening = await this.#movements.findOne({ _id: movementId, type: 'OPENING' }).session(session).lean();
    if (!opening) throw new NotFoundError();
    if (!opening.active) throw new ConflictError('ALREADY_REVERSED', 'This opening stock is already reversed.');
    const later = await this.#movements
      .exists({ stockBalanceId: opening.stockBalanceId, active: true, _id: { $ne: opening._id } })
      .session(session);
    const balance = await this.#balances
      .findOneAndUpdate(
        { _id: opening.stockBalanceId, reservedQuantity: 0, onHandQuantity: { $gte: opening.signedQuantity } },
        { $inc: { onHandQuantity: -opening.signedQuantity, version: 1 } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (later || !balance) {
      throw new ConflictError(
        'HAS_DEPENDENT_RECORDS',
        'Other stock records depend on this opening stock. Correct the latest record first.',
      );
    }
    const source = {
      sourceType: opening.sourceType,
      sourceId: opening.sourceId,
      sourceLineId: opening.sourceLineId,
    };
    // The original is closed first: then the unique index allows a new opening later.
    await this.#movements.updateOne({ _id: opening._id }, { active: false }, { session });
    const [reversal] = await this.#movements.create(
      [
        {
          ...source,
          stockBalanceId: opening.stockBalanceId,
          type: 'OPENING_REVERSAL',
          signedQuantity: -opening.signedQuantity,
          quantityAfter: balance.onHandQuantity,
          occurredAt: new Date(),
          postedBy: userId,
          active: false,
          reversesId: opening._id,
        },
      ],
      { session },
    );
    await this.#movements.updateOne({ _id: opening._id }, { reversedById: reversal._id }, { session });
    return { ...source, quantity: opening.signedQuantity, onHandQuantity: balance.onHandQuantity };
  }
}
