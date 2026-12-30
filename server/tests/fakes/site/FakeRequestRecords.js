// Fake of RequestRecords (05_API_CONTRACT.md, section 5). Owner: M3. Deleted at IC2.
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { ConflictError } from '../../../src/common/errors/errors.js';
import { copy, find, requireSession } from '../fake.js';

// design/09, section 4.
const sent = (line) => line.dispatchedQuantity - line.lostQuantity - line.broughtBackQuantity;
const shortage = (line) =>
  Math.max(0, line.requestedQuantity - line.closedQuantity - sent(line) - line.reservedQuantity - line.requisitionedQuantity);

export class FakeRequestRecords {
  // lines: { siteRequestLineId, siteRequestId, requestStatus, siteId, projectId, warehouseId,
  //   materialId, unit, requestedQuantity, expectedUnitPriceCents, requisitionedQuantity,
  //   reservedQuantity, dispatchedQuantity, receivedQuantity, lostQuantity,
  //   broughtBackQuantity, closedQuantity, requestNumber, material: { code, name, unit, decimals } }
  constructor({ lines } = {}) {
    this.lines = copy(lines);
  }

  #line(lineId) {
    return find(this.lines, 'siteRequestLineId', lineId);
  }

  // Adds `quantity` to one field, when the limit allows it.
  #add(lineId, field, quantity, limit, session) {
    requireSession(session);
    const line = this.#line(lineId);
    if (quantity > limit(line)) throw new ConflictError('EXCEEDS_REQUEST', 'More than the request line allows.');
    line[field] += quantity;
    return line;
  }

  #open(line) {
    if (line.requestStatus === 'CLOSED') throw new ConflictError('WRONG_STATUS', 'The request is closed.');
  }

  // In: request line. Out: all its quantities, its material, site, project, request number
  // and shortageQuantity.
  // Errors: NOT_FOUND.
  async getLine(lineId) {
    const { unit, ...line } = this.#line(lineId);
    void unit;
    return { ...line, requestVersion: line.requestVersion ?? 1, shortageQuantity: shortage(line) };
  }

  // Every line of one request, each as getLine gives it. Errors: NOT_FOUND.
  async getLines(siteRequestId) {
    find(this.lines, 'siteRequestId', siteRequestId);
    const mine = this.lines.filter((line) => line.siteRequestId === siteRequestId);
    return Promise.all(mine.map((line) => this.getLine(line.siteRequestLineId)));
  }

  // Goods are now being bought. In: line, thousandths. Out: { shortageQuantity } left.
  // Errors: EXCEEDS_REQUEST (more than the shortage), WRONG_STATUS (request closed).
  async addRequisitioned(lineId, quantity, session) {
    this.#open(this.#line(lineId));
    return { shortageQuantity: shortage(this.#add(lineId, 'requisitionedQuantity', quantity, shortage, session)) };
  }

  // No longer being bought. In: line, exactly what was released (D57). Out:
  // { shortageQuantity }. Errors: EXCEEDS_REQUEST, WRONG_STATUS (request closed).
  async removeRequisitioned(lineId, quantity, session) {
    requireSession(session);
    const line = this.#line(lineId);
    this.#open(line);
    if (quantity > line.requisitionedQuantity) throw new ConflictError('EXCEEDS_REQUEST', 'More than is being bought.');
    line.requisitionedQuantity -= quantity;
    return { shortageQuantity: shortage(line) };
  }

  // Now reserved for the request. In: line, thousandths. Out: { shortageQuantity }.
  // Errors: EXCEEDS_REQUEST (more than the shortage).
  async addReserved(lineId, quantity, session) {
    return { shortageQuantity: shortage(this.#add(lineId, 'reservedQuantity', quantity, shortage, session)) };
  }

  // A reservation was used or released. Out: { shortageQuantity }.
  // Errors: EXCEEDS_REQUEST (more than is reserved).
  async removeReserved(lineId, quantity, session) {
    requireSession(session);
    const line = this.#line(lineId);
    if (quantity > line.reservedQuantity) throw new ConflictError('EXCEEDS_REQUEST', 'More than is reserved.');
    line.reservedQuantity -= quantity;
    return { shortageQuantity: shortage(line) };
  }

  // Sent to the site. Out: { openQuantity } that can still be sent. M2 removes the
  // reservation first. Errors: EXCEEDS_REQUEST.
  async addDispatched(lineId, quantity, session) {
    const toSend = (line) => line.requestedQuantity - line.closedQuantity - sent(line);
    return { openQuantity: toSend(this.#add(lineId, 'dispatchedQuantity', quantity, toSend, session)) };
  }

  // A dispatch is reversed. Of a closed request the quantity is given up. Out:
  // { openQuantity } that can still be sent. Errors: EXCEEDS_REQUEST.
  async removeDispatched(lineId, quantity, session) {
    requireSession(session);
    const line = this.#line(lineId);
    if (quantity > line.dispatchedQuantity - line.lostQuantity - line.receivedQuantity) {
      throw new ConflictError('EXCEEDS_REQUEST', 'More than is on the way.');
    }
    line.dispatchedQuantity -= quantity;
    if (line.requestStatus === 'CLOSED') line.closedQuantity += quantity;
    return { openQuantity: line.requestedQuantity - line.closedQuantity - sent(line) };
  }

  // Confirmed at the site. Out: { openQuantity } still on the way.
  // Errors: EXCEEDS_REQUEST (more than is on the way).
  async addReceived(lineId, quantity, session) {
    const onTheWay = (line) => line.dispatchedQuantity - line.lostQuantity - line.receivedQuantity;
    return { openQuantity: onTheWay(this.#add(lineId, 'receivedQuantity', quantity, onTheWay, session)) };
  }

  // In: line, price of one unit in cents. Out: {}. Errors: NOT_FOUND.
  async setExpectedPrice(lineId, cents, session) {
    requireSession(session);
    this.#line(lineId).expectedUnitPriceCents = cents;
    return {};
  }

  // In: project. Out: { committedCents }: undelivered quantity x expected price, of
  // approved requests (design/08, section 13).
  async getCommitted(projectId) {
    let total = Money.zero();
    for (const line of this.lines) {
      if (line.projectId !== projectId || !['APPROVED', 'PARTLY_DELIVERED', 'CLOSED'].includes(line.requestStatus)) continue;
      const open = line.requestedQuantity - line.closedQuantity - line.receivedQuantity;
      const quantity = Quantity.fromThousandths(Math.max(0, open), { unit: line.unit });
      total = total.add(Money.fromCents(line.expectedUnitPriceCents).times(quantity));
    }
    return { committedCents: total.cents };
  }

  // Read only, for reconciliation. Out: { requestLines: [{ siteRequestLineId,
  // requisitionedQuantity, reservedQuantity }] }.
  async getCheckFigures() {
    return {
      requestLines: this.lines.map(({ siteRequestLineId, requisitionedQuantity, reservedQuantity }) => ({
        siteRequestLineId,
        requisitionedQuantity,
        reservedQuantity,
      })),
    };
  }
}
