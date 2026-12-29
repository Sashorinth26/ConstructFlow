// Purchase orders (M1.5). Owner: M1.
// An order is made from a SELECTED quotation. The server copies supplier, project,
// warehouse, lines, quantities, prices and the delivery charge; the client sends only the
// quotation and the promised date, and prices never change afterwards. Issuing checks the
// budget and marks the requisition as ordered; cancelling and closing short take back
// only what is still held, once (D57, D58).
//
// Prices (D121): sent only to a reader with procurement.quotation.read, or
// finance.cost.read for the project of the order. Others get no price, total, delivery
// charge or typed reason, in the list, the details and the history.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { Money } from '@constructflow/shared/src/money.js';
import {
  ACTIVE_ORDER_STATUSES,
  BUYABLE_REQUISITION_STATUSES,
  OPEN_ORDER_STATUSES,
} from '@constructflow/shared/src/procurement/statuses.js';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError, ValidationError } from '../../../common/errors/errors.js';
import { fieldError, logged, readRecord, saved, stale, text, workedOn } from '../../../common/records/documentParts.js';
import { orderedStatus } from '../domain/orderedStatus.js';
import { purchaseOrderModel } from '../models/purchaseOrder.model.js';
import { quotationModel } from '../models/quotation.model.js';
import { requisitionModel } from '../models/requisition.model.js';
import { supplierModel } from '../models/supplier.model.js';
import { outstandingOf } from '../records/OrderRecords.js';

const PLACES = ['project', 'warehouse'];
// A refill has no project: nobody who is limited to projects sees it (D125).
const placesOf = (record) => ({ project: record.projectId ?? [], warehouse: record.warehouseId });
const day = (date) => date.toISOString().slice(0, 10);
const money = (cents) => Money.fromCents(cents).toText();
const brief = (record) => ({ id: String(record._id), status: record.status, version: record.version });
const closedRequest = () => new ConflictError('WRONG_STATUS', 'The site request is closed.');

// What is saved in the audit log. It holds prices: the AuditRedactor hides them from
// readers who may not see them.
const shown = (record) => ({
  number: record.number,
  promisedDate: day(record.promisedDate),
  deliveryCharge: money(record.deliveryChargeCents),
  total: money(record.totalCents),
  lines: record.lines.map((line) => ({
    material: line.material.code,
    quantity: text(line.orderedQuantity, line.material),
    netUnitPrice: money(line.netUnitPriceCents),
  })),
});

export class OrderActions {
  #orders;
  #quotations;
  #requisitions;
  #suppliers;
  #transactions;
  #repeats;
  #audit;
  #numbers;
  #history;
  #scope;
  #supplierRecords;
  #requests;
  #projects;
  #materials;
  #stock;
  #budgets;
  #orderRecords;
  #now;
  #status;

