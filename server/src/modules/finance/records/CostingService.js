// The value of stock (05_API_CONTRACT.md, section 5; design/08). Owner: M4.
// Finance owns the value; it never changes a quantity of another module.
// BUILT: opening stock, goods receipts, issues sent to a site, site receipts, missing
// goods (lost or brought back), their reversals, the expected price and the project
// figures. NOT BUILT: costing of use, waste, transfer, return and count.
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { ConflictError, NotFoundError, ValidationError } from '../../../common/errors/errors.js';
import { costEntryModel } from '../models/costEntry.model.js';
import { materialCostBalanceModel } from '../models/materialCostBalance.model.js';

// Fields that would let a caller name a price or a value (design/08, rule 1).
const PRICES = ['netUnitPriceCents', 'valueCents', 'unitPriceCents'];
// What can be taken back with reverse(). A return of found goods is never reversed.
const REVERSIBLE = ['OPENING_STOCK', 'GOODS_RECEIPT', 'ISSUE_SENT', 'SITE_RECEIPT', 'TRANSIT_LOSS'];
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

  #orders;

  // orderRecords: M1's service, which holds the price of a goods receipt.
  constructor({ connection, numbers, orderRecords }) {
    this.#orders = orderRecords;
    this.#entries = costEntryModel(connection);
    this.#balances = materialCostBalanceModel(connection);
    this.#numbers = numbers;
  }

  async prepare() {
    await Promise.all([this.#entries.init(), this.#balances.init()]);
  }

  // In: { type, sourceType, sourceId, sourceLineId, materialId, quantity, from, to,
  //   orderLineId (GOODS_RECEIPT), unitCostCents (OPENING_STOCK only, D83) }. No other price
  //   or value is taken: for a goods receipt the price is read from M1's order line.
  // Out: { costEntryId }. Errors: DUPLICATE_NUMBER, INVALID_INPUT, NOT_FOUND.
  async record(event, session) {
    requireSession(session);
    if (event.type === 'ISSUE_SENT') return this.#send(event, session);
    if (event.type === 'SITE_RECEIPT') return this.#arrive(event, session);
    if (event.type === 'TRANSIT_LOSS' || event.type === 'TRANSIT_RETURN') return this.#settle(event, session);
    const opening = event.type === 'OPENING_STOCK';
    if (PRICES.some((name) => name in event) || 'unitCostCents' in event !== opening) throw refuse();
    if (!opening && event.type !== 'GOODS_RECEIPT') throw refuse('This costing event is not built yet.');
    if (!opening && !event.orderLineId) throw refuse();
    if (!Number.isSafeInteger(event.quantity) || event.quantity <= 0) throw refuse();

    const price = opening
      ? event.unitCostCents
      : (await this.#orders.getLine(event.orderLineId, session)).netUnitPriceCents;
    const value = opening
      ? Money.fromCents(price).times(amount(event.quantity))
      : await this.#receiptValue(event, Money.fromCents(price), session);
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
        unitPriceCents: price,
        ...(opening ? {} : { orderLineId: event.orderLineId }),
      },
      session,
    );
    await this.#balances.updateOne(
      { locationType: 'WAREHOUSE', locationId: event.to.id, materialId: event.materialId },
      { $inc: { quantity: event.quantity, valueCents: value.cents }, $set: { lastUnitCostCents: price } },
      { upsert: true, session },
    );
    return { costEntryId: String(entry._id) };
  }

  // Sent to a site: the value leaves the warehouse at its average and is in transit, under
  // the issue line, until the site confirms. It is no project cost yet (design/08).
  async #send(event, session) {
    if (PRICES.some((name) => name in event) || 'unitCostCents' in event) throw refuse();
    if (!Number.isSafeInteger(event.quantity) || event.quantity <= 0) throw refuse();
    const place = { locationType: 'WAREHOUSE', locationId: event.from.id, materialId: event.materialId };
    const balance = await this.#balances.findOne(place).session(session).lean();
    if (!balance || balance.quantity < event.quantity) {
      throw new ConflictError('INSUFFICIENT_STOCK', 'Not enough stock in this warehouse.');
    }
    // Rounded half up; taking everything takes all the value (design/08, section 9).
    const value = Money.fromCents(balance.valueCents).portion(amount(event.quantity), amount(balance.quantity));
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
        projectId: event.projectId,
      },
      session,
    );
    await this.#move(place, balance, -event.quantity, -value.cents, { lastOutNumber: entry.entryNumber }, session);
    await this.#balances.updateOne(
      { locationType: 'IN_TRANSIT', locationId: event.to.id, materialId: event.materialId },
      { $inc: { quantity: event.quantity, valueCents: value.cents } },
      { upsert: true, session },
    );
    return { costEntryId: String(entry._id) };
  }

  // The site confirms a delivery: { quantity (sent), accepted, missing, from: IN_TRANSIT,
  // to: SITE, projectId }. The missing part is calculated first and stays in transit; the
  // accepted part takes the rest, so the two always add up (design/08, section 9). Only what
  // was accepted becomes project cost, here and nowhere else.
  async #arrive(event, session) {
    const { accepted, missing, quantity } = event;
    if (PRICES.some((name) => name in event) || 'unitCostCents' in event) throw refuse();
    const whole = (value) => Number.isSafeInteger(value) && value >= 0;
    if (!whole(accepted) || !whole(missing) || accepted === 0 || accepted + missing !== quantity) throw refuse();
    const place = { locationType: 'IN_TRANSIT', locationId: event.from.id, materialId: event.materialId };
    const balance = await this.#balances.findOne(place).session(session).lean();
    if (!balance || balance.quantity !== quantity) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'This delivery is no longer on the way.');
    }
    const held = Money.fromCents(balance.valueCents);
    const kept = missing === 0 ? Money.zero() : held.portion(amount(missing), amount(quantity));
    const value = held.subtract(kept);
    const entry = await this.#add(this.#entryOf(event, accepted, value.cents), session);
    await this.#move(place, balance, -accepted, -value.cents, {}, session);
    await this.#put(event.to, event.materialId, accepted, value.cents, session);
    return { costEntryId: String(entry._id) };
  }

  // Missing goods leave transit: { quantity, from: IN_TRANSIT, to: COMPANY_LOSS or
  // WAREHOUSE }. They take all the value that is left there. A loss is a company loss, never
  // a project cost.
  async #settle(event, session) {
    if (PRICES.some((name) => name in event) || 'unitCostCents' in event || 'projectId' in event) throw refuse();
    if (!Number.isSafeInteger(event.quantity) || event.quantity <= 0) throw refuse();
    const place = { locationType: 'IN_TRANSIT', locationId: event.from.id, materialId: event.materialId };
    const balance = await this.#balances.findOne(place).session(session).lean();
    if (!balance || balance.quantity !== event.quantity) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'These goods are no longer missing on the way.');
    }
    const entry = await this.#add(this.#entryOf(event, event.quantity, balance.valueCents), session);
    await this.#move(place, balance, -event.quantity, -balance.valueCents, {}, session);
    if (event.to.type === 'WAREHOUSE') {
      await this.#put(event.to, event.materialId, event.quantity, balance.valueCents, session);
    }
    return { costEntryId: String(entry._id) };
  }

  #entryOf(event, quantity, valueCents) {
    const { type, sourceType, sourceId, sourceLineId, materialId, from, to, projectId } = event;
    return { type, sourceType, sourceId, sourceLineId, materialId, from, to, quantity, valueCents, projectId };
  }

  async #put(place, materialId, quantity, valueCents, session) {
    await this.#balances.updateOne(
      { locationType: place.type, locationId: place.id, materialId },
      { $inc: { quantity, valueCents } },
      { upsert: true, session },
    );
  }

  // A site receipt or an authorized loss is reversed: exactly its value goes back to
  // transit (design/08, section 10). Nothing takes material out of a site yet; when use and
  // waste are built, a site receipt follows the rule of a goods receipt instead.
  async #backToTransit(original, session) {
    const loss = original.type === 'TRANSIT_LOSS';
    const { materialId, quantity, valueCents } = original;
    if (!loss) {
      const place = { locationType: 'SITE', locationId: original.to.id, materialId };
      const balance = await this.#balances.findOne(place).session(session).lean();
      if (!balance || balance.quantity < quantity || balance.valueCents < valueCents) {
        throw new ConflictError('HAS_DEPENDENT_RECORDS', 'The site no longer holds these goods.');
      }
      await this.#move(place, balance, -quantity, -valueCents, {}, session);
    }
    await this.#put(original.from, materialId, quantity, valueCents, session);
    const entry = await this.#add(
      {
        ...this.#entryOf({ ...original, from: original.to, to: original.from }, quantity, valueCents),
        type: `${original.type}_REVERSAL`,
        reversesId: original._id,
      },
      session,
    );
    return { costEntryId: String(entry._id) };
  }

  // Changes a balance only if nobody changed it since it was read.
  async #move(place, balance, quantity, cents, more, session) {
    const result = await this.#balances.updateOne(
      { ...place, quantity: balance.quantity, valueCents: balance.valueCents },
      { $set: { quantity: balance.quantity + quantity, valueCents: balance.valueCents + cents, ...more } },
      { session },
    );
    if (result.matchedCount !== 1) {
      throw new ConflictError('TRY_AGAIN', 'Someone else changed this at the same time. Try again.');
    }
  }

  // A dispatch is reversed: exactly the value that was sent comes back, only while the
  // site has not confirmed it (design/08, section 10).
  async #comeBack(original, session) {
    const transit = { locationType: 'IN_TRANSIT', locationId: original.to.id, materialId: original.materialId };
    const held = await this.#balances.findOne(transit).session(session).lean();
    if (!held || held.quantity < original.quantity || held.valueCents < original.valueCents) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'The site already confirmed this delivery.');
    }
    await this.#move(transit, held, -original.quantity, -original.valueCents, {}, session);
    await this.#balances.updateOne(
      { locationType: 'WAREHOUSE', locationId: original.from.id, materialId: original.materialId },
      { $inc: { quantity: original.quantity, valueCents: original.valueCents } },
      { upsert: true, session },
    );
    const entry = await this.#add(
      {
        type: 'ISSUE_SENT_REVERSAL',
        sourceType: original.sourceType,
        sourceId: original.sourceId,
        sourceLineId: original.sourceLineId,
        materialId: original.materialId,
        from: original.to,
        to: original.from,
        quantity: original.quantity,
        valueCents: original.valueCents,
        projectId: original.projectId,
        reversesId: original._id,
      },
      session,
    );
    return { costEntryId: String(entry._id) };
  }

  // Partial receipts (design/08, section 9): round(price x all accepted so far) less what is
  // recorded already, so that the parts always end at the value of the whole.
  async #receiptValue(event, price, session) {
    const entries = await this.#entries.find({ orderLineId: event.orderLineId }).session(session).lean();
    const reversed = new Set(entries.map((entry) => String(entry.reversesId)));
    const counting = entries.filter((entry) => entry.type === 'GOODS_RECEIPT' && !reversed.has(String(entry._id)));
    const quantity = counting.reduce((sum, entry) => sum + entry.quantity, event.quantity);
    const recorded = counting.reduce((sum, entry) => sum.add(Money.fromCents(entry.valueCents)), Money.zero());
    const total = price.times(amount(quantity));
    // Only after a reversal, and only for a price below one rupee, could this be a cent short.
    return total.compare(recorded) > 0 ? total.subtract(recorded) : Money.zero();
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

  // Takes the value of a source back. In: { sourceType, sourceId, sourceLineId }.
  // Out: { costEntryId } of the new entry. Errors: NOT_FOUND, ALREADY_REVERSED,
  // HAS_DEPENDENT_RECORDS (the place no longer holds what came in).
  async reverse({ sourceType, sourceId, sourceLineId }, session) {
    requireSession(session);
    const original = await this.#entries
      .findOne({ sourceType, sourceId, sourceLineId, type: { $in: REVERSIBLE } })
      .session(session)
      .lean();
    if (!original) throw new NotFoundError();
    if (await this.#entries.exists({ reversesId: original._id }).session(session)) {
      throw new ConflictError('ALREADY_REVERSED', 'This value is already reversed.');
    }
    if (original.type === 'ISSUE_SENT') return this.#comeBack(original, session);
    if (['SITE_RECEIPT', 'TRANSIT_LOSS'].includes(original.type)) return this.#backToTransit(original, session);
    const place = { locationType: 'WAREHOUSE', locationId: original.to.id, materialId: original.materialId };
    const balance = await this.#balances.findOne(place).session(session).lean();
    const dependent = () =>
      new ConflictError('HAS_DEPENDENT_RECORDS', 'Other records used this value. Correct the latest first.');
    const opening = original.type === 'OPENING_STOCK';
    // An opening stock is reversed only while it is all there is (D101).
    if (
      !balance ||
      balance.quantity < original.quantity ||
      (opening && (balance.quantity !== original.quantity || balance.valueCents !== original.valueCents))
    ) {
      throw dependent();
    }
    const taken = opening ? Money.fromCents(original.valueCents) : this.#takenBack(balance, original);
    const result = await this.#balances.updateOne(
      { ...place, quantity: balance.quantity, valueCents: balance.valueCents },
      {
        $set: {
          quantity: balance.quantity - original.quantity,
          valueCents: balance.valueCents - taken.cents,
        },
      },
      { session },
    );
    if (result.matchedCount !== 1) throw dependent();
    const difference = taken.cents - original.valueCents;
    const entry = await this.#add(
      {
        type: opening ? 'OPENING_REVERSAL' : 'GOODS_RECEIPT_REVERSAL',
        sourceType,
        sourceId,
        sourceLineId,
        materialId: original.materialId,
        from: original.to,
        to: original.from,
        quantity: original.quantity,
        valueCents: taken.cents,
        reversesId: original._id,
        ...(original.orderLineId ? { orderLineId: original.orderLineId } : {}),
        ...(difference ? { differenceCents: difference } : {}),
      },
      session,
    );
    return { costEntryId: String(entry._id) };
  }

  // design/08, section 10: the original value, or, when some of this material left the
  // warehouse since, the current average. The difference is the purchase correction
  // difference. The last unit takes all that is left.
  #takenBack(balance, original) {
    const held = Money.fromCents(balance.valueCents);
    if (balance.quantity === original.quantity) return held;
    const average = balance.lastOutNumber > original.entryNumber;
    const value = average
      ? held.portion(amount(original.quantity), amount(balance.quantity))
      : Money.fromCents(original.valueCents);
    return value.compare(held) > 0 ? held : value;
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
  // project cost only when a site confirms receipt, less the receipts that were reversed.
  // Use, waste, returns, expenses and
  // payments are not built, so no record can exist and they are 0. Read only.
  async getProjectFigures(projectId, session) {
    const entries = await this.#entries
      .find({ projectId, type: { $in: ['SITE_RECEIPT', 'SITE_RECEIPT_REVERSAL'] } })
      .session(session ?? null)
      .lean();
    const total = (type) =>
      entries
        .filter((entry) => entry.type === type)
        .reduce((sum, entry) => sum.add(Money.fromCents(entry.valueCents)), Money.zero());
    const allocated = total('SITE_RECEIPT').subtract(total('SITE_RECEIPT_REVERSAL')).cents;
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
