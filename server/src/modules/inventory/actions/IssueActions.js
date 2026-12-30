// Material issues (M2.4). Owner: M2.
//
// The storekeeper prepares a draft, a warehouse manager dispatches it, another one reverses
// it (D32, D52). Dispatching and reversing are each one transaction over three modules:
// stock and reservation (M2), the request line (M3) and the value (M4).
//
// A dispatch sends only what is reserved for the request line. The goods are then in
// transit: not in the warehouse, not at the site, and not yet a project cost. The site
// receipt (M3) confirms them; an issue with a replacesDiscrepancyId sends again what was
// lost or brought back (D166).
//
// No answer, audit entry or error of this file holds a cost: it has none. M4 works the
// value out itself.
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { DECIDED_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError, NotFoundError } from '../../../common/errors/errors.js';
import { fieldError, logged, readRecord, saved, stale, text, workedOn } from '../../../common/records/documentParts.js';
import { materialIssueModel } from '../models/materialIssue.model.js';
import { transitDiscrepancyModel } from '../models/transitDiscrepancy.model.js';

const PLACES = ['project', 'site', 'warehouse'];
export const placesOf = (record) => ({ project: record.projectId, site: record.siteId, warehouse: record.warehouseId });
export const OPEN_REQUEST_STATUSES = ['APPROVED', 'PARTLY_DELIVERED'];
const brief = (record) => ({ id: String(record._id), status: record.status, version: record.version });
const sourceOf = (record, line) => ({ sourceType: 'ISS', sourceId: record._id, sourceLineId: line._id });
// What the services of M3 take to hold and release stock.
const held = (record, line) => ({
  siteRequestId: record.siteRequestId,
  siteRequestLineId: String(line.requestLineId),
  warehouseId: record.warehouseId,
  materialId: line.materialId,
});

const shown = (record) => ({
  number: record.number,
  vehicleNumber: record.vehicleNumber,
  lines: record.lines.map((line) => ({ material: line.material.code, quantity: text(line.dispatchedQuantity, line.material) })),
});

const requireOpenRequest = (line) => {
  if (!OPEN_REQUEST_STATUSES.includes(line.requestStatus)) {
    throw new ConflictError('WRONG_STATUS', `${line.requestNumber} is not an approved, open request.`);
  }
};

export class IssueActions {
  #issues;
  #discrepancies;
  #transactions;
  #repeats;
  #audit;
  #numbers;
  #history;
  #scope;
  #projects;
  #requests;
  #stock;
  #costing;
  #now;
  #status;

