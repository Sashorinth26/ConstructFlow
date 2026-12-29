// Supplier quotations and their comparison (M1.4). Owner: M1.
// An officer enters the prices an invited supplier gave, records them, and selects one.
// The server copies materials and quantities and calculates net prices, totals, scores and
// ranks; nothing of that is taken from the client. No purchase order is made here.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { InputError } from '@constructflow/shared/src/inputError.js';
import { Money } from '@constructflow/shared/src/money.js';
import { discountHundredths } from '@constructflow/shared/src/procurement/schemas.js';
import {
  ACTIVE_QUOTATION_STATUSES,
  BUYABLE_REQUISITION_STATUSES,
  NEUTRAL_RATING_HUNDREDTHS,
  OPEN_RFQ_STATUSES,
} from '@constructflow/shared/src/procurement/statuses.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { noPlace } from '../../../common/auth/access.js';
import { statusChange } from '../../../common/auth/statusChange.js';
import { userModel } from '../../../common/auth/user.model.js';
import { ConflictError, ValidationError } from '../../../common/errors/errors.js';
import { fieldError, logged, readRecord, saved, stale, text } from '../../../common/records/documentParts.js';
import { rankOffers } from '../domain/supplierScoring.js';
import { quotationModel } from '../models/quotation.model.js';
import { requisitionModel } from '../models/requisition.model.js';
import { rfqModel } from '../models/rfq.model.js';
import { supplierModel } from '../models/supplier.model.js';

const day = (date) => date.toISOString().slice(0, 10);
const money = (cents) => Money.fromCents(cents).toText();
// 1250 -> "12.50"
const percent = (hundredths) => (hundredths / 100).toFixed(2);
// Was a requisition line of this quotation released (D153)? Then it is never selected or
// ordered.
const releasedAny = (requisition, quotation) =>
  quotation.lines.some((line) =>
    requisition.lines.some((entry) => entry.releasedAt && String(entry._id) === String(line.requisitionLineId)),
  );
const reasonNeeded = () => {
  const message = 'This offer is not ranked first. Give a reason for choosing it.';
  return new ValidationError(message, [{ field: 'reason', message }]);
};

// What is saved in the audit log. It holds prices: the AuditRedactor hides it from
// readers without procurement.quotation.read.
const shown = (record) => ({
  validUntil: day(record.validUntil),
  deliveryDays: record.deliveryDays,
  supplierReference: record.supplierReference ?? '',
  deliveryCharge: money(record.deliveryChargeCents),
  total: money(record.totalCents),
  lines: record.lines.map((line) => ({
    material: line.material.code,
    quantity: text(line.quantity, line.material),
    unitPrice: money(line.unitPriceCents),
    discount: percent(line.discountHundredths),
    netUnitPrice: money(line.netUnitPriceCents),
  })),
});

// What the comparison needs of a quotation's supplier and rating.
const ratingOf = (source) => (source?.ratingCount > 0 ? source.ratingHundredths : null);

export class QuotationActions {
  #quotations;
  #rfqs;
  #requisitions;
  #suppliers;
  #users;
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
    this.#quotations = quotationModel(connection);
    this.#rfqs = rfqModel(connection);
    this.#requisitions = requisitionModel(connection);
    this.#suppliers = supplierModel(connection);
    this.#users = userModel(connection);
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

