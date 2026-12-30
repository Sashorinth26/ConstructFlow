// What other code may ask about stock and warehouses (05_API_CONTRACT.md, section 5).
// Owner: M2. Every change of a quantity goes through here.
// NOT BUILT: getReceiptFacts, getCheckFigures.
// They come with the features that need them.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { reservationModel } from '../models/reservation.model.js';
import { stockBalanceModel } from '../models/stockBalance.model.js';
import { stockMovementModel } from '../models/stockMovement.model.js';
import { warehouseModel } from '../models/warehouse.model.js';

// Which movement each kind of source document makes.
// TD: missing goods that were found come back (design/08, section 5).
const MOVEMENT_OF = { OPENING_STOCK: 'OPENING', GRN: 'GOODS_RECEIPT', TD: 'TRANSIT_RETURN' };
const notEnough = () => new ConflictError('INSUFFICIENT_STOCK', 'Not enough stock in this warehouse.');

function requireSession(session) {
  if (!session?.inTransaction()) throw new Error('StockRecords needs the session of an open transaction.');
}

export class StockRecords {
  #warehouses;
  #balances;
  #movements;
  #reservations;

  constructor({ connection }) {
    this.#warehouses = warehouseModel(connection);
    this.#balances = stockBalanceModel(connection);
    this.#movements = stockMovementModel(connection);
    this.#reservations = reservationModel(connection);
  }

  async prepare() {
    await this.#reservations.init();
  }

