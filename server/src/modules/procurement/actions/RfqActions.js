// Requests for quotation (M1.3). Owner: M1.
// An officer asks invited suppliers for prices on lines of an approved requisition. It
// claims and releases no quantity, and shows no budget figure and no cost. Sending only
// records it: the system sends no email (D130). Its quotations are in QuotationActions.js;
// no answer of a request holds a price.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { BUYABLE_REQUISITION_STATUSES, OPEN_RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';

import { noPlace } from '../../../common/auth/access.js';
import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError } from '../../../common/errors/errors.js';
import { fieldError, logged, readRecord, saved, stale, text } from '../../../common/records/documentParts.js';
import { quotationModel } from '../models/quotation.model.js';
import { requisitionModel } from '../models/requisition.model.js';
import { rfqModel } from '../models/rfq.model.js';
import { supplierModel } from '../models/supplier.model.js';

const day = (date) => date.toISOString().slice(0, 10);

// What is saved in the audit log and compared in the history.
const shown = (record) => ({
  suppliers: record.supplierIds.map(String),
  dueDate: day(record.dueDate),
  lines: record.lines.map((line) => ({ material: line.material.code, quantity: text(line.quantity, line.material) })),
});

export class RfqActions {
  #rfqs;
  #quotations;
  #requisitions;
  #suppliers;
  #transactions;
  #audit;
  #numbers;
  #history;
  #supplierRecords;
  #requests;
  #projects;
  #materials;
  #stock;
  #now;
  #status;