    const record = 'procurement.quotation.record';
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'quotation',
        scope: noPlace('Only roles that see all purchasing have access to quotations.'),
        actions: {
          record: { permission: record, from: ['DRAFT'], to: 'RECORDED', submits: true },
          withdraw: { permission: record, from: ['RECORDED'], to: 'WITHDRAWN', reason: true, versioned: true },
          select: { permission: 'procurement.quotation.select', from: ['RECORDED'], to: 'SELECTED', versioned: true },
        },
      },
    );
  }

  async prepare() {
    await this.#quotations.init();
  }

  #today() {
    return businessDay(this.#now());
  }

  #expired(quotation) {
    return day(quotation.validUntil) < this.#today();
  }

  #requireValidUntil(validUntil) {
    if (validUntil < this.#today()) throw fieldError('validUntil', 'The quotation has already expired.');
  }

  // The request, written first: a quotation change and a closing, a cancellation, a change
  // of weights or a selection of the same request cannot then both pass their checks.
  async #lockRfq(id, session) {
    const rfq = await this.#rfqs
      .findOneAndUpdate({ _id: id }, { $inc: { quoteLock: 1 } }, { returnDocument: 'after', session })
      .lean();
    if (!rfq) throw fieldError('rfqId', 'Choose a request for quotation.');
    return rfq;
  }

  // Prices are entered and recorded only while the request is SENT (D137).
  #requireSent(rfq) {
    if (rfq.status !== 'SENT') {
      throw new ConflictError('WRONG_STATUS', 'Quotations are entered only while the request for quotation is sent.');
    }
  }

  async #requireInvited(rfq, supplierId) {
    if (!rfq.supplierIds.map(String).includes(String(supplierId))) {
      throw fieldError('supplierId', 'This supplier was not invited.');
    }
    await this.#supplierRecords.requireActive(supplierId);
  }

  // The server's own copy of every request line, with the prices that were typed.
  #priced(rfq, { lines, deliveryCharge }) {
    const given = new Map(lines.map((line, index) => [line.rfqLineId, { ...line, index }]));
    const everyLineOnce =
      given.size === lines.length &&
      lines.length === rfq.lines.length &&
      rfq.lines.every((line) => given.has(String(line._id)));
    if (!everyLineOnce) throw fieldError('lines', 'Give a price for every line of the request, each once.');

    const charge = Money.parse(deliveryCharge, { field: 'deliveryCharge', allowZero: true });
    let total = charge;
    const priced = rfq.lines.map((line) => {
      const { unitPrice, discount, index } = given.get(String(line._id));
      const price = Money.parseUnitPrice(unitPrice, { field: `lines.${index}.unitPrice` });
      const off = discountHundredths(discount);
      const net = price.lessPercent(off);
      if (net.isZero()) {
        throw new InputError('After the discount the price is less than one cent.', `lines.${index}.discount`);
      }
      const lineTotal = net.times(Quantity.fromThousandths(line.quantity, line.material));
      total = total.add(lineTotal);
      return {
        rfqLineId: line._id,
        requisitionLineId: line.requisitionLineId,
        materialId: line.materialId,
        material: saved(line.material),
        quantity: line.quantity,
        unitPriceCents: price.cents,
        discountHundredths: off,
        netUnitPriceCents: net.cents,
        lineTotalCents: lineTotal.cents,
      };
    });
    if (total.isZero()) throw fieldError('lines', 'The total must be more than zero.');
    return {
      lines: priced,
      deliveryChargeCents: charge.cents,
      totalCents: total.cents,
    };
  }

  async #view(record, session) {
    const read = (query) => query.session(session ?? null).lean();
    const rfq = await read(this.#rfqs.findById(record.rfqId));
    const requisition = await read(this.#requisitions.findById(record.requisitionId));
    const supplier = await read(this.#suppliers.findById(record.supplierId));
    // Before recording, the rating of today; afterwards the saved one (D34).
    const rating = ratingOf(record.submittedAt ? record : supplier);
    const { selection } = record;
    const chosenBy = selection?.by ? await read(this.#users.findById(selection.by).select('name')) : null;
    const goods = record.totalCents - record.deliveryChargeCents;
    return {
      id: String(record._id),
      number: record.number,
      rfqId: String(record.rfqId),
      rfqNumber: rfq.number,
      rfqStatus: rfq.status,
      requisitionId: String(record.requisitionId),
      requisitionNumber: requisition.number,
      requisitionCancelled: requisition.status === 'CANCELLED',
      released: releasedAny(requisition, record),
      supplier: { id: String(supplier._id), code: supplier.code, name: supplier.name, active: supplier.active },
      supplierReference: record.supplierReference ?? '',
      validUntil: day(record.validUntil),
      expired: this.#expired(record),
      late: Boolean(record.submittedAt) && businessDay(record.submittedAt) > day(rfq.dueDate),
      deliveryDays: record.deliveryDays,
      deliveryCharge: money(record.deliveryChargeCents),
      linesTotal: money(goods),
      total: money(record.totalCents),
      rating: rating === null ? null : rating / 100,
      status: record.status,
      version: record.version,
      lines: record.lines.map((line) => ({
        id: String(line._id),
        rfqLineId: String(line.rfqLineId),
        material: saved(line.material),
        quantity: text(line.quantity, line.material),
        unitPrice: money(line.unitPriceCents),
        discount: percent(line.discountHundredths),
        netUnitPrice: money(line.netUnitPriceCents),
        lineTotal: money(line.lineTotalCents),
      })),
      selection: selection?.rank
        ? {
            score: selection.score,
            priceScore: selection.priceScore,
            deliveryScore: selection.deliveryScore,
            qualityScore: selection.qualityScore,
            rank: selection.rank,
            compared: selection.compared,
            by: chosenBy?.name ?? 'Unknown user',
            at: selection.at,
            reason: selection.reason ?? '',
          }
        : null,
      withdrawal: record.withdrawal?.reason ? { reason: record.withdrawal.reason, time: record.withdrawal.at } : null,
    };
  }

  async list(actor, { page = 1, pageSize = 25, status, rfqId }) {
    const filter = {};
    if (status) filter.status = status;
    if (rfqId) filter.rfqId = rfqId;
    const [records, total] = await Promise.all([
      this.#quotations.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#quotations.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await readRecord(this.#quotations, id);
    const view = await this.#view(record);
    view.history = await this.#history.of('quotation', record._id);
    return view;
  }

  // RECORDED offers that have not expired, ranked with the request's weights.
  #rank(rfq, quotations) {
    return rankOffers(
      quotations
        .filter((quotation) => quotation.status === 'RECORDED' && !this.#expired(quotation))
        .map((quotation) => ({
          id: String(quotation._id),
          supplierId: String(quotation.supplierId),
          totalCents: quotation.totalCents,
          deliveryDays: quotation.deliveryDays,
          ratingHundredths: ratingOf(quotation) ?? NEUTRAL_RATING_HUNDREDTHS,
        })),
      rfq.weights,
    );
  }

  // GET /rfqs/:id/comparison. After a selection no offer is RECORDED any more, so nothing
  // is ranked again: the selected offer shows its saved score and rank.
  async comparison(actor, rfqId) {
    const rfq = await readRecord(this.#rfqs, rfqId);
    const found = await this.#quotations
      .find({ rfqId, status: { $in: ['RECORDED', 'SELECTED', 'NOT_SELECTED'] } })
      .sort({ _id: 1 })
      .lean();
    const selected = found.find((quotation) => quotation.status === 'SELECTED');
    const ranking = new Map(this.#rank(rfq, found).map((entry) => [entry.id, entry]));
    const offers = await Promise.all(
      found.map(async (quotation) => {
        const view = await this.#view(quotation);
        const entry = ranking.get(view.id);
        return {
          ...view,
          scoring: entry
            ? { rank: entry.rank, score: entry.score, ...entry.parts }
            : quotation === selected
              ? {
                  rank: view.selection.rank,
                  score: view.selection.score,
                  price: view.selection.priceScore,
                  delivery: view.selection.deliveryScore,
                  quality: view.selection.qualityScore,
                }
              : null,
        };
      }),
    );
    // Ranked offers first, best first; the others in the order they were entered.
    offers.sort((a, b) => (a.scoring?.rank ?? Infinity) - (b.scoring?.rank ?? Infinity));
    return {
      rfqId: String(rfq._id),
      rfqNumber: rfq.number,
      rfqStatus: rfq.status,
      dueDate: day(rfq.dueDate),
      weights: { ...rfq.weights },
      lines: rfq.lines.map((line) => ({
        id: String(line._id),
        material: saved(line.material),
        quantity: text(line.quantity, line.material),
      })),
      selectedId: selected ? String(selected._id) : null,
      offers,
    };
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `quotation.${action}`, recordType: 'quotation', recordId: record._id, requestId, changes },
      session,
    );
  }

  async #requireNoOther(rfqId, supplierId, session) {
    const other = await this.#quotations
      .findOne({ rfqId, supplierId, status: { $in: ACTIVE_QUOTATION_STATUSES } })
      .session(session)
      .lean();
    if (other) {
      throw new ConflictError(
        'HAS_DEPENDENT_RECORDS',
        `This supplier already has quotation ${other.number} for this request. Delete the draft, or withdraw it, first.`,
      );
    }
  }

  async create(actor, input, requestId) {
    const { rfqId, supplierId, supplierReference, validUntil, deliveryDays } = input;
    const number = await this.#numbers.next('quotations');
    return this.#transactions.run(async (session) => {
      const rfq = await this.#lockRfq(rfqId, session);
      this.#requireSent(rfq);
      await this.#requireInvited(rfq, supplierId);
      this.#requireValidUntil(validUntil);
      await this.#requireNoOther(rfq._id, supplierId, session);
      const [made] = await this.#quotations.create(
        [
          {
            number,
            rfqId: rfq._id,
            requisitionId: rfq.requisitionId,
            supplierId,
            supplierReference,
            validUntil,
            deliveryDays,
            ...this.#priced(rfq, input),
            createdBy: actor.id,
          },
        ],
        { session },
      );
      await this.#write(actor, 'create', made, { after: shown(made.toObject()) }, requestId, session);
      return this.#view(made.toObject(), session);
    });
  }

  // Only a draft. A field that was not sent stays as it is.
  async update(actor, id, input, requestId) {
    const { version, supplierReference, validUntil, deliveryDays, deliveryCharge, lines } = input;
    return this.#transactions.run(async (session) => {
      const before = await readRecord(this.#quotations, id, session);
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      const rfq = await this.#lockRfq(before.rfqId, session);
      this.#requireSent(rfq);
      const set = { updatedBy: actor.id };
      if (supplierReference !== undefined) set.supplierReference = supplierReference;
      if (deliveryDays !== undefined) set.deliveryDays = deliveryDays;
      if (validUntil && validUntil !== day(before.validUntil)) {
        this.#requireValidUntil(validUntil);
        set.validUntil = validUntil;
      }
      if (lines !== undefined || deliveryCharge !== undefined) {
        const current = {
          lines: before.lines.map((line) => ({
            rfqLineId: String(line.rfqLineId),
            unitPrice: money(line.unitPriceCents),
            discount: percent(line.discountHundredths),
          })),
          deliveryCharge: money(before.deliveryChargeCents),
        };
        Object.assign(
          set,
          this.#priced(rfq, { lines: lines ?? current.lines, deliveryCharge: deliveryCharge ?? current.deliveryCharge }),
        );
      }
      const after = await this.#quotations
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

  // Only a draft, which was never recorded: there is no way back to draft.
  async remove(actor, id, { version }, requestId) {
    await this.#transactions.run(async (session) => {
      const record = await readRecord(this.#quotations, id, session);
      if (record.status !== 'DRAFT') {
        throw new ConflictError('WRONG_STATUS', 'A recorded quotation is never deleted. Withdraw it.');
      }
      if (record.version !== version) throw stale();
      await this.#lockRfq(record.rfqId, session);
      const result = await this.#quotations.deleteOne({ _id: id, version, status: 'DRAFT' }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  async #save(record, values, session, more = {}) {
    const result = await this.#quotations.updateOne(
      { _id: record._id, version: record.version },
      { ...values, ...more },
      { session },
    );
    if (result.matchedCount !== 1) throw stale();
    return { ...record, ...values, ...more };
  }

  // Recording checks the offer again, keeps the rating of today and, with the first
  // quotation, fixes the weights (D25).
  async #recordOffer(record, values, session) {
    const rfq = await this.#lockRfq(record.rfqId, session);
    this.#requireSent(rfq);
    await this.#requireInvited(rfq, record.supplierId);
    this.#requireValidUntil(day(record.validUntil));
    const supplier = await this.#suppliers.findById(record.supplierId).session(session).lean();
    const after = await this.#save(record, values, session, {
      submittedAt: this.#now(),
      ratingCount: supplier.ratingCount ?? 0,
      ratingHundredths: supplier.ratingHundredths,
    });
    await this.#rfqs.updateOne(
      { _id: rfq._id, weightsLockedAt: null },
      { $set: { weightsLockedAt: this.#now() } },
      { session },
    );
    return after;
  }

  async #withdrawOffer(record, values, actor, reason, session) {
    await this.#lockRfq(record.rfqId, session);
    return this.#save(record, values, session, {
      withdrawal: { by: actor.id, at: this.#now(), reason: reason.trim() },
    });
  }

  // Selecting is new work (D61, D62), and happens once for a requisition line (D138).
  // Everything is checked and the ranking calculated again inside this transaction.
  async #selectOffer(record, values, actor, reason, requestId, session) {
    const requisition = await this.#requisitions
      .findOneAndUpdate({ _id: record.requisitionId }, { $inc: { rfqLock: 1 } }, { returnDocument: 'after', session })
      .lean();
    const rfq = await this.#lockRfq(record.rfqId, session);
    if (!['SENT', 'CLOSED'].includes(rfq.status)) {
      throw new ConflictError('WRONG_STATUS', 'This request for quotation is cancelled.');
    }
    if (!BUYABLE_REQUISITION_STATUSES.includes(requisition.status)) {
      throw new ConflictError('WRONG_STATUS', 'The requisition is not approved.');
    }
    if (requisition.lines.some((line) => line.allocationEnded)) {
      throw new ConflictError('WRONG_STATUS', 'The site request is closed.');
    }
    if (releasedAny(requisition, record)) {
      throw new ConflictError('WRONG_STATUS', `A line was released from ${requisition.number}.`);
    }
    if (requisition.sourceType === 'SITE_REQUEST') {
      const line = await this.#requests.getLine(requisition.lines[0].siteRequestLineId, session);
      await this.#projects.lockActiveSite(line.siteId, session);
    }
    await this.#stock.lockWarehouse(requisition.warehouseId, session);
    for (const line of record.lines) await this.#materials.requireActive(line.materialId);
    await this.#supplierRecords.requireActive(record.supplierId);
    if (this.#expired(record)) throw new ConflictError('WRONG_STATUS', 'This quotation has expired.');

    const lineIds = record.lines.map((line) => line.requisitionLineId);
    const open = await this.#rfqs
      .findOne({ _id: { $ne: rfq._id }, status: { $in: OPEN_RFQ_STATUSES }, 'lines.requisitionLineId': { $in: lineIds } })
      .session(session)
      .lean();
    if (open) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `A line is also in ${open.number}. Close or cancel that first.`);
    }
    const chosen = await this.#quotations
      .findOne({ status: 'SELECTED', 'lines.requisitionLineId': { $in: lineIds } })
      .session(session)
      .lean();
    if (chosen) {
      throw new ConflictError('HAS_DEPENDENT_RECORDS', `A line already has a selected quotation, ${chosen.number}.`);
    }

    const offers = await this.#quotations.find({ rfqId: rfq._id, status: 'RECORDED' }).session(session).lean();
    const ranking = this.#rank(rfq, offers);
    const entry = ranking.find((found) => found.id === String(record._id));
    const why = reason?.trim();
    if (entry.rank > 1 && !why) throw reasonNeeded();

    const after = await this.#save(record, values, session, {
      selection: {
        score: entry.score,
        priceScore: entry.parts.price,
        deliveryScore: entry.parts.delivery,
        qualityScore: entry.parts.quality,
        rank: entry.rank,
        compared: ranking.length,
        by: actor.id,
        at: this.#now(),
        reason: why,
      },
    });
    for (const other of offers.filter((offer) => String(offer._id) !== String(record._id))) {
      await this.#save(other, { status: 'NOT_SELECTED', version: other.version + 1, updatedBy: actor.id }, session);
      const changes = { before: { status: 'RECORDED' }, after: { status: 'NOT_SELECTED' } };
      await this.#write(actor, 'notSelected', other, changes, requestId, session);
    }
    // The last step: the request is closed with the selection, or neither happens.
    if (rfq.status === 'SENT') {
      const result = await this.#rfqs.updateOne(
        { _id: rfq._id, status: 'SENT' },
        { $set: { status: 'CLOSED', updatedBy: actor.id }, $inc: { version: 1 } },
        { session },
      );
      if (result.matchedCount !== 1) throw stale();
      await this.#audit.write(
        {
          userId: actor.id,
          action: 'rfq.close',
          recordType: 'rfq',
          recordId: rfq._id,
          reason: `Quotation ${record.number} was selected.`,
          requestId,
          changes: { before: { status: 'SENT' }, after: { status: 'CLOSED' } },
        },
        session,
      );
    }
    return after;
  }

  // record, withdraw, select. No repeat key: a second time finds the status changed.
  async changeStatus(actor, id, action, { version, reason }, requestId) {
    const entry = { userId: actor.id, action: `quotation.${action}`, recordType: 'quotation', recordId: id, requestId };
    return logged(this.#audit, entry, () =>
      this.#transactions.run(async (session) => {
        const record = await readRecord(this.#quotations, id, session);
        // Every step needs the version the person saw (D112); "submits" asks for it too.
        let after;
        await this.#status.apply({
          action,
          actor,
          record,
          version,
          reason,
          requestId,
          session,
          content: shown(record),
          save: async (values) => {
            if (action === 'record') after = await this.#recordOffer(record, values, session);
            else if (action === 'withdraw') after = await this.#withdrawOffer(record, values, actor, reason, session);
            else after = await this.#selectOffer(record, values, actor, reason, requestId, session);
          },
        });
        return this.#view(after, session);
      }),
    );
  }
}