  async #balance({ warehouseId, materialId }, session) {
    return this.#balances.findOne({ warehouseId, materialId }).session(session ?? null).lean();
  }

  // In: warehouse, material. Out: { onHandQuantity, reservedQuantity, availableQuantity }.
  // Read only.
  async getAvailable(warehouseId, materialId) {
    const balance = await this.#balance({ warehouseId, materialId });
    const onHandQuantity = balance?.onHandQuantity ?? 0;
    const reservedQuantity = balance?.reservedQuantity ?? 0;
    return { onHandQuantity, reservedQuantity, availableQuantity: onHandQuantity - reservedQuantity };
  }

  // In: { siteRequestId, siteRequestLineId, warehouseId, materialId } and thousandths.
  // Out: { reservedQuantity } really reserved now, which may be less than asked, or 0.
  // Every reservation changes the balance, so two at the same moment never take the same stock.
  async reserve(requestLine, quantity, session) {
    requireSession(session);
    const balance = await this.#balance(requestLine, session);
    const free = balance ? balance.onHandQuantity - balance.reservedQuantity : 0;
    const reserved = Math.max(0, Math.min(quantity, free));
    if (reserved === 0) return { reservedQuantity: 0 };
    await this.#balances.updateOne({ _id: balance._id }, { $inc: { reservedQuantity: reserved, version: 1 } }, { session });
    await this.#reservations.updateOne(
      { siteRequestLineId: requestLine.siteRequestLineId, stockBalanceId: balance._id },
      { $inc: { quantity: reserved }, $setOnInsert: { siteRequestId: requestLine.siteRequestId } },
      { upsert: true, session },
    );
    return { reservedQuantity: reserved };
  }

  // Gives back stock held for a request line. In: as reserve. Out: { reservedQuantity }
  // still held for the line. Errors: EXCEEDS_REQUEST (more than the line holds).
  async release(requestLine, quantity, session) {
    requireSession(session);
    const balance = await this.#balance(requestLine, session);
    if (quantity === 0) {
      const line = { siteRequestLineId: requestLine.siteRequestLineId, stockBalanceId: balance?._id };
      const found = balance && (await this.#reservations.findOne(line).session(session).lean());
      return { reservedQuantity: found?.quantity ?? 0 };
    }
    const held = await this.#reservations
      .findOneAndUpdate(
        { siteRequestLineId: requestLine.siteRequestLineId, stockBalanceId: balance?._id, quantity: { $gte: quantity } },
        { $inc: { quantity: -quantity } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (!held) throw new ConflictError('EXCEEDS_REQUEST', 'More than is reserved.');
    await this.#balances.updateOne({ _id: balance._id }, { $inc: { reservedQuantity: -quantity, version: 1 } }, { session });
    return { reservedQuantity: held.quantity };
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
    let balance;
    try {
      balance = await this.#balances
        .findOneAndUpdate(
          { warehouseId, materialId },
          { $inc: { onHandQuantity: quantity, version: 1 } },
          { upsert: true, returnDocument: 'after', session },
        )
        .lean();
    } catch (error) {
      // Two first postings of this material at the same moment both create the balance.
      if (error.code === 11000) throw new ConflictError('TRY_AGAIN', 'Someone else changed this at the same time. Try again.');
      throw error;
    }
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

  // Stock leaves for a site. In: { sourceType, sourceId, sourceLineId, warehouseId,
  // materialId, quantity (thousandths), siteRequestLineId, userId }. What is held for the
  // request line is used first; stock held for others never is. Out: { onHandQuantity,
  // reservedQuantity, releasedReservation }. Errors: INSUFFICIENT_STOCK, DUPLICATE_NUMBER.
  async dispatch(event, session) {
    requireSession(session);
    const { warehouseId, materialId, quantity, siteRequestLineId } = event;
    const balance = await this.#balance(event, session);
    if (!balance) throw notEnough();
    const line = { siteRequestLineId, stockBalanceId: balance._id };
    const own = (await this.#reservations.findOne(line).session(session).lean())?.quantity ?? 0;
    const used = Math.min(own, quantity);
    const after = await this.#balances
      .findOneAndUpdate(
        {
          warehouseId,
          materialId,
          onHandQuantity: { $gte: quantity },
          $expr: { $gte: [{ $subtract: ['$onHandQuantity', '$reservedQuantity'] }, quantity - used] },
        },
        { $inc: { onHandQuantity: -quantity, reservedQuantity: -used, version: 1 } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (!after) throw notEnough();
    if (used > 0) await this.#reservations.updateOne(line, { $inc: { quantity: -used } }, { session });
    try {
      await this.#movements.create(
        [
          {
            stockBalanceId: after._id,
            type: 'ISSUE',
            signedQuantity: -quantity,
            quantityAfter: after.onHandQuantity,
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
    return {
      onHandQuantity: after.onHandQuantity,
      reservedQuantity: after.reservedQuantity,
      releasedReservation: used,
    };
  }

  // Brings a dispatched line back with a movement of its own (D10). The stock is free; the
  // caller reserves it again when the request is still open. In: { sourceType, sourceId,
  // sourceLineId, userId }. Out: the new balance { onHandQuantity, reservedQuantity }.
  // Errors: NOT_FOUND, ALREADY_REVERSED.
  async reverseDispatch({ sourceType, sourceId, sourceLineId, userId }, session) {
    requireSession(session);
    const source = { sourceType, sourceId, sourceLineId };
    const sent = await this.#movements.findOne({ ...source, type: 'ISSUE' }).session(session).lean();
    if (!sent) throw new NotFoundError();
    if (!sent.active) throw new ConflictError('ALREADY_REVERSED', 'This dispatch is already reversed.');
    const quantity = -sent.signedQuantity;
    const balance = await this.#balances
      .findOneAndUpdate(
        { _id: sent.stockBalanceId },
        { $inc: { onHandQuantity: quantity, version: 1 } },
        { returnDocument: 'after', session },
      )
      .lean();
    await this.#movements.updateOne({ _id: sent._id }, { active: false }, { session });
    const [reversal] = await this.#movements.create(
      [
        {
          ...source,
          stockBalanceId: sent.stockBalanceId,
          type: 'ISSUE_REVERSAL',
          signedQuantity: quantity,
          quantityAfter: balance.onHandQuantity,
          occurredAt: new Date(),
          postedBy: userId,
          active: false,
          reversesId: sent._id,
        },
      ],
      { session },
    );
    await this.#movements.updateOne({ _id: sent._id }, { reversedById: reversal._id }, { session });
    return { onHandQuantity: balance.onHandQuantity, reservedQuantity: balance.reservedQuantity };
  }

  // Takes a goods receipt line back with a movement of its own (D10). The caller releases
  // the reservation of that receipt first. In: { sourceType, sourceId, sourceLineId,
  // userId }. Out: the new balance { onHandQuantity, reservedQuantity }.
  // Errors: NOT_FOUND, ALREADY_REVERSED, INSUFFICIENT_STOCK (the stock that is not reserved
  // is less than what was received: it was used or is held for someone).
  async reverseReceipt({ sourceType, sourceId, sourceLineId, userId }, session) {
    requireSession(session);
    const source = { sourceType, sourceId, sourceLineId };
    const received = await this.#movements
      .findOne({ ...source, type: 'GOODS_RECEIPT' })
      .session(session)
      .lean();
    if (!received) throw new NotFoundError();
    if (!received.active) throw new ConflictError('ALREADY_REVERSED', 'This receipt is already reversed.');
    const quantity = received.signedQuantity;
    const balance = await this.#balances
      .findOneAndUpdate(
        {
          _id: received.stockBalanceId,
          $expr: { $gte: [{ $subtract: ['$onHandQuantity', '$reservedQuantity'] }, quantity] },
        },
        { $inc: { onHandQuantity: -quantity, version: 1 } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (!balance) {
      throw new ConflictError('INSUFFICIENT_STOCK', 'Not enough of this stock is left that can be given back.');
    }
    await this.#movements.updateOne({ _id: received._id }, { active: false }, { session });
    const [reversal] = await this.#movements.create(
      [
        {
          ...source,
          stockBalanceId: received.stockBalanceId,
          type: 'GOODS_RECEIPT_REVERSAL',
          signedQuantity: -quantity,
          quantityAfter: balance.onHandQuantity,
          occurredAt: new Date(),
          postedBy: userId,
          active: false,
          reversesId: received._id,
        },
      ],
      { session },
    );
    await this.#movements.updateOne({ _id: received._id }, { reversedById: reversal._id }, { session });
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