  constructor(services) {
    const { connection, audit, scope, now = () => new Date() } = services;
    this.#issues = materialIssueModel(connection);
    this.#discrepancies = transitDiscrepancyModel(connection);
    this.#transactions = services.transactions;
    this.#repeats = services.repeats;
    this.#audit = audit;
    this.#numbers = services.numbers;
    this.#history = services.history;
    this.#scope = scope;
    this.#projects = services.projectRecords;
    this.#requests = services.requestRecords;
    this.#stock = services.stockRecords;
    this.#costing = services.costing;
    this.#now = now;

    const action = (name, from, to, more) => ({
      permission: `inventory.issue.${name}`,
      from,
      to,
      otherPerson: true,
      versioned: true,
      ...more,
    });
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'materialIssue',
        scope: { places: PLACES, of: placesOf },
        actions: {
          dispatch: action('dispatch', ['DRAFT'], 'DISPATCHED'),
          reverse: action('reverse', ['DISPATCHED'], 'REVERSED', { reason: true }),
        },
      },
    );
  }

  async prepare() {
    await this.#issues.init();
  }

  // The request lines of the input, all of this request. The access check comes first.
  async #requestLines(actor, siteRequestId, lines, session) {
    const found = [];
    for (const [index, entry] of lines.entries()) {
      const at = `lines.${index}.requestLineId`;
      let line;
      try {
        line = await this.#requests.getLine(entry.requestLineId, session);
      } catch (error) {
        if (!(error instanceof NotFoundError)) throw error;
        throw fieldError(at, 'Choose a line of the request.');
      }
      await this.#scope.require(actor, { project: line.projectId, site: line.siteId, warehouse: line.warehouseId });
      if (line.siteRequestId !== siteRequestId) throw fieldError(at, 'Choose a line of the request.');
      if (found.some((other) => other.siteRequestLineId === line.siteRequestLineId)) {
        throw fieldError(at, 'A material appears once in an issue.');
      }
      found.push(line);
    }
    return found;
  }

  // A draft asks for no more than is reserved now. It holds nothing: the dispatch checks
  // again.
  #lines(input, requestLines) {
    return input.map((entry, index) => {
      const line = requestLines[index];
      const quantity = Quantity.parse(entry.quantity, { ...line.material, field: `lines.${index}.quantity` });
      if (quantity.thousandths > line.reservedQuantity) {
        const message = `Only ${text(line.reservedQuantity, line.material)} is reserved for the request.`;
        throw fieldError(`lines.${index}.quantity`, message);
      }
      return {
        requestLineId: line.siteRequestLineId,
        materialId: line.materialId,
        material: line.material,
        dispatchedQuantity: quantity.thousandths,
      };
    });
  }

  // A correct entry names the reversed dispatch of the same request (design/02).
  async #requireCorrectable(correctsId, siteRequestId, session) {
    const original = await this.#issues.findById(correctsId).session(session).lean();
    if (!original || String(original.siteRequestId) !== String(siteRequestId) || original.status !== 'REVERSED') {
      throw fieldError('correctsId', 'Name a reversed dispatch of the same request.');
    }
  }

  // A replacement covers one missing delivery: its one line, at most the missing quantity,
  // and only after the finance decision (D166, design/08, section 5).
  async #requireReplacement(replacesDiscrepancyId, siteRequestId, lines, session) {
    const record = await this.#discrepancies.findById(replacesDiscrepancyId).session(session).lean();
    if (!record || String(record.siteRequestId) !== String(siteRequestId)) {
      throw fieldError('replacesDiscrepancyId', 'Name a missing delivery of the same request.');
    }
    if (!DECIDED_STATUSES.includes(record.status)) {
      throw new ConflictError('WRONG_STATUS', `${record.number} has no finance decision yet.`);
    }
    const [line, more] = lines;
    if (more || String(line.requestLineId) !== String(record.requestLineId)) {
      throw fieldError('lines', `A replacement of ${record.number} has one line: ${record.material.name}.`);
    }
    if (line.dispatchedQuantity > record.missingQuantity) {
      const most = text(record.missingQuantity, record.material);
      throw fieldError('lines.0.quantity', `At most ${most} was missing.`);
    }
  }

  // While a project is on hold, a correct entry sends no more than the reversed dispatch
  // did: more would be new work (D164).
  async #requireNoMore(record, session) {
    const { status } = await this.#projects.get(String(record.projectId), session);
    if (status !== 'ON_HOLD') return;
    const original = await this.#issues.findById(record.correctsId).session(session).lean();
    for (const line of record.lines) {
      const before = original.lines.find((entry) => String(entry.requestLineId) === String(line.requestLineId));
      if (!before || line.dispatchedQuantity > before.dispatchedQuantity) {
        const message = 'The project is on hold: send no more than the reversed dispatch did.';
        throw new ConflictError('EXCEEDS_REQUEST', `${line.material.name}. ${message}`);
      }
    }
  }

  async #unique(work) {
    try {
      return await work();
    } catch (error) {
      if (error.code === 11000 && error.message.includes('oneCorrection')) {
        throw new ConflictError('DUPLICATE_NUMBER', 'Another issue already corrects that dispatch.');
      }
      if (error.code === 11000 && error.message.includes('oneReplacement')) {
        throw new ConflictError('DUPLICATE_NUMBER', 'Another issue already replaces that missing delivery.');
      }
      throw error;
    }
  }

  async #view(record, session) {
    const site = await this.#projects.getSite(record.siteId, session);
    const warehouse = await this.#stock.getWarehouse(record.warehouseId);
    const lines = [];
    let request;
    for (const line of record.lines) {
      request = await this.#requests.getLine(String(line.requestLineId), session);
      const show = (thousandths) => text(thousandths, line.material);
      lines.push({
        id: String(line._id),
        requestLineId: String(line.requestLineId),
        material: saved(line.material),
        quantity: show(line.dispatchedQuantity),
        reserved: show(request.reservedQuantity),
        received: show(line.receivedQuantity),
        missing: show(line.missingQuantity),
      });
    }
    return {
      id: String(record._id),
      number: record.number,
      siteRequestId: String(record.siteRequestId),
      requestNumber: request.requestNumber,
      requestStatus: request.requestStatus,
      siteId: String(record.siteId),
      projectId: String(record.projectId),
      site: { name: site.siteName, projectName: site.projectName },
      warehouseId: warehouse.warehouseId,
      warehouseName: warehouse.name,
      vehicleNumber: record.vehicleNumber,
      correctsId: record.correctsId ? String(record.correctsId) : null,
      replaces: await this.#replaced(record.replacesDiscrepancyId, session),
      status: record.status,
      version: record.version,
      dispatchedAt: record.postedAt ?? null,
      lines,
    };
  }

  async #replaced(id, session) {
    if (!id) return null;
    const record = await this.#discrepancies.findById(id).session(session ?? null).lean();
    return { id: String(id), number: record.number };
  }

  async list(actor, { page = 1, pageSize = 25, status, siteRequestId }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    if (siteRequestId) wanted.push({ siteRequestId });
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#issues.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#issues.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await readRecord(this.#issues, id);
    await this.#scope.require(actor, placesOf(record));
    const view = await this.#view(record);
    view.youWorkedOnIt = workedOn(record, actor) || String(record.postedBy) === String(actor.id);
    view.history = await this.#history.of('materialIssue', record._id);
    return view;
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `materialIssue.${action}`, recordType: 'materialIssue', recordId: record._id, requestId, changes },
      session,
    );
  }

  async create(actor, { siteRequestId, vehicleNumber, correctsId, replacesDiscrepancyId, lines }, requestId) {
    const number = await this.#numbers.next('materialIssues');
    return this.#unique(() =>
      this.#transactions.run(async (session) => {
        const requestLines = await this.#requestLines(actor, siteRequestId, lines, session);
        const [first] = requestLines;
        requireOpenRequest(first);
        if (correctsId) await this.#requireCorrectable(correctsId, siteRequestId, session);
        const sending = this.#lines(lines, requestLines);
        if (replacesDiscrepancyId) {
          await this.#requireReplacement(replacesDiscrepancyId, siteRequestId, sending, session);
        }
        const [made] = await this.#issues.create(
          [
            {
              number,
              siteRequestId,
              siteId: first.siteId,
              projectId: first.projectId,
              warehouseId: first.warehouseId,
              vehicleNumber,
              correctsId,
              replacesDiscrepancyId,
              lines: sending,
              createdBy: actor.id,
            },
          ],
          { session },
        );
        await this.#write(actor, 'create', made, { after: shown(made.toObject()) }, requestId, session);
        return this.#view(made.toObject(), session);
      }),
    );
  }

  async update(actor, id, { version, vehicleNumber, lines }, requestId) {
    return this.#transactions.run(async (session) => {
      const before = await readRecord(this.#issues, id, session);
      await this.#scope.require(actor, placesOf(before));
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      const changes = { updatedBy: actor.id };
      if (vehicleNumber !== undefined) changes.vehicleNumber = vehicleNumber;
      if (lines !== undefined) {
        const requestLines = await this.#requestLines(actor, String(before.siteRequestId), lines, session);
        changes.lines = this.#lines(lines, requestLines);
        if (before.replacesDiscrepancyId) {
          await this.#requireReplacement(before.replacesDiscrepancyId, before.siteRequestId, changes.lines, session);
        }
      }
      const after = await this.#issues
        .findOneAndUpdate(
          { _id: id, version, status: 'DRAFT' },
          { $set: changes, $inc: { version: 1 }, $addToSet: { editedBy: actor.id } },
          { returnDocument: 'after', session },
        )
        .lean();
      if (!after) throw stale();
      await this.#write(actor, 'update', after, { before: shown(before), after: shown(after) }, requestId, session);
      return this.#view(after, session);
    });
  }

  async remove(actor, id, { version }, requestId) {
    await this.#transactions.run(async (session) => {
      const record = await readRecord(this.#issues, id, session);
      await this.#scope.require(actor, placesOf(record));
      if (record.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'A dispatched issue is never deleted.');
      if (record.version !== version) throw stale();
      const result = await this.#issues.deleteOne({ _id: id, version, status: 'DRAFT' }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  // A request with an Idempotency-Key: a repeat gets the first answer, after checking
  // access again (D115). The status step comes first, then the work, all or nothing.
  async #decide(actor, action, id, { version, reason }, requestId, repeat, work, guard) {
    const found = await readRecord(this.#issues, id);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    const entry = { userId: actor.id, action: `materialIssue.${action}`, recordType: 'materialIssue', recordId: id, requestId };
    return logged(this.#audit, entry, () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const record = await readRecord(this.#issues, id, session);
        if (guard) await guard(record, session);
        const changes = await this.#status.apply({
          action,
          actor,
          record,
          version,
          reason,
          requestId,
          session,
          save: async (values) => {
            const more = await work(record, session);
            const result = await this.#issues.updateOne(
              { _id: record._id, version: record.version },
              { ...values, ...more },
              { session },
            );
            if (result.matchedCount !== 1) throw stale();
          },
        });
        return brief({ ...record, ...changes });
      }),
    );
  }

  dispatch(actor, id, input, requestId, repeat) {
    return this.#decide(actor, 'dispatch', id, input, requestId, repeat, async (record, session) => {
      const siteRequestId = String(record.siteRequestId);
      if (record.correctsId) await this.#requireCorrectable(record.correctsId, siteRequestId, session);
      // New work: blocked on hold, except for a correct entry after a reversal (D62). It
      // also conflicts with putting the project on hold and with closing the site.
      await this.#projects.lockActiveSite(record.siteId, session, { allowOnHold: Boolean(record.correctsId) });
      if (record.correctsId) await this.#requireNoMore(record, session);
      // Checked again: the loss may be reversed since the draft was saved.
      if (record.replacesDiscrepancyId) {
        await this.#requireReplacement(record.replacesDiscrepancyId, siteRequestId, record.lines, session);
      }
      // Existing work: also from an inactive warehouse (D61).
      await this.#stock.lockWarehouse(record.warehouseId, session, { activeOnly: false });
      for (const line of record.lines) await this.#send(actor, record, line, session);
      return { postedBy: actor.id, postedAt: this.#now() };
    });
  }

  async #send(actor, record, line, session) {
    const quantity = line.dispatchedQuantity;
    const requestLineId = String(line.requestLineId);
    const found = await this.#requests.getLine(requestLineId, session);
    requireOpenRequest(found);
    if (quantity > found.reservedQuantity) {
      const reserved = text(found.reservedQuantity, line.material);
      throw new ConflictError('EXCEEDS_REQUEST', `${line.material.name}: only ${reserved} is reserved for the request.`);
    }
    const source = sourceOf(record, line);
    const { warehouseId, projectId } = record;
    const { materialId } = line;
    await this.#requests.removeReserved(requestLineId, quantity, session);
    const sent = await this.#stock.dispatch(
      { ...source, warehouseId, materialId, quantity, siteRequestLineId: requestLineId, userId: actor.id },
      session,
    );
    // Only the reservation of this line may be used.
    if (sent.releasedReservation !== quantity) {
      throw new ConflictError('TRY_AGAIN', 'The stock changed at the same time. Try again.');
    }
    await this.#requests.addDispatched(requestLineId, quantity, session);
    await this.#costing.record(
      {
        ...source,
        type: 'ISSUE_SENT',
        materialId,
        quantity,
        from: { type: 'WAREHOUSE', id: warehouseId },
        to: { type: 'IN_TRANSIT', id: line._id },
        projectId,
      },
      session,
    );
  }

  // A confirmed dispatch is never reversed here. While something of it is missing without a
  // decision, the answer says so.
  async #requireNothingOpen(record, session) {
    const open = await this.#discrepancies
      .find({ materialIssueId: record._id, status: { $in: ['OPEN', 'FOUND'] } })
      .sort({ number: 1 })
      .session(session)
      .lean();
    if (open.length > 0) {
      const numbers = open.map((found) => found.number).join(', ');
      throw new ConflictError('DISCREPANCY_OPEN', `Goods of this dispatch are missing without a decision: ${numbers}.`);
    }
  }

  // A linked reversal, only while the site has not confirmed (D10). It gives back exactly
  // what was sent, once. Existing work: allowed on hold.
  reverse(actor, id, input, requestId, repeat) {
    const work = async (record, session) => {
      await this.#stock.lockWarehouse(record.warehouseId, session, { activeOnly: false });
      for (const line of record.lines) await this.#bringBack(actor, record, line, session);
      return { active: false, reversedBy: actor.id, reversedAt: this.#now() };
    };
    const guard = (record, session) => this.#requireNothingOpen(record, session);
    return this.#decide(actor, 'reverse', id, input, requestId, repeat, work, guard);
  }

  async #bringBack(actor, record, line, session) {
    const quantity = line.dispatchedQuantity;
    const requestLineId = String(line.requestLineId);
    const source = sourceOf(record, line);
    const { requestStatus } = await this.#requests.getLine(requestLineId, session);
    await this.#requests.removeDispatched(requestLineId, quantity, session);
    await this.#stock.reverseDispatch({ ...source, userId: actor.id }, session);
    // Of a closed request the goods are free stock (design/09).
    if (requestStatus !== 'CLOSED') {
      const { reservedQuantity } = await this.#stock.reserve(held(record, line), quantity, session);
      if (reservedQuantity !== quantity) {
        throw new ConflictError('TRY_AGAIN', 'The stock changed at the same time. Try again.');
      }
      await this.#requests.addReserved(requestLineId, quantity, session);
    }
    await this.#costing.reverse(source, session);
  }
}