  constructor(services) {
    const { connection, audit, scope, now = () => new Date() } = services;
    this.#orders = purchaseOrderModel(connection);
    this.#quotations = quotationModel(connection);
    this.#requisitions = requisitionModel(connection);
    this.#suppliers = supplierModel(connection);
    this.#transactions = services.transactions;
    this.#repeats = services.repeats;
    this.#audit = audit;
    this.#numbers = services.numbers;
    this.#history = services.history;
    this.#scope = scope;
    this.#supplierRecords = services.supplierRecords;
    this.#requests = services.requestRecords;
    this.#projects = services.projectRecords;
    this.#materials = services.materialRecords;
    this.#stock = services.stockRecords;
    this.#budgets = services.budgetRecords;
    this.#orderRecords = services.orderRecords;
    this.#now = now;

    const action = (name, from, to, more) => ({ permission: `procurement.order.${name}`, from, to, ...more });
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'purchaseOrder',
        scope: { places: PLACES, of: placesOf },
        actions: {
          submit: action('prepare', ['DRAFT'], 'SUBMITTED', { submits: true }),
          approve: action('approve', ['SUBMITTED'], 'APPROVED', { otherPerson: true, approves: true }),
          reject: action('approve', ['SUBMITTED'], 'DRAFT', { reason: true, rejects: true }),
          issue: action('issue', ['APPROVED'], 'ISSUED', { versioned: true }),
          cancel: action('close', ['DRAFT', 'APPROVED', 'ISSUED'], 'CANCELLED', { reason: true }),
          // Closing the last open quantity ends the order; closing only some lines keeps
          // its status (design/09, section 6).
          closeShort: action('close', OPEN_ORDER_STATUSES, 'CLOSED_SHORT', { reason: true, versioned: true }),
          closeIssuedLines: action('close', ['ISSUED'], 'ISSUED', { reason: true, versioned: true }),
          closeReceivingLines: action('close', ['PARTLY_RECEIVED'], 'PARTLY_RECEIVED', { reason: true, versioned: true }),
        },
      },
    );
  }

  async prepare() {
    await this.#orders.init();
  }

  #today() {
    return businessDay(this.#now());
  }

  // Today or later in Sri Lanka, when the order is created, changed or submitted. Not
  // checked again at approval or issue.
  #requirePromised(date) {
    if (date < this.#today()) throw fieldError('promisedDate', 'The promised date cannot be before today.');
  }

  async #seesPrices(actor, order) {
    const places = placesOf(order);
    if (await this.#scope.allows(actor, 'procurement.quotation.read', places)) return true;
    return Boolean(order.projectId) && this.#scope.allows(actor, 'finance.cost.read', places);
  }

  async #view(actor, record, session) {
    const read = (query) => query.session(session ?? null).lean();
    const prices = await this.#seesPrices(actor, record);
    const quotation = await read(this.#quotations.findById(record.quotationId));
    const requisition = await read(this.#requisitions.findById(record.requisitionId));
    const supplier = await read(this.#suppliers.findById(record.supplierId));
    const warehouse = await this.#stock.getWarehouse(record.warehouseId);
    const project = record.projectId ? await this.#projects.get(record.projectId) : null;
    const confirmed = record.priceConfirmation?.at ? record.priceConfirmation : null;
    const rejection = record.status === 'DRAFT' ? record.lastRejection : null;
    const claim = (line) => requisition.lines.find((entry) => String(entry._id) === String(line.requisitionLineId));
    const view = {
      id: String(record._id),
      number: record.number,
      quotationId: String(record.quotationId),
      quotationNumber: quotation.number,
      quotationValidUntil: day(quotation.validUntil),
      quotationExpired: day(quotation.validUntil) < this.#today(),
      requisitionId: String(record.requisitionId),
      requisitionNumber: requisition.number,
      requestClosed: requisition.lines.some((line) => line.allocationEnded),
      supplier: { id: String(supplier._id), code: supplier.code, name: supplier.name },
      projectId: project?.projectId ?? null,
      projectName: project?.name ?? null,
      warehouseId: warehouse.warehouseId,
      warehouseName: warehouse.name,
      promisedDate: day(record.promisedDate),
      late: OPEN_ORDER_STATUSES.includes(record.status) && day(record.promisedDate) < this.#today(),
      status: record.status,
      version: record.version,
      submissionCount: record.submissionCount,
      issuedAt: record.issuedAt ?? null,
      returned: rejection?.time ? { time: rejection.time, reason: prices ? rejection.reason : null } : null,
      priceConfirmed: confirmed ? { at: confirmed.at, note: prices ? confirmed.note : null } : null,
      pricesShown: prices,
      lines: record.lines.map((line) => {
        const show = (thousandths) => text(thousandths, line.material);
        return {
          id: String(line._id),
          material: saved(line.material),
          ordered: show(line.orderedQuantity),
          accepted: show(line.acceptedQuantity),
          outstanding: show(record.status === 'CANCELLED' ? 0 : outstandingOf(line)),
          closed: show(line.closedQuantity),
          billed: show(line.billedQuantity),
          // What of it is for the site request now (D58): null for a refill.
          forRequest: line.siteRequestLineId
            ? show(OPEN_ORDER_STATUSES.includes(record.status) ? Math.min(claim(line).claimedQuantity, outstandingOf(line)) : 0)
            : null,
          ...(prices
            ? { netUnitPrice: money(line.netUnitPriceCents), lineTotal: money(line.lineTotalCents) }
            : {}),
        };
      }),
    };
    if (!prices) return view;
    return { ...view, deliveryCharge: money(record.deliveryChargeCents), total: money(record.totalCents) };
  }

  async list(actor, { page = 1, pageSize = 25, status, requisitionId, quotationId }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    if (requisitionId) wanted.push({ requisitionId });
    if (quotationId) wanted.push({ quotationId });
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#orders.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#orders.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(actor, record)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await readRecord(this.#orders, id);
    await this.#scope.require(actor, placesOf(record));
    const view = await this.#view(actor, record);
    view.youWorkedOnIt = workedOn(record, actor);
    const history = await this.#history.of('purchaseOrder', record._id);
    // The reader is still told that a reason was typed, without its text.
    const unread = ({ reason, ...entry }) => (reason ? { ...entry, reasonHidden: true } : entry);
    view.history = view.pricesShown ? history : history.map(unread);
    const budget = await this.#budgetState(actor, record);
    if (budget) view.budget = budget;
    return view;
  }

  // What an order would add to the commitments of its project when it is issued (design/08,
  // section 13): the difference between order price and expected price of what is bought
  // for the request, and the delivery charge. The quantity itself is committed already.
  async #extraCents(record, requisition, session) {
    const projectId = String(record.projectId);
    const { lines } = await this.#orderRecords.getOrderedPrices(projectId, session);
    const added = [];
    for (const line of record.lines) {
      const claim = requisition.lines.find((entry) => String(entry._id) === String(line.requisitionLineId));
      const quantity = Math.min(claim.claimedQuantity, line.orderedQuantity);
      if (!line.siteRequestLineId || quantity === 0) continue;
      const { netUnitPriceCents } = line;
      added.push({ siteRequestLineId: String(line.siteRequestLineId), quantity, netUnitPriceCents });
    }
    const before = await this.#requests.getCommitted(projectId, session, lines);
    const after = await this.#requests.getCommitted(projectId, session, [...lines, ...added]);
    return after.committedCents - before.committedCents + record.deliveryChargeCents;
  }

  // The shortfall is told only to who may see costs of this project (D121, F080).
  async #overBudget(actor, record, shortfallCents) {
    const may = await this.#scope.allows(actor, 'finance.cost.read', placesOf(record));
    return may ? money(shortfallCents) : null;
  }

  // For who works on a project order that is not issued yet: within or over the budget.
  async #budgetState(actor, record) {
    if (!record.projectId || !['DRAFT', 'SUBMITTED', 'APPROVED'].includes(record.status)) return null;
    const works = ['prepare', 'approve', 'issue'].map((name) =>
      this.#scope.allows(actor, `procurement.order.${name}`, placesOf(record)),
    );
    if (!(await Promise.all(works)).some(Boolean)) return null;
    const requisition = await this.#requisitions.findById(record.requisitionId).lean();
    try {
      const { availableCents } = await this.#budgets.getPosition(String(record.projectId));
      const left = availableCents - (await this.#extraCents(record, requisition));
      if (left >= 0) return { state: 'WITHIN', shortfall: null };
      return { state: 'OVER', shortfall: await this.#overBudget(actor, record, -left) };
    } catch (error) {
      if (error.code === 'WRONG_STATUS') return { state: 'NO_BUDGET', shortfall: null };
      throw error;
    }
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `purchaseOrder.${action}`, recordType: 'purchaseOrder', recordId: record._id, requestId, changes },
      session,
    );
  }

  // The requisition, written first: every change of its orders, of its requests for
  // quotation, its cancellation and the closing of its site request then conflict in the
  // database, and the repeated one sees what the other did.
  #lockRequisition(requisitionId, session) {
    return this.#requisitions
      .findOneAndUpdate({ _id: requisitionId }, { $inc: { rfqLock: 1 } }, { returnDocument: 'after', session })
      .lean();
  }

  // An order is bought only for an approved requisition of an open site request. So a
  // selected quotation of a cancelled requisition never becomes an order (D139, F086).
  #requireBuyable(requisition) {
    if (!BUYABLE_REQUISITION_STATUSES.includes(requisition.status)) {
      throw new ConflictError('WRONG_STATUS', `${requisition.number} is not approved.`);
    }
    if (requisition.lines.some((line) => line.allocationEnded)) throw closedRequest();
  }

  // Every line must still be wanted, and for a site request still hold its full quantity:
  // otherwise what was given back could be bought twice.
  #requireHeld(requisition, lines) {
    for (const { requisitionLineId, quantity } of lines) {
      const claim = requisition.lines.find((entry) => String(entry._id) === String(requisitionLineId));
      if (claim.releasedAt) {
        throw new ConflictError('WRONG_STATUS', `${claim.material.name} was released from ${requisition.number}.`);
      }
      if (requisition.sourceType === 'SITE_REQUEST' && claim.claimedQuantity < quantity) {
        throw new ConflictError(
          'WRONG_STATUS',
          `${claim.material.name}: ${requisition.number} no longer holds the full quantity for the site request.`,
        );
      }
    }
  }

  // Submit, approve and issue are new work: blocked on hold and for inactive records
  // (design/02, D61, D62).
  async #newWork(record, requisition, session) {
    this.#requireBuyable(requisition);
    this.#requireHeld(
      requisition,
      record.lines.map((line) => ({ requisitionLineId: line.requisitionLineId, quantity: line.orderedQuantity })),
    );
    if (requisition.sourceType === 'SITE_REQUEST') {
      const line = await this.#requests.getLine(record.lines[0].siteRequestLineId, session);
      await this.#projects.lockActiveSite(line.siteId, session);
    }
    await this.#stock.lockWarehouse(record.warehouseId, session);
    for (const line of record.lines) await this.#materials.requireActive(line.materialId);
    await this.#supplierRecords.requireActive(record.supplierId);
  }

  async create(actor, { quotationId, promisedDate }, requestId) {
    this.#requirePromised(promisedDate);
    const number = await this.#numbers.next('purchaseOrders');
    return this.#transactions.run(async (session) => {
      const quotation = await this.#quotations.findById(quotationId).session(session).lean();
      if (!quotation) throw fieldError('quotationId', 'Choose a selected quotation.');
      const requisition = await this.#lockRequisition(quotation.requisitionId, session);
      const places = placesOf({ projectId: requisition.projectId, warehouseId: requisition.warehouseId });
      await this.#scope.require(actor, places);
      if (quotation.status !== 'SELECTED') {
        throw new ConflictError('WRONG_STATUS', 'Only a selected quotation can be ordered.');
      }
      this.#requireBuyable(requisition);
      const other = await this.#orders
        .findOne({ quotationId, status: { $in: ACTIVE_ORDER_STATUSES } })
        .session(session)
        .lean();
      if (other) {
        throw new ConflictError('HAS_DEPENDENT_RECORDS', `This quotation is already ordered with ${other.number}.`);
      }
      this.#requireHeld(requisition, quotation.lines);
      const lines = quotation.lines.map((line) => ({
        quotationLineId: line._id,
        requisitionLineId: line.requisitionLineId,
        siteRequestLineId: requisition.lines.find((entry) => String(entry._id) === String(line.requisitionLineId))
          .siteRequestLineId,
        materialId: line.materialId,
        material: saved(line.material),
        orderedQuantity: line.quantity,
        netUnitPriceCents: line.netUnitPriceCents,
        lineTotalCents: line.lineTotalCents,
      }));
      const [made] = await this.#orders.create(
        [
          {
            number,
            quotationId: quotation._id,
            requisitionId: requisition._id,
            supplierId: quotation.supplierId,
            projectId: requisition.projectId,
            warehouseId: requisition.warehouseId,
            deliveryChargeCents: quotation.deliveryChargeCents,
            totalCents: quotation.totalCents,
            lines,
            promisedDate,
            createdBy: actor.id,
          },
        ],
        { session },
      );
      await this.#write(actor, 'create', made, { after: shown(made.toObject()) }, requestId, session);
      return this.#view(actor, made.toObject(), session);
    });
  }

  // Only a draft, and only the promised date. Editing a draft is always possible (D61).
  async update(actor, id, { version, promisedDate }, requestId) {
    return this.#transactions.run(async (session) => {
      const before = await readRecord(this.#orders, id, session);
      await this.#scope.require(actor, placesOf(before));
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      this.#requirePromised(promisedDate ?? day(before.promisedDate));
      const after = await this.#orders
        .findOneAndUpdate(
          { _id: id, version, status: 'DRAFT' },
          {
            $set: { updatedBy: actor.id, ...(promisedDate ? { promisedDate } : {}) },
            $inc: { version: 1 },
            $addToSet: { editedBy: actor.id },
          },
          { returnDocument: 'after', session },
        )
        .lean();
      if (!after) throw stale();
      await this.#write(actor, 'update', after, { before: shown(before), after: shown(after) }, requestId, session);
      return this.#view(actor, after, session);
    });
  }

  async remove(actor, id, { version }, requestId) {
    await this.#transactions.run(async (session) => {
      const record = await readRecord(this.#orders, id, session);
      await this.#scope.require(actor, placesOf(record));
      if (record.status !== 'DRAFT' || record.submissionCount > 0) {
        throw new ConflictError('WRONG_STATUS', 'An order that was submitted is never deleted. Cancel it.');
      }
      if (record.version !== version) throw stale();
      await this.#lockRequisition(record.requisitionId, session);
      const result = await this.#orders.deleteOne({ _id: id, version, status: 'DRAFT' }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  // One status step: statusChange, then what belongs to it, saved in one write.
  async #step(action, actor, record, { version, reason }, requestId, session, work) {
    const changes = await this.#status.apply({
      action,
      actor,
      record,
      version,
      reason,
      requestId,
      session,
      content: shown(record),
      save: async (values) => {
        const more = (await work?.()) ?? {};
        const result = await this.#orders.updateOne(
          { _id: record._id, version: record.version },
          { ...values, ...more, lines: record.lines },
          { session },
        );
        if (result.matchedCount !== 1) throw stale();
      },
    });
    return { ...record, ...changes };
  }

  #entry(actor, action, id, requestId) {
    return { userId: actor.id, action: `purchaseOrder.${action}`, recordType: 'purchaseOrder', recordId: id, requestId };
  }

  // submit, approve, reject. No repeat key (D55 S8): a second time finds the status changed.
  async changeStatus(actor, id, action, input, requestId) {
    return logged(this.#audit, this.#entry(actor, action, id, requestId), () =>
      this.#transactions.run(async (session) => {
        const record = await readRecord(this.#orders, id, session);
        const after = await this.#step(action, actor, record, input, requestId, session, async () => {
          const requisition = await this.#lockRequisition(record.requisitionId, session);
          if (action === 'reject') return;
          if (action === 'submit') this.#requirePromised(day(record.promisedDate));
          await this.#newWork(record, requisition, session);
        });
        return this.#view(actor, after, session);
      }),
    );
  }

  // A request with an Idempotency-Key: a repeat gets the first answer, after checking
  // access again (D115). The answer holds no price.
  async #keyed(actor, action, id, requestId, repeat, work) {
    const found = await readRecord(this.#orders, id);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    return logged(this.#audit, this.#entry(actor, action, id, requestId), () =>
      this.#repeats.run(repeat, { access }, async (session) =>
        brief(await work(await readRecord(this.#orders, id, session), session)),
      ),
    );
  }

  // orderedQuantity of the requisition lines, up or down, and the status that follows.
  async #markOrdered(requisition, record, sign, session) {
    for (const line of record.lines) {
      const wanted = requisition.lines.find((entry) => String(entry._id) === String(line.requisitionLineId));
      wanted.orderedQuantity += sign * line.orderedQuantity;
    }
    const status = orderedStatus(requisition.lines);
    await this.#requisitions.updateOne(
      { _id: requisition._id },
      { $set: { lines: requisition.lines, status }, $inc: { version: 1 } },
      { session },
    );
  }

  async issue(actor, id, { version, priceNote }, requestId, repeat) {
    return this.#keyed(actor, 'issue', id, requestId, repeat, async (record, session) => {
      const quotation = await this.#quotations.findById(record.quotationId).session(session).lean();
      const expired = day(quotation.validUntil) < this.#today();
      const note = expired ? priceNote?.trim() : undefined;
      return this.#step('issue', actor, record, { version, reason: note }, requestId, session, async () => {
        const requisition = await this.#lockRequisition(record.requisitionId, session);
        await this.#newWork(record, requisition, session);
        if (expired && !note) {
          const message = 'The quotation has expired. Type how the supplier confirmed the price.';
          throw new ValidationError(message, [{ field: 'priceNote', message }]);
        }
        // Before the order counts as issued. A refill order uses no project budget (D64).
        if (record.projectId) await this.#holdBudget(actor, record, requisition, session);
        await this.#markOrdered(requisition, record, 1, session);
        const at = this.#now();
        return {
          issuedAt: at,
          issuedBy: actor.id,
          ...(note ? { priceConfirmation: { by: actor.id, at, note } } : {}),
        };
      });
    });
  }

  async #holdBudget(actor, record, requisition, session) {
    const projectId = String(record.projectId);
    const extra = await this.#extraCents(record, requisition, session);
    try {
      await this.#budgets.checkAndHold(projectId, extra, { sourceType: 'PURCHASE_ORDER', sourceId: String(record._id) }, session);
    } catch (error) {
      if (error.code !== 'BUDGET_EXCEEDED') throw error;
      const short = await this.#overBudget(actor, record, error.shortfallCents);
      throw new ConflictError(
        'BUDGET_EXCEEDED',
        `This order is over the budget of the project.${short ? ` Short by LKR ${short}.` : ''}`,
      );
    }
  }

  // DRAFT and APPROVED hold nothing. An issued order gives its orderedQuantity back once;
  // what is being bought for the request stays claimed by the requisition (design/09).
  async cancel(actor, id, { version, reason }, requestId, repeat) {
    return this.#keyed(actor, 'cancel', id, requestId, repeat, async (record, session) => {
      if (record.lines.some((line) => line.acceptedQuantity > 0)) {
        throw new ConflictError('HAS_DEPENDENT_RECORDS', 'Something of this order was accepted. Close it short instead.');
      }
      // What was closed short is short again on the site request. Cancelling would let the
      // whole quotation be ordered again, and those goods be bought twice.
      if (record.lines.some((line) => line.closedQuantity > 0)) {
        throw new ConflictError(
          'HAS_DEPENDENT_RECORDS',
          'A line of this order was closed short. Close the remaining lines short instead.',
        );
      }
      return this.#step('cancel', actor, record, { version, reason }, requestId, session, async () => {
        const requisition = await this.#lockRequisition(record.requisitionId, session);
        if (record.status !== 'ISSUED') return;
        await this.#markOrdered(requisition, record, -1, session);
      });
    });
  }

  // Only what is still outstanding is closed, and only what is still claimed is released,
  // once (D57, D58). For a closed site request nothing is claimed any more.
  async closeShort(actor, id, { version, reason, lineIds }, requestId, repeat) {
    return this.#keyed(actor, 'closeShort', id, requestId, repeat, async (record, session) => {
      const chosen = new Set(lineIds);
      const lines = record.lines.filter((line) => chosen.has(String(line._id)));
      const rest = record.lines.filter((line) => !chosen.has(String(line._id)));
      const ends = rest.every((line) => outstandingOf(line) === 0);
      const partly = record.status === 'PARTLY_RECEIVED' ? 'closeReceivingLines' : 'closeIssuedLines';
      const action = ends ? 'closeShort' : partly;
      return this.#step(action, actor, record, { version, reason }, requestId, session, async () => {
        if (lines.length !== chosen.size || lines.some((line) => outstandingOf(line) === 0)) {
          throw fieldError('lineIds', 'Choose lines of this order that still have something to deliver.');
        }
        const requisition = await this.#lockRequisition(record.requisitionId, session);
        let released = false;
        for (const line of lines) {
          const open = outstandingOf(line);
          line.closedQuantity += open;
          const claim = requisition.lines.find((entry) => String(entry._id) === String(line.requisitionLineId));
          const back = Math.min(claim.claimedQuantity, open);
          if (back === 0) continue;
          await this.#requests.removeRequisitioned(claim.siteRequestLineId, back, session);
          claim.claimedQuantity -= back;
          released = true;
        }
        if (released) {
          await this.#requisitions.updateOne(
            { _id: requisition._id },
            { $set: { lines: requisition.lines }, $inc: { version: 1 } },
            { session },
          );
        }
      });
    });
  }
}
