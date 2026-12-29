// Fake of OrderRecords (05_API_CONTRACT.md, section 5). Owner: M1. Deleted at IC2.
import { ConflictError } from '../../../src/common/errors/errors.js';
import { copy, find, requireSession } from '../fake.js';

const OPEN = ['ISSUED', 'PARTLY_RECEIVED'];
const BILLABLE = [...OPEN, 'RECEIVED', 'CLOSED_SHORT'];
const outstanding = (line) => Math.max(0, line.orderedQuantity - line.acceptedQuantity - line.closedQuantity);

export class FakeOrderRecords {
  // orders: { orderId, status, supplierId, projectId, warehouseId, deliveryChargeCents, billedDeliveryCents }
  // lines:  { orderLineId, orderId, requisitionLineId, siteRequestLineId, materialId, netUnitPriceCents,
  //           orderedQuantity, acceptedQuantity, billedQuantity, closedQuantity, claimedQuantity }
  constructor({ orders, lines } = {}) {
    this.orders = copy(orders);
    this.lines = copy(lines);
  }

  #linesOf(order) {
    return this.lines.filter((line) => line.orderId === order.orderId);
  }

  #receivedStatus(order) {
    const lines = this.#linesOf(order);
    if (lines.some((line) => outstanding(line) > 0)) {
      return lines.some((line) => line.acceptedQuantity > 0) ? 'PARTLY_RECEIVED' : 'ISSUED';
    }
    return lines.some((line) => line.closedQuantity > 0) ? 'CLOSED_SHORT' : 'RECEIVED';
  }

  // In: the order line. Out: its price, quantities, request line and project (null for a
  // refill order). Errors: NOT_FOUND.
  async getLine(lineId) {
    const line = find(this.lines, 'orderLineId', lineId);
    const order = find(this.orders, 'orderId', line.orderId);
    const { claimedQuantity, ...fields } = line;
    void claimedQuantity; // belongs to the requisition line, not to the order
    return {
      ...fields,
      orderStatus: order.status,
      supplierId: order.supplierId,
      projectId: order.projectId,
      warehouseId: order.warehouseId,
    };
  }

  // In: order line, accepted thousandths. Out: { acceptedQuantity, released }, where
  // released is how much active allocation of a site request ended with it (0 for refill,
  // or when the request is closed, D58). Errors: NOT_FOUND, EXCEEDS_ORDER, WRONG_STATUS.
  async addAccepted(lineId, quantity, session) {
    requireSession(session);
    const line = find(this.lines, 'orderLineId', lineId);
    const order = find(this.orders, 'orderId', line.orderId);
    if (!OPEN.includes(order.status)) throw new ConflictError('WRONG_STATUS', 'The order is not open for receiving.');
    if (quantity > outstanding(line)) throw new ConflictError('EXCEEDS_ORDER', 'More than is left on this order line.');
    const released = Math.min(quantity, line.claimedQuantity);
    line.claimedQuantity -= released;
    line.acceptedQuantity += quantity;
    order.status = this.#receivedStatus(order);
    return { acceptedQuantity: line.acceptedQuantity, released };
  }

  // A goods receipt is reversed. Out: { acceptedQuantity, restored }; 0 restored for a
  // line that was closed short. Errors: NOT_FOUND, EXCEEDS_ACCEPTED, HAS_DEPENDENT_RECORDS.
  async removeAccepted(lineId, quantity, released, session) {
    requireSession(session);
    const line = find(this.lines, 'orderLineId', lineId);
    const order = find(this.orders, 'orderId', line.orderId);
    if (quantity > line.acceptedQuantity) throw new ConflictError('EXCEEDS_ACCEPTED', 'More than was accepted.');
    if (line.acceptedQuantity - quantity < line.billedQuantity) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'This quantity is already billed.');
    }
    line.acceptedQuantity -= quantity;
    const closed = line.closedQuantity > 0;
    if (closed) line.closedQuantity += quantity;
    order.status = this.#receivedStatus(order);
    const restored = closed ? 0 : released;
    line.claimedQuantity += restored;
    return { acceptedQuantity: line.acceptedQuantity, restored };
  }

  // In: order line, billed thousandths. Out: { billedQuantity }.
  // Errors: NOT_FOUND, EXCEEDS_ACCEPTED.
  async addBilled(lineId, quantity, session) {
    requireSession(session);
    const line = find(this.lines, 'orderLineId', lineId);
    if (line.billedQuantity + quantity > line.acceptedQuantity) {
      throw new ConflictError('EXCEEDS_ACCEPTED', 'More than was accepted.');
    }
    line.billedQuantity += quantity;
    return { billedQuantity: line.billedQuantity };
  }

  // An invoice is voided. Errors: NOT_FOUND, EXCEEDS_ACCEPTED (more than was billed).
  async removeBilled(lineId, quantity, session) {
    requireSession(session);
    const line = find(this.lines, 'orderLineId', lineId);
    if (quantity > line.billedQuantity) throw new ConflictError('EXCEEDS_ACCEPTED', 'More than was billed.');
    line.billedQuantity -= quantity;
    return { billedQuantity: line.billedQuantity };
  }

  #delivery(orderId, change) {
    const order = find(this.orders, 'orderId', orderId);
    const billed = order.billedDeliveryCents + change;
    if (billed < 0 || billed > order.deliveryChargeCents) {
      throw new ConflictError('MATCH_FAILED', 'More than the delivery charge of the order.');
    }
    order.billedDeliveryCents = billed;
    return { unbilledCents: order.deliveryChargeCents - billed };
  }

  // In: order, cents of delivery charge billed. Out: { unbilledCents } of that order.
  // Errors: NOT_FOUND, MATCH_FAILED when more than the ordered charge.
  async addBilledDelivery(orderId, cents, session) {
    requireSession(session);
    return this.#delivery(orderId, cents);
  }

  // An invoice is voided. Errors: NOT_FOUND, MATCH_FAILED (more than was billed).
  async removeBilledDelivery(orderId, cents, session) {
    requireSession(session);
    return this.#delivery(orderId, -cents);
  }

  // In: project. Out: { unbilledCents } of its orders, from issue until cancelled, or until
  // nothing more can be billed (D63).
  async getUnbilledDelivery(projectId) {
    const unbilledCents = this.orders
      .filter((order) => order.projectId === projectId && BILLABLE.includes(order.status))
      .filter((order) =>
        this.#linesOf(order).some((line) => outstanding(line) > 0 || line.billedQuantity < line.acceptedQuantity),
      )
      .reduce((sum, order) => sum + order.deliveryChargeCents - order.billedDeliveryCents, 0);
    return { unbilledCents };
  }

  // In: project. Out: { lines } that issued orders still have to deliver for a site
  // request, with their order price. Read only.
  async getOrderedPrices(projectId) {
    const lines = this.orders
      .filter((order) => order.projectId === projectId && OPEN.includes(order.status))
      .flatMap((order) => this.#linesOf(order))
      .filter((line) => line.siteRequestLineId)
      .map((line) => ({
        siteRequestLineId: line.siteRequestLineId,
        quantity: Math.min(line.claimedQuantity, outstanding(line)),
        netUnitPriceCents: line.netUnitPriceCents,
      }))
      .filter((line) => line.quantity > 0);
    return { lines };
  }

  // In: warehouse, material. Out: { openQuantity } outstanding and not for a site request.
  async getOpenRefill(warehouseId, materialId) {
    const openQuantity = this.orders
      .filter((order) => order.warehouseId === warehouseId && OPEN.includes(order.status))
      .flatMap((order) => this.#linesOf(order))
      .filter((line) => line.materialId === materialId)
      .reduce((sum, line) => sum + outstanding(line) - Math.min(line.claimedQuantity, outstanding(line)), 0);
    return { openQuantity };
  }

  // In: order. Out: its project's ID, or null. Read only.
  async projectOf(orderId) {
    return this.orders.find((order) => order.orderId === orderId)?.projectId ?? null;
  }

  // Read only, for reconciliation. Out: { orderLines: [{ orderLineId, acceptedQuantity, billedQuantity }] }.
  async getCheckFigures() {
    return {
      orderLines: this.lines.map(({ orderLineId, acceptedQuantity, billedQuantity }) => ({
        orderLineId,
        acceptedQuantity,
        billedQuantity,
      })),
    };
  }
}
