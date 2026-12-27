// The value of stock (05_API_CONTRACT.md, section 5; design/08). Owner: M4.
// Finance owns the value; it never changes a quantity of another module.
// BUILT: opening stock and its reversal, the expected price and the project figures.
// NOT BUILT: costing of a goods receipt, issue, site receipt, use, waste, transfer, return,
// count and loss.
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
        unitPriceCents: event.unitCostCents,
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

  // In: material. Out: { unitPriceCents }, or null. The latest purchase price; until
  // something is bought, the cost of the latest opening stock (D119). Read only.
  async getExpectedPrice(materialId, session) {
    const reversed = await this.#entries.find({ materialId, reversesId: { $exists: true } }).session(session ?? null).lean();
    const taken = reversed.map((entry) => entry.reversesId);
    for (const type of ['GOODS_RECEIPT', 'OPENING_STOCK']) {
      const entry = await this.#entries
        .findOne({ materialId, type, _id: { $nin: taken } })
        .sort({ entryNumber: -1 })
        .session(session ?? null)
        .lean();
      if (entry) {
        // Entries written before the price was kept: worked out from the value.
        const unitPriceCents =
          entry.unitPriceCents ?? Money.fromCents(entry.valueCents).perUnit(amount(entry.quantity)).cents;
        return { unitPriceCents };
      }
    }
    return null;
  }

  // In: project. Out: the figures of design/08, section 7, in cents. Material becomes
  // project cost only when a site confirms receipt. Use, waste, returns, expenses and
  // payments are not built, so no record can exist and they are 0. Read only.
  async getProjectFigures(projectId, session) {
    const receipts = await this.#entries.find({ projectId, type: 'SITE_RECEIPT' }).session(session ?? null).lean();
    const allocated = receipts.reduce((sum, entry) => sum.add(Money.fromCents(entry.valueCents)), Money.zero()).cents;
    return {
      allocatedMaterialCostCents: allocated,
      usableReturnCents: 0,
      netMaterialCostCents: allocated,
      consumptionCents: 0,
      wasteCents: 0,
      returnLossCents: 0,
      materialExpenseCents: 0,
      projectTotalCostCents: allocated,
      supplierLiabilityCents: 0,
      paymentCents: 0,
    };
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
