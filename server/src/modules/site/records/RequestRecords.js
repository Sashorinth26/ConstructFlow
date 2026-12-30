// What other modules may ask and tell about site requests (05_API_CONTRACT.md, section 5).
// Owner: M3. The quantities of a request line change only here or in SiteRequestActions.
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { materialPlanModel } from '../models/materialPlan.model.js';
import { siteRequestModel } from '../models/siteRequest.model.js';

const OPEN = ['APPROVED', 'PARTLY_DELIVERED'];
// A closed request commits only what is still on the way to its site.
const COMMITTED = [...OPEN, 'CLOSED'];
// Any unit with three decimals: the value depends only on the thousandths.
const amount = (thousandths) => Quantity.fromThousandths(thousandths, { unit: 'KG' });

// design/09, section 4.
const sent = (line) => line.dispatchedQuantity - line.lostQuantity - line.broughtBackQuantity;
export const shortageOf = (line) =>
  Math.max(0, line.requestedQuantity - line.closedQuantity - sent(line) - line.reservedQuantity - line.requisitionedQuantity);
const toSend = (line) => line.requestedQuantity - line.closedQuantity - sent(line);
// Sent and not yet received, lost or brought back: also what is missing without a decision.
export const onTheWay = (line) =>
  line.dispatchedQuantity - line.lostQuantity - line.broughtBackQuantity - line.receivedQuantity;
// The status of a request after the site received goods, or a receipt was reversed.
const deliveryStatus = (request) => {
  if (![...OPEN, 'DELIVERED'].includes(request.status)) return request.status;
  if (request.lines.every((line) => line.receivedQuantity >= line.requestedQuantity - line.closedQuantity)) {
    return 'DELIVERED';
  }
  return request.lines.some((line) => line.receivedQuantity > 0) ? 'PARTLY_DELIVERED' : 'APPROVED';
};

const requireOpen = (request) => {
  if (request.status === 'CLOSED') throw new ConflictError('WRONG_STATUS', 'The request is closed.');
};

export class RequestRecords {
  #requests;
  #plans;

  constructor({ connection }) {
    this.#requests = siteRequestModel(connection);
    this.#plans = materialPlanModel(connection);
  }

  async #find(lineId, session) {
    const request =
      isObjectIdOrHexString(lineId) &&
      (await this.#requests.findOne({ 'lines._id': lineId }).session(session ?? null).lean());
    if (!request) throw new NotFoundError();
    return { request, line: request.lines.find((line) => String(line._id) === String(lineId)) };
  }

