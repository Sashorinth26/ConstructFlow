// Purchase requisitions (M1.2). Owner: M1.
// Buying starts here: for the shortage of a site request, or to refill a warehouse (D13).
// Submitting claims the quantity from the shortage; rejecting and cancelling give back only
// what is still claimed (D57). No price and no budget figure is part of a requisition, and
// approval does not check the budget (D124). Purchase orders set what is ordered.
import { ACTIVE_ORDER_STATUSES, OPEN_RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError } from '../../../common/errors/errors.js';
import { fieldError, logged, readRecord, returned, saved, stale, text, workedOn } from '../../../common/records/documentParts.js';
import { orderedStatus } from '../domain/orderedStatus.js';
import { purchaseOrderModel } from '../models/purchaseOrder.model.js';
import { quotationModel } from '../models/quotation.model.js';
import { requisitionModel } from '../models/requisition.model.js';
import { rfqModel } from '../models/rfq.model.js';

const PLACES = ['project', 'warehouse'];
// A refill has no project: nobody who is limited to projects sees it (D125).
const placesOf = (record) => ({ project: record.projectId ?? [], warehouse: record.warehouseId });
const day = (date) => date.toISOString().slice(0, 10);
// Site requests that can still be bought for.
const BUYABLE = ['APPROVED', 'PARTLY_DELIVERED'];
const brief = (record) => ({ id: String(record._id), status: record.status, version: record.version });

// What is saved in the audit log and compared in the history.
const shown = (record) => ({
  warehouseId: String(record.warehouseId),
  requiredDate: day(record.requiredDate),
  lines: record.lines.map((line) => ({ material: line.material.code, quantity: text(line.quantity, line.material) })),
});

export class RequisitionActions {
  #requisitions;
  #rfqs;
  #orders;
  #quotations;
  #transactions;
  #repeats;
  #audit;
  #numbers;
  #history;
  #scope;
  #requests;
  #projects;
  #materials;
  #stock;
  #status;