  constructor(services) {
    const { connection, audit, scope, now = () => new Date() } = services;
    this.#rfqs = rfqModel(connection);
    this.#quotations = quotationModel(connection);
    this.#requisitions = requisitionModel(connection);
    this.#suppliers = supplierModel(connection);
    this.#transactions = services.transactions;
    this.#audit = audit;
    this.#numbers = services.numbers;
    this.#history = services.history;
    this.#supplierRecords = services.supplierRecords;
    this.#requests = services.requestRecords;
    this.#projects = services.projectRecords;
    this.#materials = services.materialRecords;
    this.#stock = services.stockRecords;
    this.#now = now;

    const permission = 'procurement.rfq.manage';
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'rfq',
        scope: noPlace('Only roles that see all purchasing have access to requests for quotation.'),
        actions: {
          send: { permission, from: ['DRAFT'], to: 'SENT', versioned: true },
          close: { permission, from: ['SENT'], to: 'CLOSED', reason: true, versioned: true },
          cancel: { permission, from: OPEN_RFQ_STATUSES, to: 'CANCELLED', reason: true },
        },
      },
    );
  }

  async prepare() {
    await this.#rfqs.init();
  }

  // The requisition, written first: two changes about the same requisition, or a change
  // and its cancellation, then cannot both pass their checks.
  async #lockRequisition(id, session) {
    const requisition = await this.#requisitions
      .findOneAndUpdate({ _id: id }, { $inc: { rfqLock: 1 } }, { returnDocument: 'after', session })
      .lean();
    if (!requisition) throw fieldError('requisitionId', 'Choose a requisition.');
    return requisition;
  }

  // New asking is only for an approved requisition of an open site request (D58).
  #requireBuyable(requisition) {
    if (!BUYABLE_REQUISITION_STATUSES.includes(requisition.status)) {
      throw new ConflictError('WRONG_STATUS', 'Only an approved requisition can be asked for.');
    }
    if (requisition.lines.some((line) => line.allocationEnded)) {
      throw new ConflictError('WRONG_STATUS', 'The site request is closed.');
    }
  }

  #requireDueDate(dueDate) {
    if (dueDate < businessDay(this.#now())) throw fieldError('dueDate', 'The due date is today or later.');
  }

  // Only a newly invited supplier must be active (D61).
  async #requireSuppliers(supplierIds, kept = []) {
    for (const supplierId of supplierIds) {
      if (!kept.includes(supplierId)) await this.#supplierRecords.requireActive(supplierId);
    }
  }

  // The chosen requisition lines with their full quantity, in the order of the requisition.
  async #lines(requisition, lineIds, rfqId, session) {
    const lines = requisition.lines.filter((line) => lineIds.includes(String(line._id)));
    if (lines.length !== lineIds.length) throw fieldError('lineIds', 'Choose lines of the requisition.');
    const other = await this.#rfqs
      .findOne({
        _id: { $ne: rfqId },
        status: { $in: OPEN_RFQ_STATUSES },
        'lines.requisitionLineId': { $in: lineIds },
      })
      .session(session)
      .lean();
    if (other) {
      const taken = other.lines.find((line) => lineIds.includes(String(line.requisitionLineId)));
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `${taken.material.name} is already in ${other.number}.`);
    }
    const released = lines.find((line) => line.releasedAt);
    if (released) {
      throw new ConflictError('WRONG_STATUS', `${released.material.name} was released from ${requisition.number}.`);
    }
    // A line that has its selected quotation is never asked again (D138).
    const chosen = await this.#quotations
      .findOne({ status: 'SELECTED', 'lines.requisitionLineId': { $in: lineIds } })
      .session(session)
      .lean();
    if (chosen) {
      const taken = chosen.lines.find((line) => lineIds.includes(String(line.requisitionLineId)));
      throw new ConflictError(
        'HAS_DEPENDENT_RECORDS',
        `${taken.material.name} already has a selected quotation, ${chosen.number}.`,
      );
    }
    return lines.map((line) => ({
      requisitionLineId: line._id,
      materialId: line.materialId,
      material: saved(line.material),
      quantity: line.quantity,
    }));
  }

  async #view(record, session) {
    const requisition = await this.#requisitions.findById(record.requisitionId).session(session ?? null).lean();
    const warehouse = await this.#stock.getWarehouse(requisition.warehouseId);
    const project = requisition.projectId ? await this.#projects.get(requisition.projectId) : null;
    const found = await this.#suppliers.find({ _id: { $in: record.supplierIds } }).session(session ?? null).lean();
    const suppliers = new Map(found.map((supplier) => [String(supplier._id), supplier]));
    // How many offers were recorded and not withdrawn. A count only, never a price.
    const received = await this.#quotations
      .countDocuments({ rfqId: record._id, status: { $in: ['RECORDED', 'SELECTED', 'NOT_SELECTED'] } })
      .session(session ?? null);
    return {
      id: String(record._id),
      quotationsReceived: received,
      number: record.number,
      requisitionId: String(record.requisitionId),
      requisitionNumber: requisition.number,
      requisitionStatus: requisition.status,
      requestClosed: requisition.lines.some((line) => line.allocationEnded),
      projectName: project?.name ?? null,
      warehouseName: warehouse.name,
      requiredDate: day(requisition.requiredDate),
      dueDate: day(record.dueDate),
      status: record.status,
      version: record.version,
      weights: { ...record.weights },
      weightsLocked: Boolean(record.weightsLockedAt),
      suppliers: record.supplierIds.map((id) => {
        const { code, name, active, categories } = suppliers.get(String(id));
        return { id: String(id), code, name, active, categories };
      }),
      lines: record.lines.map((line) => ({
        id: String(line._id),
        requisitionLineId: String(line.requisitionLineId),
        materialId: String(line.materialId),
        material: saved(line.material),
        quantity: text(line.quantity, line.material),
      })),
    };
  }

  async list(actor, { page = 1, pageSize = 25, status, requisitionId }) {
    const filter = {};
    if (status) filter.status = status;
    if (requisitionId) filter.requisitionId = requisitionId;
    const [records, total] = await Promise.all([
      this.#rfqs.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#rfqs.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await readRecord(this.#rfqs, id);
    const view = await this.#view(record);
    view.history = await this.#history.of('rfq', record._id);
    return view;
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `rfq.${action}`, recordType: 'rfq', recordId: record._id, requestId, changes },
      session,
    );
  }

  async create(actor, { requisitionId, supplierIds, dueDate, lineIds }, requestId) {
    const number = await this.#numbers.next('rfqs');
    return this.#transactions.run(async (session) => {
      const requisition = await this.#lockRequisition(requisitionId, session);
      this.#requireBuyable(requisition);
      this.#requireDueDate(dueDate);
      await this.#requireSuppliers(supplierIds);
      const lines = await this.#lines(requisition, lineIds, null, session);
      const [made] = await this.#rfqs.create(
        [{ number, requisitionId, supplierIds, dueDate, lines, createdBy: actor.id }],
        { session },
      );
      await this.#write(actor, 'create', made, { after: shown(made.toObject()) }, requestId, session);
      return this.#view(made.toObject(), session);
    });
  }

  // Only a draft. A field that was not sent stays as it is.
  async update(actor, id, { version, supplierIds, dueDate, lineIds }, requestId) {
    return this.#transactions.run(async (session) => {
      const before = await readRecord(this.#rfqs, id, session);
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      const set = { updatedBy: actor.id };
      if (supplierIds) {
        await this.#requireSuppliers(supplierIds, before.supplierIds.map(String));
        set.supplierIds = supplierIds;
      }
      // A date that became past may stay until the draft is sent.
      if (dueDate && dueDate !== day(before.dueDate)) {
        this.#requireDueDate(dueDate);
        set.dueDate = dueDate;
      }
      if (lineIds) {
        const requisition = await this.#lockRequisition(before.requisitionId, session);
        set.lines = await this.#lines(requisition, lineIds, before._id, session);
      }
      const after = await this.#rfqs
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

  // A draft was never sent: there is no way back to draft.
  async remove(actor, id, { version }, requestId) {
    await this.#transactions.run(async (session) => {
      const record = await readRecord(this.#rfqs, id, session);
      if (record.status !== 'DRAFT') {
        throw new ConflictError('WRONG_STATUS', 'A request for quotation that was sent is never deleted. Cancel it.');
      }
      if (record.version !== version) throw stale();
      const result = await this.#rfqs.deleteOne({ _id: id, version, status: 'DRAFT' }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  // Sending is new work: blocked on hold and for inactive records (D61, D62).
  async #requireSendable(record, session) {
    const requisition = await this.#lockRequisition(record.requisitionId, session);
    this.#requireBuyable(requisition);
    this.#requireDueDate(day(record.dueDate));
    if (requisition.sourceType === 'SITE_REQUEST') {
      const line = await this.#requests.getLine(requisition.lines[0].siteRequestLineId, session);
      await this.#projects.lockActiveSite(line.siteId, session);
    }
    await this.#stock.lockWarehouse(requisition.warehouseId, session);
    for (const line of record.lines) await this.#materials.requireActive(line.materialId);
    for (const supplierId of record.supplierIds) await this.#supplierRecords.requireActive(supplierId);
  }

  #entry(actor, action, id, requestId) {
    return { userId: actor.id, action: `rfq.${action}`, recordType: 'rfq', recordId: id, requestId };
  }

  // send, close, cancel. No repeat key: a second time finds the status changed.
  async changeStatus(actor, id, action, { version, reason }, requestId) {

    return logged(this.#audit, this.#entry(actor, action, id, requestId), () =>
      this.#transactions.run(async (session) => {
        const record = await readRecord(this.#rfqs, id, session);
        const changes = await this.#status.apply({
          action,
          actor,
          record,
          version,
          reason,
          requestId,
          session,
          save: async (values) => {
            if (action === 'send') await this.#requireSendable(record, session);
            const result = await this.#rfqs.updateOne(
              { _id: record._id, version: record.version },
              values,
              { session },
            );
            if (result.matchedCount !== 1) throw stale();
          },
        });
        return this.#view({ ...record, ...changes }, session);
      }),
    );
  }

  // The weights of the comparison (D25): until the first quotation is recorded.
  async setWeights(actor, id, { version, price, delivery, quality }, requestId) {
    return logged(this.#audit, this.#entry(actor, 'setWeights', id, requestId), () =>
      this.#transactions.run(async (session) => {
        const before = await readRecord(this.#rfqs, id, session);
        if (before.status === 'CANCELLED') {
          throw new ConflictError('WRONG_STATUS', 'This request for quotation is cancelled.');
        }
        if (before.version !== version) throw stale();
        if (before.weightsLockedAt) {
          throw new ConflictError('HAS_DEPENDENT_RECORDS', 'A quotation is recorded, so the weights are fixed.');
        }
        const weights = { price, delivery, quality };
        const after = await this.#rfqs
          .findOneAndUpdate(
            { _id: id, version, weightsLockedAt: null },
            { $set: { weights, updatedBy: actor.id }, $inc: { version: 1 } },
            { returnDocument: 'after', session },
          )
          .lean();
        if (!after) throw stale();
        const changes = { before: { weights: { ...before.weights } }, after: { weights } };
        await this.#write(actor, 'setWeights', after, changes, requestId, session);
        return this.#view(after, session);
      }),
    );
  }
}
