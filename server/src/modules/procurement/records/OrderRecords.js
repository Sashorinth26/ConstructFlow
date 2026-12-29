// What other modules may ask and tell about purchase orders (05_API_CONTRACT.md,
// section 5). Owner: M1. Accepted and billed quantities change only here. Goods receipts
// (M2) call them; invoices, which will too, are not built.
import { OPEN_ORDER_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { purchaseOrderModel } from '../models/purchaseOrder.model.js';
import { requisitionModel } from '../models/requisition.model.js';
import { supplierModel } from '../models/supplier.model.js';

// The supplier has had the order: its delivery charge may still be billed.
const BILLABLE = [...OPEN_ORDER_STATUSES, 'RECEIVED', 'CLOSED_SHORT'];

// design/09, section 4: how much the supplier must still deliver.
export const outstandingOf = (line) =>
  Math.max(0, line.orderedQuantity - line.acceptedQuantity - line.closedQuantity);

// design/09, section 6. For an order that was issued.
export function receivedStatus(lines) {
  if (lines.some((line) => outstandingOf(line) > 0)) {
    return lines.some((line) => line.acceptedQuantity > 0) ? 'PARTLY_RECEIVED' : 'ISSUED';
  }
  return lines.some((line) => line.closedQuantity > 0) ? 'CLOSED_SHORT' : 'RECEIVED';
}

const inTransaction = (session) => {
  if (!session?.inTransaction()) throw new Error('This method needs the session of an open transaction.');
};
const id = (value) => (value ? String(value) : null);

export class OrderRecords {
  #orders;
  #requisitions;
  #suppliers;

  constructor({ connection }) {
    this.#orders = purchaseOrderModel(connection);
    this.#requisitions = requisitionModel(connection);
    this.#suppliers = supplierModel(connection);
  }

  async #findOrder(filter, session) {
    const order = await this.#orders.findOne(filter).session(session ?? null).lean();
    if (!order) throw new NotFoundError();
    return order;
  }

  async #findLine(lineId, session) {
    if (!isObjectIdOrHexString(lineId)) throw new NotFoundError();
    const order = await this.#findOrder({ 'lines._id': lineId }, session);
    return { order, line: order.lines.find((line) => String(line._id) === String(lineId)) };
  }

  // Only if nobody changed the order since it was read (design/09).
  async #save(order, values, session) {
    const result = await this.#orders.updateOne(
      { _id: order._id, version: order.version },
      { $set: { lines: order.lines, ...values }, $inc: { version: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw new ConflictError('OLD_VERSION', 'The order changed. Try again.');
  }

  // The requisition line behind an order line, which keeps what is claimed (D57).
  async #claimOf(order, line, session) {
    const requisition = await this.#requisitions.findById(order.requisitionId).session(session ?? null).lean();
    const claim = requisition.lines.find((entry) => String(entry._id) === String(line.requisitionLineId));
    return { requisition, claim };
  }

  async #saveClaims(requisition, session) {
    await this.#requisitions.updateOne(
      { _id: requisition._id },
      { $set: { lines: requisition.lines }, $inc: { version: 1 } },
      { session },
    );
  }

  async #forReceipt(order, session) {
    const supplier = await this.#suppliers.findById(order.supplierId).session(session ?? null).lean();
    return {
      orderId: String(order._id),
      number: order.number,
      status: order.status,
      warehouseId: String(order.warehouseId),
      issuedAt: order.issuedAt ?? null,
      supplier: { id: String(order.supplierId), code: supplier?.code, name: supplier?.name },
      lines: order.lines.map((line) => ({
        orderLineId: String(line._id),
        siteRequestLineId: id(line.siteRequestLineId),
        materialId: String(line.materialId),
        material: {
          code: line.material.code,
          name: line.material.name,
          unit: line.material.unit,
          decimals: line.material.decimals,
        },
        orderedQuantity: line.orderedQuantity,
        acceptedQuantity: line.acceptedQuantity,
        closedQuantity: line.closedQuantity,
        outstandingQuantity: outstandingOf(line),
      })),
    };
  }

  // In: order. Out: what a goods receipt needs to know about it: number, status, warehouse,
  // day of issue, supplier and lines with their quantities. No price. Read only.
  // Errors: NOT_FOUND.
  async getForReceipt(orderId, session) {
    if (!isObjectIdOrHexString(orderId)) throw new NotFoundError();
    return this.#forReceipt(await this.#findOrder({ _id: orderId }, session), session);
  }

  // The same, for posting a receipt. It writes the order, so that cancelling and closing
  // short at the same moment conflict with the receipt, also when nothing is accepted.
  // Errors: NOT_FOUND, WRONG_STATUS (the order is not open for receiving).
  async lockForReceipt(orderId, session) {
    inTransaction(session);
    if (!isObjectIdOrHexString(orderId)) throw new NotFoundError();
    const order = await this.#orders
      .findOneAndUpdate({ _id: orderId }, { $inc: { receiptLock: 1 } }, { returnDocument: 'after', session })
      .lean();
    if (!order) throw new NotFoundError();
    if (!OPEN_ORDER_STATUSES.includes(order.status)) {
      throw new ConflictError('WRONG_STATUS', 'The order is not open for receiving.');
    }
    return this.#forReceipt(order, session);
  }

  // In: the order line. Out: its price, quantities, request line and project (null for a
  // refill order). Errors: NOT_FOUND.
  async getLine(lineId, session) {
    const { order, line } = await this.#findLine(lineId, session);
    return {
      orderLineId: String(line._id),
      orderId: String(order._id),
      orderStatus: order.status,
      supplierId: String(order.supplierId),
      projectId: id(order.projectId),
      warehouseId: String(order.warehouseId),
      requisitionLineId: String(line.requisitionLineId),
      siteRequestLineId: id(line.siteRequestLineId),
      materialId: String(line.materialId),
      netUnitPriceCents: line.netUnitPriceCents,
      orderedQuantity: line.orderedQuantity,
      acceptedQuantity: line.acceptedQuantity,
      billedQuantity: line.billedQuantity,
      closedQuantity: line.closedQuantity,
    };
  }

  // In: order line, accepted thousandths. Out: { acceptedQuantity, released }, where
  // released is how much active allocation of a site request ended with it (0 for refill,
  // or when the request is closed, D58). Errors: NOT_FOUND, EXCEEDS_ORDER, WRONG_STATUS.
  async addAccepted(lineId, quantity, session) {
    inTransaction(session);
    const { order, line } = await this.#findLine(lineId, session);
    if (!OPEN_ORDER_STATUSES.includes(order.status)) {
      throw new ConflictError('WRONG_STATUS', 'The order is not open for receiving.');
    }
    if (quantity > outstandingOf(line)) {
      throw new ConflictError('EXCEEDS_ORDER', 'More than is left on this order line.');
    }
    const { requisition, claim } = await this.#claimOf(order, line, session);
    const released = Math.min(quantity, claim.claimedQuantity);
    line.acceptedQuantity += quantity;
    line.receivedForRequestQuantity = (line.receivedForRequestQuantity ?? 0) + released;
    await this.#save(order, { status: receivedStatus(order.lines) }, session);
    if (released > 0) {
      claim.claimedQuantity -= released;
      await this.#saveClaims(requisition, session);
    }
    return { acceptedQuantity: line.acceptedQuantity, released };
  }

  // A goods receipt is reversed. In: order line, thousandths, and exactly what that
  // receipt released. Out: { acceptedQuantity, restored }; 0 restored when the line was
  // closed short or the request is closed (D57, D58).
  // Errors: NOT_FOUND, EXCEEDS_ACCEPTED, HAS_DEPENDENT_RECORDS (already billed).
  async removeAccepted(lineId, quantity, released, session) {
    inTransaction(session);
    const { order, line } = await this.#findLine(lineId, session);
    if (quantity > line.acceptedQuantity) {
      throw new ConflictError('EXCEEDS_ACCEPTED', 'More than was accepted.');
    }
    if (line.acceptedQuantity - quantity < line.billedQuantity) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', 'This quantity is already billed.');
    }
    line.acceptedQuantity -= quantity;
    line.receivedForRequestQuantity = Math.max(0, (line.receivedForRequestQuantity ?? 0) - released);
    // A line that was closed short stays closed: the quantity is not expected again.
    const closed = line.closedQuantity > 0;
    if (closed) line.closedQuantity += quantity;
    await this.#save(order, { status: receivedStatus(order.lines) }, session);
    const { requisition, claim } = await this.#claimOf(order, line, session);
    const restored = closed || claim.allocationEnded ? 0 : released;
    if (restored > 0) {
      claim.claimedQuantity += restored;
      await this.#saveClaims(requisition, session);
    }
    return { acceptedQuantity: line.acceptedQuantity, restored };
  }

  // In: order line, billed thousandths. Out: { billedQuantity }.
  // Errors: NOT_FOUND, EXCEEDS_ACCEPTED.
  async addBilled(lineId, quantity, session) {
    inTransaction(session);
    const { order, line } = await this.#findLine(lineId, session);
    if (line.billedQuantity + quantity > line.acceptedQuantity) {
      throw new ConflictError('EXCEEDS_ACCEPTED', 'More than was accepted.');
    }
    line.billedQuantity += quantity;
    await this.#save(order, {}, session);
    return { billedQuantity: line.billedQuantity };
  }

  // An invoice is voided. Errors: NOT_FOUND, EXCEEDS_ACCEPTED (more than was billed).
  async removeBilled(lineId, quantity, session) {
    inTransaction(session);
    const { order, line } = await this.#findLine(lineId, session);
    if (quantity > line.billedQuantity) throw new ConflictError('EXCEEDS_ACCEPTED', 'More than was billed.');
    line.billedQuantity -= quantity;
    await this.#save(order, {}, session);
    return { billedQuantity: line.billedQuantity };
  }

  async #changeDelivery(orderId, change, session) {
    inTransaction(session);
    if (!isObjectIdOrHexString(orderId)) throw new NotFoundError();
    const order = await this.#findOrder({ _id: orderId }, session);
    const billed = order.billedDeliveryCents + change;
    if (billed < 0 || billed > order.deliveryChargeCents) {
      throw new ConflictError('MATCH_FAILED', 'More than the delivery charge of the order.');
    }
    await this.#save(order, { billedDeliveryCents: billed }, session);
    return { unbilledCents: order.deliveryChargeCents - billed };
  }

  // In: order, cents of delivery charge billed. Out: { unbilledCents } of that order.
  // Errors: NOT_FOUND, MATCH_FAILED when more than the ordered charge.
  addBilledDelivery(orderId, cents, session) {
    return this.#changeDelivery(orderId, cents, session);
  }

  // An invoice is voided. Errors: NOT_FOUND, MATCH_FAILED (more than was billed).
  removeBilledDelivery(orderId, cents, session) {
    return this.#changeDelivery(orderId, -cents, session);
  }

  // In: project. Out: { unbilledCents } of its orders, from issue until cancelled, or until
  // nothing more can be billed (D63). Read only.
  async getUnbilledDelivery(projectId, session) {
    const orders = await this.#orders
      .find({ projectId, status: { $in: BILLABLE } })
      .session(session ?? null)
      .lean();
    const unbilledCents = orders
      .filter((order) =>
        order.lines.some((line) => outstandingOf(line) > 0 || line.billedQuantity < line.acceptedQuantity),
      )
      .reduce((sum, order) => sum + order.deliveryChargeCents - order.billedDeliveryCents, 0);
    return { unbilledCents };
  }

  // In: project. Out: { lines: [{ siteRequestLineId, quantity, netUnitPriceCents }] }: what
  // was bought for a site request at the order price and has not reached the site: still to
  // be delivered by an issued order, or accepted into the warehouse for the request. For the
  // budget, which replaces the expected price of exactly this quantity by the order price
  // (design/08, section 13; F070). Read only.
  async getOrderedPrices(projectId, session) {
    const orders = await this.#orders
      .find({ projectId, status: { $in: BILLABLE } })
      .sort({ _id: 1 })
      .session(session ?? null)
      .lean();
    const lines = [];
    for (const order of orders) {
      for (const line of order.lines) {
        if (!line.siteRequestLineId) continue;
        let quantity = line.receivedForRequestQuantity ?? 0;
        if (OPEN_ORDER_STATUSES.includes(order.status)) {
          const { claim } = await this.#claimOf(order, line, session);
          quantity += Math.min(claim.claimedQuantity, outstandingOf(line));
        }
        if (quantity === 0) continue;
        const { netUnitPriceCents } = line;
        lines.push({ siteRequestLineId: String(line.siteRequestLineId), quantity, netUnitPriceCents });
      }
    }
    return { lines };
  }

  // In: warehouse, material. Out: { openQuantity }: outstanding on issued orders minus what
  // is being bought for site requests, for replenishment (design/09). Read only.
  async getOpenRefill(warehouseId, materialId) {
    const orders = await this.#orders.find({ warehouseId, status: { $in: OPEN_ORDER_STATUSES } }).lean();
    let openQuantity = 0;
    for (const order of orders) {
      for (const line of order.lines.filter((entry) => String(entry.materialId) === String(materialId))) {
        const { claim } = await this.#claimOf(order, line);
        openQuantity += outstandingOf(line) - Math.min(claim.claimedQuantity, outstandingOf(line));
      }
    }
    return { openQuantity };
  }

  // In: order. Out: its project's ID, or null (a refill order, or no such order). Read only.
  async projectOf(orderId) {
    const order =
      isObjectIdOrHexString(orderId) && (await this.#orders.findById(orderId).select('projectId').lean());
    return order ? id(order.projectId) : null;
  }

  // Read only, for reconciliation. Out: { orderLines: [{ orderLineId, acceptedQuantity, billedQuantity }] }.
  async getCheckFigures() {
    const orders = await this.#orders.find({}).sort({ _id: 1 }).lean();
    return {
      orderLines: orders.flatMap((order) =>
        order.lines.map(({ _id, acceptedQuantity, billedQuantity }) => ({
          orderLineId: String(_id),
          acceptedQuantity,
          billedQuantity,
        })),
      ),
    };
  }
}