  constructor(services) {
    const { connection, audit, scope } = services;
    this.#requisitions = requisitionModel(connection);
    this.#rfqs = rfqModel(connection);
    this.#orders = purchaseOrderModel(connection);
    this.#quotations = quotationModel(connection);
    this.#transactions = services.transactions;
    this.#repeats = services.repeats;
    this.#audit = audit;
    this.#numbers = services.numbers;
    this.#history = services.history;
    this.#scope = scope;
    this.#requests = services.requestRecords;
    this.#projects = services.projectRecords;
    this.#materials = services.materialRecords;
    this.#stock = services.stockRecords;

    const prepare = 'procurement.requisition.prepare';
    const decide = 'procurement.requisition.approve';
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'requisition',
        scope: { places: PLACES, of: placesOf },
        actions: {
          submit: { permission: prepare, from: ['DRAFT'], to: 'SUBMITTED', submits: true },
          approve: { permission: decide, from: ['SUBMITTED'], to: 'APPROVED', otherPerson: true, approves: true },
          reject: { permission: decide, from: ['SUBMITTED'], to: 'DRAFT', reason: true, rejects: true },
          cancel: { permission: decide, from: ['DRAFT', 'APPROVED'], to: 'CANCELLED', reason: true },
          // Releasing lines that are not ordered: partly ordered still, or now all ordered.
          release: { permission: decide, from: ['PARTLY_ORDERED'], to: 'PARTLY_ORDERED', reason: true, versioned: true },
          releaseRest: { permission: decide, from: ['PARTLY_ORDERED'], to: 'ORDERED', reason: true, versioned: true },
        },
      },
    );
  }

  async prepare() {
    await this.#requisitions.init();
  }

  async #view(record, session) {
    const warehouse = await this.#stock.getWarehouse(record.warehouseId);
    const project = record.projectId ? await this.#projects.get(record.projectId) : null;
    let requestNumber = null;
    const lines = [];
    for (const line of record.lines) {
      const request = line.siteRequestLineId
        ? await this.#requests.getLine(line.siteRequestLineId, session)
        : null;
      requestNumber ??= request?.requestNumber ?? null;
      lines.push({
        id: String(line._id),
        siteRequestLineId: request ? String(line.siteRequestLineId) : null,
        materialId: String(line.materialId),
        material: saved(line.material),
        quantity: text(line.quantity, line.material),
        claimed: text(line.claimedQuantity, line.material),
        ordered: text(line.orderedQuantity, line.material),
        released: line.releasedAt ? { at: line.releasedAt, reason: line.releaseReason } : null,
        // What of the request line is still not reserved or being bought.
        shortage: request ? text(request.shortageQuantity, line.material) : null,
      });
    }
    return {
      id: String(record._id),
      number: record.number,
      sourceType: record.sourceType,
      siteRequestId: record.siteRequestId ? String(record.siteRequestId) : null,
      requestNumber,
      requestClosed: record.lines.some((line) => line.allocationEnded),
      projectId: project?.projectId ?? null,
      projectName: project?.name ?? null,
      warehouseId: warehouse.warehouseId,
      warehouseName: warehouse.name,
      requiredDate: day(record.requiredDate),
      status: record.status,
      version: record.version,
      lines,
      submissionCount: record.submissionCount,
      returned: returned(record),
    };
  }

  async list(actor, { page = 1, pageSize = 25, status, sourceType }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    if (sourceType) wanted.push({ sourceType });
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#requisitions.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#requisitions.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await readRecord(this.#requisitions, id);
    await this.#scope.require(actor, placesOf(record));
    const view = await this.#view(record);
    // The free stock of the warehouse, for who prepares or approves it here (D123).
    const may = (name) => this.#scope.allows(actor, `procurement.requisition.${name}`, placesOf(record));
    if ((await may('prepare')) || (await may('approve'))) {
      for (const line of view.lines) {
        const { availableQuantity } = await this.#stock.getAvailable(record.warehouseId, line.materialId);
        line.available = text(availableQuantity, line.material);
      }
    }
    view.youWorkedOnIt = workedOn(record, actor);
    view.history = await this.#history.of('requisition', record._id);
    return view;
  }

  // The request line of a new or edited line, checked: of this request, and still open.
  async #requestLine(siteRequestId, line, field, session) {
    const found = await this.#requests.getLine(line.siteRequestLineId, session);
    if (found.siteRequestId !== String(siteRequestId)) throw fieldError(field, 'Choose a line of the request.');
    return found;
  }

  // The lines as they are stored. A material appears once. kept: the materials a draft
  // already has; editing a draft is always possible, also when one became inactive (D61).
  async #lines(source, input, session, kept = []) {
    const seen = new Set();
    const lines = [];
    for (const [index, line] of input.entries()) {
      const at = (field) => `lines.${index}.${field}`;
      let material;
      let materialId;
      let open;
      if (source.sourceType === 'SITE_REQUEST') {
        if (!line.siteRequestLineId) throw fieldError(at('siteRequestLineId'), 'Choose a line of the request.');
        const found = await this.#requestLine(source.siteRequestId, line, at('siteRequestLineId'), session);
        if (line.materialId && line.materialId !== found.materialId) {
          throw fieldError(at('materialId'), 'The material is the one of the request line.');
        }
        material = found.material;
        materialId = found.materialId;
        open = found.shortageQuantity;
      } else {
        if (line.siteRequestLineId) throw fieldError(at('siteRequestLineId'), 'A refill has no request.');
        material = kept.includes(line.materialId)
          ? await this.#materials.get(line.materialId)
          : await this.#materials.markUsed(line.materialId, session);
        materialId = line.materialId;
      }
      if (seen.has(materialId)) throw fieldError(at('materialId'), 'A material appears once in a requisition.');
      seen.add(materialId);
      const { thousandths } = Quantity.parse(line.quantity, { ...saved(material), field: at('quantity') });
      if (open !== undefined && thousandths > open) {
        throw fieldError(at('quantity'), `Only ${text(open, material)} is still short.`);
      }
      lines.push({
        siteRequestLineId: line.siteRequestLineId,
        materialId,
        material: saved(material),
        quantity: thousandths,
      });
    }
    return lines;
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `requisition.${action}`, recordType: 'requisition', recordId: record._id, requestId, changes },
      session,
    );
  }

  // The first request line tells the project, the site and the warehouse (D122).
  async #source(actor, { sourceType, siteRequestId, warehouseId, lines }, session) {
    if (sourceType === 'REPLENISHMENT') {
      await this.#scope.require(actor, placesOf({ warehouseId }));
      await this.#stock.requireActiveWarehouse(warehouseId);
      return { sourceType, warehouseId };
    }
    const first = await this.#requests.getLine(lines[0].siteRequestLineId, session);
    const source = { sourceType, siteRequestId, projectId: first.projectId, warehouseId: first.warehouseId };
    // Before anything about the request is told.
    await this.#scope.require(actor, placesOf(source));
    if (first.siteRequestId !== siteRequestId) throw fieldError('siteRequestId', 'Choose a site request.');
    if (!BUYABLE.includes(first.requestStatus)) {
      throw new ConflictError('WRONG_STATUS', 'Only an approved site request can be bought for.');
    }
    return source;
  }

  async create(actor, input, requestId) {
    const number = await this.#numbers.next('requisitions');
    return this.#transactions.run(async (session) => {
      const source = await this.#source(actor, input, session);
      const lines = await this.#lines(source, input.lines, session);
      const [made] = await this.#requisitions.create(
        [{ ...source, number, requiredDate: input.requiredDate, lines, createdBy: actor.id }],
        { session },
      );
      await this.#write(actor, 'create', made, { after: shown(made.toObject()) }, requestId, session);
      return this.#view(made.toObject(), session);
    });
  }

  // Only a draft. A field that was not sent stays as it is.
  async update(actor, id, { version, warehouseId, requiredDate, lines }, requestId) {
    return this.#transactions.run(async (session) => {
      const before = await readRecord(this.#requisitions, id, session);
      await this.#scope.require(actor, placesOf(before));
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      this.#requireRequestOpen(before);
      const set = { updatedBy: actor.id };
      if (requiredDate) set.requiredDate = requiredDate;
      if (warehouseId && before.sourceType === 'SITE_REQUEST') {
        throw fieldError('warehouseId', 'Goods for a site request go to its supply warehouse.');
      }
      // The warehouse the draft already has may stay when it became inactive (D61).
      if (warehouseId && warehouseId !== String(before.warehouseId)) {
        await this.#scope.require(actor, placesOf({ warehouseId }));
        await this.#stock.requireActiveWarehouse(warehouseId);
        set.warehouseId = warehouseId;
      }
      const kept = before.lines.map((line) => String(line.materialId));
      if (lines) set.lines = await this.#lines(before, lines, session, kept);
      const after = await this.#requisitions
        .findOneAndUpdate(
          { _id: id, version, status: 'DRAFT' },
          { $set: set, $inc: { version: 1 }, $addToSet: { editedBy: actor.id } },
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
      const record = await readRecord(this.#requisitions, id, session);
      await this.#scope.require(actor, placesOf(record));
      if (record.status !== 'DRAFT' || record.submissionCount > 0) {
        throw new ConflictError('WRONG_STATUS', 'A requisition that was submitted is never deleted. Cancel it.');
      }
      if (record.version !== version) throw stale();
      const result = await this.#requisitions.deleteOne({ _id: id, version }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  // Nothing more may be bought for a closed request (D58).
  #requireRequestOpen(record) {
    if (record.lines.some((line) => line.allocationEnded)) {
      throw new ConflictError('WRONG_STATUS', 'The site request is closed.');
    }
  }

  // Submit and approve are new work: blocked on hold and for inactive records (D61, D62).
  async #newWork(record, session) {
    this.#requireRequestOpen(record);
    if (record.sourceType === 'SITE_REQUEST') {
      const line = await this.#requests.getLine(record.lines[0].siteRequestLineId, session);
      await this.#projects.lockActiveSite(line.siteId, session);
    }
    await this.#stock.lockWarehouse(record.warehouseId, session);
    for (const line of record.lines) await this.#materials.requireActive(line.materialId);
  }

  // Takes each line from the open shortage of its request line. RequestRecords refuses more
  // than is short, and two submits at the same moment conflict in the database.
  async #claim(record, session) {
    if (record.sourceType !== 'SITE_REQUEST') return;
    for (const line of record.lines) {
      try {
        await this.#requests.addRequisitioned(line.siteRequestLineId, line.quantity, session);
      } catch (error) {
        if (error.code !== 'EXCEEDS_REQUEST') throw error;
        const { shortageQuantity } = await this.#requests.getLine(line.siteRequestLineId, session);
        throw new ConflictError(
          'EXCEEDS_REQUEST',
          `${line.material.name}: only ${text(shortageQuantity, line.material)} is still short.`,
        );
      }
      line.claimedQuantity = line.quantity;
    }
  }

  // Gives back exactly what each line still claims, once (D57).
  async #release(record, session) {
    for (const line of record.lines) {
      if (line.claimedQuantity === 0) continue;
      await this.#requests.removeRequisitioned(line.siteRequestLineId, line.claimedQuantity, session);
      line.claimedQuantity = 0;
    }
  }

  // Suppliers were asked: the request for quotation is cancelled first (D128).
  async #requireNoOpenRfq(record, session) {
    const open = await this.#rfqs
      .findOne({ requisitionId: record._id, status: { $in: OPEN_RFQ_STATUSES } })
      .session(session)
      .lean();
    if (open) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `${open.number} is still open. A procurement officer cancels it first.`);
    }
  }

  // An order that is not cancelled keeps its requisition. Checked before the status, so
  // that the message names the order also when everything is ordered.
  async #requireNoOrder(record, session) {
    const order = await this.#orders
      .findOne({ requisitionId: record._id, status: { $in: ACTIVE_ORDER_STATUSES } })
      .session(session)
      .lean();
    if (order) {
      throw new ConflictError(
        'HAS_DEPENDENT_RECORDS',
        `Purchase order ${order.number} is not cancelled. A requisition with an order cannot be cancelled.`,
      );
    }
  }

  // One status step with what belongs to it, saved in one write.
  async #step(action, actor, id, { version, reason }, requestId, session) {
    const record = await readRecord(this.#requisitions, id, session);
    if (action === 'cancel') await this.#requireNoOrder(record, session);
    const changes = await this.#status.apply({
      action,
      actor,
      record,
      version,
      reason,
      requestId,
      session,
      content: { number: record.number, sourceType: record.sourceType, ...shown(record) },
      save: async (values) => {
        if (action === 'submit' || action === 'approve') await this.#newWork(record, session);
        if (action === 'submit') await this.#claim(record, session);
        if (action === 'cancel') await this.#requireNoOpenRfq(record, session);
        if (action === 'reject' || action === 'cancel') await this.#release(record, session);
        const result = await this.#requisitions.updateOne(
          { _id: record._id, version: record.version },
          { ...values, lines: record.lines },
          { session },
        );
        if (result.matchedCount !== 1) throw stale();
      },
    });
    return { ...record, ...changes };
  }

  // The chosen lines, and with them every line of a selected quotation they are in: an
  // order always takes the whole quotation.
  async #withTheirQuotations(record, lineIds, session) {
    const all = new Set(lineIds);
    const selected = await this.#quotations
      .find({ requisitionId: record._id, status: 'SELECTED', 'lines.requisitionLineId': { $in: lineIds } })
      .session(session)
      .lean();
    for (const line of selected.flatMap((quotation) => quotation.lines)) all.add(String(line.requisitionLineId));
    return record.lines.filter((line) => all.has(String(line._id)));
  }

  // Nothing may still be on the way for a line that is given up.
  async #requireFree(record, lines, session) {
    const ids = lines.map((line) => line._id);
    const has = (list, line) => list.some((entry) => String(entry.requisitionLineId) === String(line._id));
    const order = await this.#orders
      .findOne({ requisitionId: record._id, status: { $in: ACTIVE_ORDER_STATUSES }, 'lines.requisitionLineId': { $in: ids } })
      .session(session)
      .lean();
    if (order) {
      const taken = lines.find((line) => has(order.lines, line));
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `${taken.material.name} is on purchase order ${order.number}.`);
    }
    const open = await this.#rfqs
      .findOne({ requisitionId: record._id, status: { $in: OPEN_RFQ_STATUSES }, 'lines.requisitionLineId': { $in: ids } })
      .session(session)
      .lean();
    if (open) {
      const taken = lines.find((line) => has(open.lines, line));
      throw new ConflictError(
        'HAS_DEPENDENT_RECORDS',
        `${taken.material.name} is in ${open.number}, which is still open. Close or cancel it first.`,
      );
    }
  }

  // PARTLY_ORDERED: give up lines that will not be bought from this requisition (D153).
  // What they still claim goes back to the shortage, once. It is finishing existing work, so
  // a project on hold and inactive records do not block it.
  async #releaseLines(actor, id, { version, reason, lineIds }, requestId, session) {
    // A release always writes this record, and so do an order, a request for quotation, a
    // selection and the closing of the site request: of two at once, one sees the other.
    const record = await readRecord(this.#requisitions, id, session);
    const chosen = record.lines.filter((line) => lineIds.includes(String(line._id)) && !line.releasedAt);
    const lines =
      chosen.length === lineIds.length ? await this.#withTheirQuotations(record, lineIds, session) : null;
    const given = new Set((lines ?? []).map((line) => String(line._id)));
    const after = record.lines.map((line) => (given.has(String(line._id)) ? { ...line, releasedAt: new Date() } : line));
    const action = lines && orderedStatus(after) === 'ORDERED' ? 'releaseRest' : 'release';
    const changes = await this.#status.apply({
      action,
      actor,
      record,
      version,
      reason,
      requestId,
      session,
      save: async (values) => {
        if (!lines) throw fieldError('lineIds', 'Choose lines of this requisition that were not released.');
        await this.#requireFree(record, lines, session);
        for (const line of lines) {
          Object.assign(line, { releasedAt: new Date(), releasedBy: actor.id, releaseReason: reason.trim() });
        }
        await this.#release({ lines }, session);
        const result = await this.#requisitions.updateOne(
          { _id: record._id, version: record.version },
          { ...values, lines: record.lines },
          { session },
        );
        if (result.matchedCount !== 1) throw stale();
      },
    });
    return { ...record, ...changes };
  }

  #entry(actor, action, id, requestId) {
    return { userId: actor.id, action: `requisition.${action}`, recordType: 'requisition', recordId: id, requestId };
  }

  // approve. No repeat key (D55 S8): a second approval finds the status changed.
  async approve(actor, id, input, requestId) {
    return logged(this.#audit, this.#entry(actor, 'approve', id, requestId), () =>
      this.#transactions.run(async (session) =>
        this.#view(await this.#step('approve', actor, id, input, requestId, session), session),
      ),
    );
  }

  // submit, reject, cancel, release. The Idempotency-Key gives a repeated request the first answer,
  // after checking access again (D115).
  async changeStatus(actor, id, action, input, requestId, repeat) {
    const found = await readRecord(this.#requisitions, id);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    return logged(this.#audit, this.#entry(actor, action, id, requestId), () =>
      this.#repeats.run(repeat, { access }, async (session) =>
        brief(
          action === 'release'
            ? await this.#releaseLines(actor, id, input, requestId, session)
            : await this.#step(action, actor, id, input, requestId, session),
        ),
      ),
    );
  }
}
