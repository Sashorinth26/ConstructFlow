// Stock, levels and opening stock (rest of M2.2). Owner: M2.
//
// Inventory owns the quantity, finance owns the value (design/08). The unit cost typed for
// an opening stock is handed to M4's CostingService inside the same transaction. It is kept
// nowhere in this module, not in the audit log (D104), and no answer of this module holds a
// cost (D103).
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';
import mongoose from 'mongoose';

import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../common/errors/errors.js';
import { stockBalanceModel } from '../models/stockBalance.model.js';
import { stockMovementModel } from '../models/stockMovement.model.js';

// Refusals that are a repeated click, or are not an attempt on a record.
const NOT_LOGGED = ['WRONG_STATUS', 'OLD_VERSION', 'NOT_FOUND', 'KEY_REUSED'];

const quantityOf = (thousandths, material) => Quantity.fromThousandths(thousandths, material);
// A movement out has a minus sign; the shared helper shows only amounts of zero or more.
const signed = (thousandths, material) =>
  (thousandths < 0 ? '-' : '') + quantityOf(Math.abs(thousandths), material).toText();

export class StockActions {
  #balances;
  #movements;
  #transactions;
  #repeats;
  #audit;
  #history;
  #scope;
  #materials;
  #stock;
  #costing;

  constructor({ connection, transactions, repeats, audit, history, scope, materialRecords, stockRecords, costing }) {
    this.#balances = stockBalanceModel(connection);
    this.#movements = stockMovementModel(connection);
    this.#transactions = transactions;
    this.#repeats = repeats;
    this.#audit = audit;
    this.#history = history;
    this.#scope = scope;
    this.#materials = materialRecords;
    this.#stock = stockRecords;
    this.#costing = costing;
  }

