// Reserving free stock for the shortage of an approved, open site request (D159). Owner: M2.
//
// The unclaimed shortage is what no requisition claims (design/09, section 4):
//   approved - closed - (sent - lost - brought back) - reserved - being bought.
// Reserving never changes a requisition or an order, and no cost or budget figure.
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { ConflictError } from '../../../common/errors/errors.js';
import { logged, saved, stale, text } from '../../../common/records/documentParts.js';
import { OPEN_REQUEST_STATUSES } from './IssueActions.js';

const placesOf = (line) => ({ project: line.projectId, site: line.siteId, warehouse: line.warehouseId });

export class ReservationActions {
  #repeats;
  #audit;
  #scope;
  #projects;
  #requests;
  #stock;

  constructor(services) {
    this.#repeats = services.repeats;
    this.#audit = services.audit;
    this.#scope = services.scope;
    this.#projects = services.projectRecords;
    this.#requests = services.requestRecords;
    this.#stock = services.stockRecords;
  }

  // Each line of one request with the stock of its warehouse. Read only.
  async view(actor, siteRequestId) {
    const lines = await this.#requests.getLines(siteRequestId);
    const [first] = lines;
    await this.#scope.require(actor, placesOf(first));
    const open = OPEN_REQUEST_STATUSES.includes(first.requestStatus);
    return {
      siteRequestId: first.siteRequestId,
      requestNumber: first.requestNumber,
      status: first.requestStatus,
      version: first.requestVersion,
      lines: await Promise.all(
        lines.map(async (line) => {
          const show = (thousandths) => text(thousandths, line.material);
          const stock = await this.#stock.getAvailable(line.warehouseId, line.materialId);
          const unclaimed = open ? line.shortageQuantity : 0;
          return {
            siteRequestLineId: line.siteRequestLineId,
            material: saved(line.material),
            approved: show(line.requestedQuantity),
            sent: show(line.dispatchedQuantity),
            onHand: show(stock.onHandQuantity),
            free: show(stock.availableQuantity),
            reserved: show(line.reservedQuantity),
            buying: show(line.requisitionedQuantity),
            unclaimed: show(unclaimed),
            // The most that can be reserved now.
            canReserve: show(Math.min(unclaimed, stock.availableQuantity)),
          };
        }),
      ),
    };
  }

  // In: { siteRequestLineId, quantity, version }. Both limits are read again inside the
  // transaction. A submit of a requisition or another reservation at the same moment
  // writes the same request or balance, so one of the two repeats and sees the other.
  async reserve(actor, { siteRequestLineId, quantity, version }, requestId, repeat) {
    const found = await this.#requests.getLine(siteRequestLineId);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    const entry = {
      userId: actor.id,
      action: 'siteRequest.reserve',
      recordType: 'siteRequest',
      recordId: found.siteRequestId,
      requestId,
    };
    return logged(this.#audit, entry, () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const line = await this.#requests.getLine(siteRequestLineId, session);
        if (!OPEN_REQUEST_STATUSES.includes(line.requestStatus)) {
          throw new ConflictError('WRONG_STATUS', `${line.requestNumber} is not an approved, open request.`);
        }
        if (line.requestVersion !== version) throw stale();
        // Blocked on hold, like a dispatch. Allowed for an inactive material or warehouse.
        await this.#projects.lockActiveSite(line.siteId, session);
        await this.#stock.lockWarehouse(line.warehouseId, session, { activeOnly: false });
        const asked = Quantity.parse(quantity, { ...line.material, field: 'quantity' }).thousandths;
        if (asked > line.shortageQuantity) {
          const left = text(line.shortageQuantity, line.material);
          throw new ConflictError('EXCEEDS_REQUEST', `Only ${left} is short and not being bought.`);
        }
        const held = {
          siteRequestId: line.siteRequestId,
          siteRequestLineId,
          warehouseId: line.warehouseId,
          materialId: line.materialId,
        };
        const { reservedQuantity } = await this.#stock.reserve(held, asked, session);
        if (reservedQuantity !== asked) {
          throw new ConflictError('INSUFFICIENT_STOCK', `Only ${text(reservedQuantity, line.material)} is free stock.`);
        }
        await this.#requests.addReserved(siteRequestLineId, asked, session);
        const after = await this.#requests.getLine(siteRequestLineId, session);
        await this.#audit.write(
          { ...entry, changes: { after: { material: line.material.code, reserved: text(asked, line.material) } } },
          session,
        );
        return { siteRequestId: line.siteRequestId, siteRequestLineId, version: after.requestVersion };
      }),
    );
  }
}
