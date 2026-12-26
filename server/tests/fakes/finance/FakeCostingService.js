// Fake of CostingService (05_API_CONTRACT.md, section 5; design/08, section 3).
// Owner: M4. Deleted at IC2.
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { ConflictError, ValidationError } from '../../../src/common/errors/errors.js';
import { requireSession } from '../fake.js';

const TYPES = ['OPENING_STOCK', 'GOODS_RECEIPT', 'ISSUE_SENT', 'SITE_RECEIPT'];
// Money that enters from outside has no place to be taken from.
const OUTSIDE = ['SUPPLIER', 'OPENING'];
const PRICES = ['netUnitPriceCents', 'valueCents', 'unitPriceCents'];
// Any unit with three decimals: the value depends only on the thousandths.
const amount = (thousandths) => Quantity.fromThousandths(thousandths, { unit: 'KG' });
const at = (place, materialId) => `${place.type}|${place.id}|${materialId}`;

export class FakeCostingService {
  // orderRecords: M1's service, for the price of a goods receipt.
  constructor({ orderRecords }) {
    this.orderRecords = orderRecords;
    this.places = new Map(); // place and material -> { quantity, value }
    this.entries = [];
    this.prices = new Map(); // material -> latest purchase price
    this.bought = new Set();
    this.projects = new Map(); // project -> allocated cents
  }

  #place(key) {
    if (!this.places.has(key)) this.places.set(key, { quantity: 0, value: Money.zero() });
    return this.places.get(key);
  }

  // In: { type, sourceType, sourceId, sourceLineId, materialId, quantity, from, to,
  //   projectId (when a site is involved), accepted and missing (SITE_RECEIPT),
  //   orderLineId (GOODS_RECEIPT), unitCostCents (OPENING_STOCK only, D83) }.
  // from and to: { type: 'OPENING'|'SUPPLIER'|'WAREHOUSE'|'IN_TRANSIT'|'SITE', id }.
  // In transit, the id is the issue line. The caller sends no other price or value.
  // Out: { costEntryId }. Errors: DUPLICATE_NUMBER, INSUFFICIENT_STOCK, INVALID_INPUT.
  async record(event, session) {
    requireSession(session);
    const opening = event.type === 'OPENING_STOCK';
    const priced = PRICES.some((name) => name in event) || 'unitCostCents' in event !== opening;
    if (!TYPES.includes(event.type) || priced) {
      throw new ValidationError('This costing event is not valid.');
    }
    const source = `${event.type}|${event.sourceType}|${event.sourceId}|${event.sourceLineId}`;
    if (this.entries.includes(source)) throw new ConflictError('DUPLICATE_NUMBER', 'Already costed.');

    const moved = event.type === 'SITE_RECEIPT' ? event.accepted : event.quantity;
    let value;
    if (OUTSIDE.includes(event.from.type)) {
      const unitPrice = opening
        ? event.unitCostCents
        : (await this.orderRecords.getLine(event.orderLineId, session)).netUnitPriceCents;
      value = Money.fromCents(unitPrice).times(amount(moved));
      // D119: opening stock counts only while nothing was bought.
      if (!opening) this.bought.add(event.materialId);
      if (!opening || !this.bought.has(event.materialId)) this.prices.set(event.materialId, unitPrice);
    } else {
      const from = this.#place(at(event.from, event.materialId));
      if (event.quantity > from.quantity) throw new ConflictError('INSUFFICIENT_STOCK', 'Not enough there.');
      // The average cost of what is there.
      value = from.value.portion(amount(moved), amount(from.quantity));
      from.quantity -= moved;
      from.value = from.value.subtract(value);
    }
    const to = this.#place(at(event.to, event.materialId));
    to.quantity += moved;
    to.value = to.value.add(value);
    // Material becomes project cost once: when the site confirms receipt.
    if (event.type === 'SITE_RECEIPT') {
      this.projects.set(event.projectId, (this.projects.get(event.projectId) ?? 0) + value.cents);
    }
    this.entries.push(source);
    return { costEntryId: `cost-${this.entries.length}` };
  }

  // In: material. Out: { unitPriceCents }, the latest purchase price, or null.
  async getExpectedPrice(materialId) {
    const unitPriceCents = this.prices.get(materialId);
    return unitPriceCents === undefined ? null : { unitPriceCents };
  }

  // In: project. Out: the project figures of design/08, section 7, in cents. The fake
  // fills only what the forward flow can change; the others stay 0.
  async getProjectFigures(projectId) {
    const allocated = this.projects.get(projectId) ?? 0;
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
}
