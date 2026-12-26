// Fake of OrderRecords (05_API_CONTRACT.md, section 5). Owner: M1. Deleted at IC2.
import { ConflictError } from '../../../src/common/errors/errors.js';
import { copy, find, requireSession } from '../fake.js';

export class FakeOrderRecords {
  // orders: { orderId, status, supplierId, projectId, warehouseId, deliveryChargeCents, billedDeliveryCents }
  // lines:  { orderLineId, orderId, requisitionLineId, siteRequestLineId, materialId, netUnitPriceCents,
  //           orderedQuantity, acceptedQuantity, billedQuantity, closedQuantity, claimedQuantity }
  constructor({ orders, lines } = {}) {
    this.orders = copy(orders);
    this.lines = copy(lines);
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
    if (!['ISSUED', 'PARTLY_RECEIVED'].includes(order.status)) {
      throw new ConflictError('WRONG_STATUS', 'The order is not open for receiving.');
    }
    if (line.acceptedQuantity + quantity > line.orderedQuantity - line.closedQuantity) {
      throw new ConflictError('EXCEEDS_ORDER', 'More than is left on this order line.');
    }
    const released = Math.min(quantity, line.claimedQuantity);
    line.claimedQuantity -= released;
    line.acceptedQuantity += quantity;
    const complete = this.lines
      .filter((other) => other.orderId === order.orderId)
      .every((other) => other.acceptedQuantity >= other.orderedQuantity - other.closedQuantity);
    order.status = complete ? 'RECEIVED' : 'PARTLY_RECEIVED';
    return { acceptedQuantity: line.acceptedQuantity, released };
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

  // In: order, cents of delivery charge billed. Out: { unbilledCents } of that order.
  // Errors: NOT_FOUND, MATCH_FAILED when more than the ordered charge.
  async addBilledDelivery(orderId, cents, session) {
    requireSession(session);
    const order = find(this.orders, 'orderId', orderId);
    if (order.billedDeliveryCents + cents > order.deliveryChargeCents) {
      throw new ConflictError('MATCH_FAILED', 'More than the delivery charge of the order.');
    }
    order.billedDeliveryCents += cents;
    return { unbilledCents: order.deliveryChargeCents - order.billedDeliveryCents };
  }

  // In: project. Out: { unbilledCents } of its orders, from issue until cancelled, or until
  // nothing more can be billed (D63).
  async getUnbilledDelivery(projectId) {
    const counts = (order) => {
      if (order.projectId !== projectId || ['DRAFT', 'SUBMITTED', 'APPROVED', 'CANCELLED'].includes(order.status)) {
        return false;
      }
      return this.lines
        .filter((line) => line.orderId === order.orderId)
        .some((line) => line.acceptedQuantity < line.orderedQuantity - line.closedQuantity || line.billedQuantity < line.acceptedQuantity);
    };
    const unbilledCents = this.orders
      .filter(counts)
      .reduce((sum, order) => sum + order.deliveryChargeCents - order.billedDeliveryCents, 0);
    return { unbilledCents };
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