  // Changes one line, only if nobody changed the request since it was read (design/09).
  async #change(lineId, session, change, status) {
    if (!session?.inTransaction()) throw new Error('This method needs the session of an open transaction.');
    const { request, line } = await this.#find(lineId, session);
    change(line, request);
    const result = await this.#requests.updateOne(
      { _id: request._id, version: request.version },
      { $set: { lines: request.lines, ...(status ? { status: status(request) } : {}) }, $inc: { version: 1 } },
      { session },
    );
    if (result.matchedCount !== 1) throw new ConflictError('OLD_VERSION', 'The request changed. Try again.');
    return line;
  }

  // Adds to one field, when the limit allows it.
  #add(lineId, field, quantity, limit, session, more = {}) {
    return this.#change(
      lineId,
      session,
      (line, request) => {
        if (more.open) requireOpen(request);
        if (quantity > limit(line)) throw new ConflictError('EXCEEDS_REQUEST', 'More than the request line allows.');
        line[field] += quantity;
      },
      more.status,
    );
  }

  // In: request line. Out: all its quantities, the material as saved on the line, site,
  // project, warehouse, request number and status, and shortageQuantity. Errors: NOT_FOUND.
  async getLine(lineId, session) {
    const { request, line } = await this.#find(lineId, session);
    const { _id, material, planHeldQuantity, ...quantities } = line;
    void planHeldQuantity;
    const { code, name, unit, decimals } = material;
    return {
      ...quantities,
      material: { code, name, unit, decimals },
      requestNumber: request.number,
      siteRequestLineId: String(_id),
      siteRequestId: String(request._id),
      requestStatus: request.status,
      requestVersion: request.version,
      siteId: String(request.siteId),
      projectId: String(request.projectId),
      warehouseId: String(request.warehouseId),
      materialId: String(line.materialId),
      planLineId: String(line.planLineId),
      shortageQuantity: shortageOf(line),
    };
  }

  // Every line of one request, each as getLine gives it. Read only. Errors: NOT_FOUND.
  async getLines(siteRequestId, session) {
    const request =
      isObjectIdOrHexString(siteRequestId) && (await this.#requests.findById(siteRequestId).session(session ?? null).lean());
    if (!request) throw new NotFoundError();
    const lines = [];
    for (const line of request.lines) lines.push(await this.getLine(String(line._id), session));
    return lines;
  }

  // Goods are now being bought. In: line, thousandths. Out: { shortageQuantity } left.
  // Errors: EXCEEDS_REQUEST (more than the shortage), WRONG_STATUS (request closed).
  async addRequisitioned(lineId, quantity, session) {
    const line = await this.#add(lineId, 'requisitionedQuantity', quantity, shortageOf, session, { open: true });
    return { shortageQuantity: shortageOf(line) };
  }

  // No longer being bought. In: line, exactly what was released (D57).
  // Errors: EXCEEDS_REQUEST, WRONG_STATUS (request closed).
  async removeRequisitioned(lineId, quantity, session) {
    const line = await this.#change(lineId, session, (found, request) => {
      requireOpen(request);
      if (quantity > found.requisitionedQuantity) {
        throw new ConflictError('EXCEEDS_REQUEST', 'More than is being bought.');
      }
      found.requisitionedQuantity -= quantity;
    });
    return { shortageQuantity: shortageOf(line) };
  }

  // Now reserved for the request. Errors: EXCEEDS_REQUEST (more than the shortage).
  async addReserved(lineId, quantity, session) {
    const line = await this.#add(lineId, 'reservedQuantity', quantity, shortageOf, session);
    return { shortageQuantity: shortageOf(line) };
  }

  // A reservation was used or released. Errors: EXCEEDS_REQUEST (more than is reserved).
  async removeReserved(lineId, quantity, session) {
    const line = await this.#change(lineId, session, (found) => {
      if (quantity > found.reservedQuantity) throw new ConflictError('EXCEEDS_REQUEST', 'More than is reserved.');
      found.reservedQuantity -= quantity;
    });
    return { shortageQuantity: shortageOf(line) };
  }

  // Sent to the site. Out: { openQuantity } that can still be sent. M2 removes the
  // reservation first. Errors: EXCEEDS_REQUEST.
  async addDispatched(lineId, quantity, session) {
    const line = await this.#add(lineId, 'dispatchedQuantity', quantity, toSend, session);
    return { openQuantity: toSend(line) };
  }

  // A dispatch is reversed: only what the site has not confirmed. Of a closed request the
  // quantity is given up, not short again (design/09, section 4), and returns to the plan.
  // Out: { openQuantity } that can still be sent. Errors: EXCEEDS_REQUEST (more than is on
  // the way).
  async removeDispatched(lineId, quantity, session) {
    let givenUp = false;
    const line = await this.#change(lineId, session, (found, request) => {
      if (quantity > onTheWay(found)) throw new ConflictError('EXCEEDS_REQUEST', 'More than is on the way.');
      found.dispatchedQuantity -= quantity;
      if (request.status === 'CLOSED') {
        found.closedQuantity += quantity;
        givenUp = true;
      }
    });
    if (givenUp) await this.#giveBackToPlan(lineId, quantity, session);
    return { openQuantity: toSend(line) };
  }

  // What a closed request no longer needs leaves the plan, once (D117).
  async #giveBackToPlan(lineId, quantity, session) {
    const { request, line } = await this.#find(lineId, session);
    const back = Math.min(line.planHeldQuantity ?? 0, quantity);
    if (back === 0) return;
    const plan = await this.#plans.findById(request.materialPlanId).session(session).lean();
    plan.lines.find((entry) => String(entry._id) === String(line.planLineId)).requestedQuantity -= back;
    line.planHeldQuantity -= back;
    await this.#requests.updateOne({ _id: request._id }, { $set: { lines: request.lines } }, { session });
    const result = await this.#plans.updateOne(
      { _id: plan._id, version: plan.version },
      { $set: { lines: plan.lines } },
      { session },
    );
    if (result.matchedCount !== 1) throw new ConflictError('OLD_VERSION', 'The plan changed. Try again.');
  }

  // Confirmed at the site: the request becomes partly delivered or delivered by itself.
  // Out: { openQuantity } still on the way. Errors: EXCEEDS_REQUEST.
  async addReceived(lineId, quantity, session) {
    const line = await this.#add(lineId, 'receivedQuantity', quantity, onTheWay, session, { status: deliveryStatus });
    return { openQuantity: onTheWay(line) };
  }

  // A site receipt is reversed: the goods are on the way again.
  // Out: { openQuantity } on the way. Errors: EXCEEDS_REQUEST (more than was received).
  async removeReceived(lineId, quantity, session) {
    const line = await this.#change(
      lineId,
      session,
      (found) => {
        if (quantity > found.receivedQuantity) throw new ConflictError('EXCEEDS_REQUEST', 'More than was received.');
        found.receivedQuantity -= quantity;
      },
      deliveryStatus,
    );
    return { openQuantity: onTheWay(line) };
  }

  // Missing goods leave "on the way": lost, or brought back to the warehouse. Of a closed
  // request they are given up and go back to the plan, once (D58, F089).
  async #settle(lineId, field, quantity, session) {
    let givenUp = false;
    const line = await this.#change(lineId, session, (found, request) => {
      if (quantity > onTheWay(found)) throw new ConflictError('EXCEEDS_REQUEST', 'More than is on the way.');
      found[field] += quantity;
      if (request.status === 'CLOSED') {
        found.closedQuantity += quantity;
        givenUp = true;
      }
    });
    if (givenUp) await this.#giveBackToPlan(lineId, quantity, session);
    return { openQuantity: toSend(line) };
  }

  // Out: { openQuantity } that can still be sent. Errors: EXCEEDS_REQUEST.
  async addLost(lineId, quantity, session) {
    return this.#settle(lineId, 'lostQuantity', quantity, session);
  }

  // As addLost, for found goods that are back in the warehouse.
  async addBroughtBack(lineId, quantity, session) {
    return this.#settle(lineId, 'broughtBackQuantity', quantity, session);
  }

  // An authorized loss is reversed: the goods are on the way again. Refused when what was
  // short is meanwhile reserved, being bought or sent again, or, for a closed request, when
  // the plan has no room to hold it again. Out: { openQuantity }. Errors: EXCEEDS_REQUEST.
  async removeLost(lineId, quantity, session) {
    const taken = () =>
      new ConflictError('EXCEEDS_REQUEST', 'These goods were meanwhile reserved, bought, sent or planned again.');
    let closed = false;
    const line = await this.#change(lineId, session, (found, request) => {
      if (quantity > found.lostQuantity) throw taken();
      found.lostQuantity -= quantity;
      closed = request.status === 'CLOSED';
      if (closed) {
        if (quantity > found.closedQuantity) throw taken();
        found.closedQuantity -= quantity;
      }
      const short =
        found.requestedQuantity - found.closedQuantity - sent(found) - found.reservedQuantity - found.requisitionedQuantity;
      if (short < 0) throw taken();
    });
    if (closed) await this.#takeFromPlan(lineId, quantity, session, taken);
    return { openQuantity: toSend(line) };
  }

  // The reverse of #giveBackToPlan.
  async #takeFromPlan(lineId, quantity, session, refused) {
    const { request, line } = await this.#find(lineId, session);
    const plan = await this.#plans.findById(request.materialPlanId).session(session).lean();
    const planned = plan.lines.find((entry) => String(entry._id) === String(line.planLineId));
    if (planned.requestedQuantity + quantity > planned.plannedQuantity) throw refused();
    planned.requestedQuantity += quantity;
    line.planHeldQuantity += quantity;
    await this.#requests.updateOne({ _id: request._id }, { $set: { lines: request.lines } }, { session });
    const result = await this.#plans.updateOne(
      { _id: plan._id, version: plan.version },
      { $set: { lines: plan.lines } },
      { session },
    );
    if (result.matchedCount !== 1) throw new ConflictError('OLD_VERSION', 'The plan changed. Try again.');
  }

  // In: line, price of one unit in cents. Errors: NOT_FOUND.
  async setExpectedPrice(lineId, cents, session) {
    await this.#change(lineId, session, (line) => {
      line.expectedUnitPriceCents = cents;
    });
    return {};
  }

  // In: project, and ordered: [{ siteRequestLineId, quantity, netUnitPriceCents }] of
  // issued orders (M1). Out: { committedCents }: undelivered quantity of approved requests,
  // the ordered part at its order price and the rest at the expected price, each quantity
  // once (design/08, section 13). Read only.
  async getCommitted(projectId, session, ordered = []) {
    const requests = await this.#requests
      .find({ projectId, status: { $in: COMMITTED } })
      .session(session ?? null)
      .lean();
    let total = Money.zero();
    for (const line of requests.flatMap((request) => request.lines)) {
      let open = Math.max(0, line.requestedQuantity - line.closedQuantity - line.receivedQuantity);
      for (const order of ordered.filter((entry) => entry.siteRequestLineId === String(line._id))) {
        const quantity = Math.min(order.quantity, open);
        total = total.add(Money.fromCents(order.netUnitPriceCents).times(amount(quantity)));
        open -= quantity;
      }
      total = total.add(Money.fromCents(line.expectedUnitPriceCents).times(amount(open)));
    }
    return { committedCents: total.cents };
  }

  // Read only, for reconciliation. Out: { requestLines: [{ siteRequestLineId,
  // requisitionedQuantity, reservedQuantity }] }.
  async getCheckFigures() {
    const requests = await this.#requests.find({}).sort({ _id: 1 }).lean();
    return {
      requestLines: requests.flatMap((request) =>
        request.lines.map(({ _id, requisitionedQuantity, reservedQuantity }) => ({
          siteRequestLineId: String(_id),
          requisitionedQuantity,
          reservedQuantity,
        })),
      ),
    };
  }
}
