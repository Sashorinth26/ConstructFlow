// The value of stock (05_API_CONTRACT.md, section 5; design/08). Owner: M4.
// Finance owns the value; it never changes a quantity of another module.
// BUILT: opening stock and its reversal. NOT BUILT: goods receipt, issue, site receipt,
// use, waste, transfer, return, count, loss, getProjectFigures, getExpectedPrice.
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { ConflictError, NotFoundError, ValidationError } from '../../../common/errors/errors.js';
import { costEntryModel } from '../models/costEntry.model.js';
import { materialCostBalanceModel } from '../models/materialCostBalance.model.js';

// Fields that would let a caller name a price or a value (design/08, rule 1).
const PRICES = ['netUnitPriceCents', 'valueCents', 'unitPriceCents'];
// Any unit with three decimals: the value depends only on the thousandths.
const amount = (thousandths) => Quantity.fromThousandths(thousandths, { unit: 'KG' });
const refuse = (message = 'This costing event is not valid.') => new ValidationError(message);

function requireSession(session) {
  if (!session?.inTransaction()) throw new Error('CostingService needs the session of an open transaction.');
}

export class CostingService {
  #entries;
  #balances;
  #numbers;

  constructor({ connection, numbers }) {
    this.#entries = costEntryModel(connection);
    this.#balances = materialCostBalanceModel(connection);
    this.#numbers = numbers;
  }

  async prepare() {
    await Promise.all([this.#entries.init(), this.#balances.init()]);
  }

  // In: { type, sourceType, sourceId, sourceLineId, materialId, quantity, from, to,
  //   unitCostCents (OPENING_STOCK only, D83) }. No other price or value is taken.
  // Out: { costEntryId }. Errors: DUPLICATE_NUMBER, INVALID_INPUT.
  async record(event, session) {
    requireSession(session);
    const opening = event.type === 'OPENING_STOCK';
    if (PRICES.some((name) => name in event) || 'unitCostCents' in event !== opening) throw refuse();
    if (!opening) throw refuse('This costing event is not built yet.');
    if (!Number.isSafeInteger(event.quantity) || event.quantity <= 0) throw refuse();

    const value = Money.fromCents(event.unitCostCents).times(amount(event.quantity));
    const entry = await this.#add(
      {
        type: event.type,
        sourceType: event.sourceType,
        sourceId: event.sourceId,
        sourceLineId: event.sourceLineId,
        materialId: event.materialId,
        from: event.from,
        to: event.to,
        quantity: event.quantity,
        valueCents: value.cents,
      },
      session,
    );
    await this.#balances.updateOne(
      { locationType: 'WAREHOUSE', locationId: event.to.id, materialId: event.materialId },
      {
        $inc: { quantity: event.quantity, valueCents: value.cents },
        $set: { lastUnitCostCents: event.unitCostCents },
      },
      { upsert: true, session },
    );
    return { costEntryId: String(entry._id) };
  }

  async #add(fields, session) {
    const entryNumber = await this.#numbers.nextEntry('COST');
    try {
      const [entry] = await this.#entries.create([{ ...fields, entryNumber }], { session });
      return entry;
    } catch (error) {
      if (error.code === 11000) throw new ConflictError('DUPLICATE_NUMBER', 'This was already costed.');
      throw error;
    }
  }

  // Takes the original value back. In: the source { sourceType, sourceId, sourceLineId }.
  // Out: { costEntryId } of the new entry. Errors: NOT_FOUND, ALREADY_REVERSED,
  // HAS_DEPENDENT_RECORDS (the place no longer holds exactly what came in).
  async reverse({ sourceType, sourceId, sourceLineId }, session) {
    requireSession(session);
    const original = await this.#entries
      .findOne({ sourceType, sourceId, sourceLineId, type: 'OPENING_STOCK' })
      .session(session)
      .lean();
    if (!original) throw new NotFoundError();
    if (await this.#entries.exists({ reversesId: original._id }).session(session)) {
      throw new ConflictError('ALREADY_REVERSED', 'This value is already reversed.');
    }
    const result = await this.#balances.updateOne(
      {
        locationType: 'WAREHOUSE',
        locationId: original.to.id,
        materialId: original.materialId,
        quantity: original.quantity,
        valueCents: original.valueCents,
      },
      { $set: { quantity: 0, valueCents: 0 } },
      { session },
    );
    if (result.matchedCount !== 1) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'Other records used this value. Correct the latest first.');
    }
    const entry = await this.#add(
      {
        type: 'OPENING_REVERSAL',
        sourceType,
        sourceId,
        sourceLineId,
        materialId: original.materialId,
        from: original.to,
        to: original.from,
        quantity: original.quantity,
        valueCents: original.valueCents,
        reversesId: original._id,
      },
      session,
    );
    return { costEntryId: String(entry._id) };
  }

  // Read only, for the stock value report. places: a filter on "locationId".
  // Out: [{ warehouseId, materialId, quantity, valueCents }] of places that hold something.
  async getStockValues(places) {
    const balances = await this.#balances
      .find({ $and: [places, { locationType: 'WAREHOUSE', quantity: { $gt: 0 } }] })
      .sort({ locationId: 1, _id: 1 })
      .lean();
    return balances.map((balance) => ({
      warehouseId: String(balance.locationId),
      materialId: String(balance.materialId),
      quantity: balance.quantity,
      valueCents: balance.valueCents,
    }));
  }
}