  async prepare() {
    await Promise.all([this.#balances.init(), this.#movements.init()]);
  }

  // The material and warehouse of each balance, read once each.
  async #names(balances) {
    const materials = new Map();
    const warehouses = new Map();
    for (const balance of balances) {
      const material = String(balance.materialId);
      const warehouse = String(balance.warehouseId);
      if (!materials.has(material)) materials.set(material, await this.#materials.get(material));
      if (!warehouses.has(warehouse)) warehouses.set(warehouse, await this.#stock.getWarehouse(warehouse));
    }
    return { materials, warehouses };
  }

  #view(balance, { materials, warehouses }) {
    const material = materials.get(String(balance.materialId));
    const text = (thousandths) => quantityOf(thousandths, material).toText();
    return {
      id: String(balance._id),
      warehouse: warehouses.get(String(balance.warehouseId)),
      material,
      onHand: text(balance.onHandQuantity),
      reserved: text(balance.reservedQuantity),
      available: text(balance.onHandQuantity - balance.reservedQuantity),
      reorderLevel: text(balance.reorderLevel),
      targetLevel: text(balance.targetLevel),
      version: balance.version,
    };
  }

  // Only the warehouses this user may see, narrowed by the filters.
  async #wanted(actor, { warehouseId, materialId }) {
    const wanted = [await this.#scope.filter(actor, { warehouse: 'warehouseId' })];
    if (warehouseId) wanted.push({ warehouseId });
    if (materialId) wanted.push({ materialId });
    return { $and: wanted };
  }

  async list(actor, { page = 1, pageSize = 25, ...filters }) {
    const filter = await this.#wanted(actor, filters);
    const [balances, total] = await Promise.all([
      this.#balances.find(filter).sort({ _id: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#balances.countDocuments(filter),
    ]);
    const names = await this.#names(balances);
    return { items: balances.map((balance) => this.#view(balance, names)), total, page, pageSize };
  }

  async get(actor, id) {
    const balance = await this.#balances.findById(id).lean();
    if (!balance) throw new NotFoundError();
    await this.#scope.requireWarehouse(actor, balance.warehouseId);
    const names = await this.#names([balance]);
    const opening = await this.#movements.findOne({ stockBalanceId: balance._id, type: 'OPENING', active: true }).lean();
    const material = names.materials.get(String(balance.materialId));
    return {
      ...this.#view(balance, names),
      opening: opening && {
        id: String(opening._id),
        quantity: quantityOf(opening.signedQuantity, material).toText(),
        postedById: String(opening.postedBy),
        postedAt: opening.occurredAt,
      },
      history: await this.#history.of('stockBalance', balance._id),
    };
  }

  async movements(actor, { page = 1, pageSize = 25, ...filters }) {
    const balances = await this.#balances.find(await this.#wanted(actor, filters)).lean();
    const byId = new Map(balances.map((balance) => [String(balance._id), balance]));
    const filter = { stockBalanceId: { $in: balances.map((balance) => balance._id) } };
    const [movements, total] = await Promise.all([
      this.#movements.find(filter).sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#movements.countDocuments(filter),
    ]);
    const names = await this.#names(movements.map((movement) => byId.get(String(movement.stockBalanceId))));
    const items = movements.map((movement) => {
      const balance = byId.get(String(movement.stockBalanceId));
      const material = names.materials.get(String(balance.materialId));
      return {
        id: String(movement._id),
        time: movement.occurredAt,
        type: movement.type,
        warehouse: names.warehouses.get(String(balance.warehouseId)),
        material,
        quantity: signed(movement.signedQuantity, material),
        quantityAfter: quantityOf(movement.quantityAfter, material).toText(),
        stockBalanceId: String(balance._id),
        sourceType: movement.sourceType,
      };
    });
    return { items, total, page, pageSize };
  }

  // Logs a refused posting. Messages never hold a cost.
  async #logged(action, actor, recordId, requestId, work) {
    try {
      return await work();
    } catch (error) {
      if (error instanceof AppError && !NOT_LOGGED.includes(error.code)) {
        await this.#audit.writeRefused({
          userId: actor.id,
          action,
          recordType: 'stockBalance',
          recordId,
          reason: error.code,
          requestId,
        });
      }
      throw error;
    }
  }

  // Exactly once: the same key gives the first answer, and the database allows only one
  // counting opening stock for each warehouse and material.
  async postOpening(actor, input, requestId, repeat) {
    const { warehouseId, materialId } = input;
    const access = (who) => this.#scope.requireWarehouse(who, warehouseId);
    await access(actor);
    return this.#logged('stockBalance.opening', actor, undefined, requestId, async () => {
      const unitCost = Money.parseUnitPrice(input.unitCost, { field: 'unitCost' });
      try {
        return await this.#repeats.run(repeat, { access }, async (session) => {
          // Status checks belong here, so that an honest repeat still gets its answer.
          await this.#stock.lockWarehouse(warehouseId, session);
          await this.#materials.requireActive(materialId);
          // The unit and decimals are read with the material locked: an edit at the same
          // moment cannot change them under this quantity (F055).
          const material = await this.#materials.markUsed(materialId, session);
          const quantity = Quantity.parse(input.quantity, { ...material, field: 'quantity' });
          const existing = await this.#balances.findOne({ warehouseId, materialId }).session(session).lean();
          const posted =
            existing && (await this.#movements.exists({ stockBalanceId: existing._id, active: true }).session(session));
          if (posted) {
            throw new ConflictError(
              'DUPLICATE_NUMBER',
              'This warehouse already has stock of this material. Opening stock is posted only once.',
            );
          }
          // Each posting is its own source, so a new one can follow a reversal.
          const sourceId = new mongoose.Types.ObjectId();
          const source = { sourceType: 'OPENING_STOCK', sourceId, sourceLineId: sourceId };
          const balance = await this.#stock.receive(
            { ...source, warehouseId, materialId, quantity: quantity.thousandths, userId: actor.id },
            session,
          );
          await this.#costing.record(
            {
              ...source,
              type: 'OPENING_STOCK',
              materialId,
              quantity: quantity.thousandths,
              from: { type: 'OPENING', id: warehouseId },
              to: { type: 'WAREHOUSE', id: warehouseId },
              unitCostCents: unitCost.cents,
            },
            session,
          );
          const saved = await this.#balances.findOne({ warehouseId, materialId }).session(session).lean();
          await this.#audit.write(
            {
              userId: actor.id,
              action: 'stockBalance.opening',
              recordType: 'stockBalance',
              recordId: saved._id,
              requestId,
              // No cost here (D104).
              changes: { after: { warehouseId, materialId, quantity: quantity.toText() } },
            },
            session,
          );
          return {
            id: String(saved._id),
            quantity: quantity.toText(),
            onHand: quantityOf(balance.onHandQuantity, material).toText(),
          };
        });
      } catch (error) {
        // Two first postings at the same moment both try to create the balance.
        if (error.code === 11000) throw new ConflictError('TRY_AGAIN', 'Someone else changed this at the same time. Try again.');
        throw error;
      }
    });
  }

  // D101: a different warehouse manager takes a wrong opening stock back, with a reason.
  async reverseOpening(actor, movementId, reason, requestId, repeat) {
    const opening = await this.#movements.findOne({ _id: movementId, type: 'OPENING' }).lean();
    if (!opening) throw new NotFoundError();
    const balance = await this.#balances.findById(opening.stockBalanceId).lean();
    const access = (who) => this.#scope.requireWarehouse(who, balance.warehouseId);
    await access(actor);
    return this.#logged('stockBalance.reverseOpening', actor, balance._id, requestId, () => {
      if (String(opening.postedBy) === String(actor.id)) {
        throw new ForbiddenError('Another warehouse manager must reverse this.', 'SAME_PERSON');
      }
      return this.#repeats.run(repeat, { access }, async (session) => {
        // A correction is existing work: also in an inactive warehouse (D61).
        await this.#stock.lockWarehouse(balance.warehouseId, session, { activeOnly: false });
        const reversed = await this.#stock.reverseOpening(movementId, actor.id, session);
        await this.#costing.reverse(reversed, session);
        const material = await this.#materials.get(balance.materialId);
        await this.#audit.write(
          {
            userId: actor.id,
            action: 'stockBalance.reverseOpening',
            recordType: 'stockBalance',
            recordId: balance._id,
            reason,
            requestId,
            changes: { after: { quantity: quantityOf(reversed.quantity, material).toText() } },
          },
          session,
        );
        return { id: String(balance._id), onHand: quantityOf(reversed.onHandQuantity, material).toText() };
      });
    });
  }

  // Reorder and target levels (D106). Setting one is a use of the material.
  async setLevels(actor, input, requestId) {
    const { warehouseId, materialId, version } = input;
    await this.#scope.requireWarehouse(actor, warehouseId);
    await this.#stock.requireActiveWarehouse(warehouseId);
    await this.#materials.requireActive(materialId);
    const stale = () => new ConflictError('OLD_VERSION', 'Somebody else changed this stock. Load it again.');
    try {
      return await this.#transactions.run(async (session) => {
        await this.#stock.lockWarehouse(warehouseId, session);
        // Read with the material locked, as for an opening stock.
        const material = await this.#materials.markUsed(materialId, session);
        const read = (field) => Quantity.parse(input[field], { ...material, field, allowZero: true });
        const reorder = read('reorderLevel');
        const target = read('targetLevel');
        if (!reorder.isZero() && !target.isZero() && target.compare(reorder) < 0) {
          const message = 'The target level cannot be below the reorder level.';
          throw new ValidationError(message, [{ field: 'targetLevel', message }]);
        }
        const before = await this.#balances.findOne({ warehouseId, materialId }).session(session).lean();
        if ((before?.version ?? 0) !== version) throw stale();
        const levels = { reorderLevel: reorder.thousandths, targetLevel: target.thousandths };
        const after = await this.#balances
          .findOneAndUpdate(
            { warehouseId, materialId },
            { $set: levels, $inc: { version: 1 } },
            { upsert: true, returnDocument: 'after', session },
          )
          .lean();
        const shown = (record) =>
          record && {
            reorderLevel: quantityOf(record.reorderLevel, material).toText(),
            targetLevel: quantityOf(record.targetLevel, material).toText(),
          };
        await this.#audit.write(
          {
            userId: actor.id,
            action: 'stockBalance.levels',
            recordType: 'stockBalance',
            recordId: after._id,
            requestId,
            changes: { before: shown(before), after: shown(after) },
          },
          session,
        );
        return { id: String(after._id), ...shown(after), version: after.version };
      });
    } catch (error) {
      if (error.code === 11000) throw stale();
      throw error;
    }
  }
}
