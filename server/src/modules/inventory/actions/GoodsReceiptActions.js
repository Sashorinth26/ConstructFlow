// Goods receipts (M2.3). Owner: M2.
//
// The storekeeper prepares a draft, a warehouse manager posts it, another one reverses it
// (D32, D52). Posting and reversing are each one transaction over four modules: stock (M2),
// the accepted quantity of the order (M1), the site request (M3) and the value (M4).
//
// No answer, audit entry or error of this file holds a price: it has none. M4 reads the
// price from M1 itself.
//
// Receiving is existing work (D61, D62): allowed for a project on hold and for an inactive
// material or warehouse.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { OPEN_ORDER_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError } from '../../../common/errors/errors.js';
import { fieldError, logged, readRecord, saved, stale, text, workedOn } from '../../../common/records/documentParts.js';
import { noteKey, receiptLines } from '../domain/receiptLines.js';
import { goodsReceiptModel } from '../models/goodsReceipt.model.js';

const PLACES = ['warehouse'];
const placesOf = (record) => ({ warehouse: record.warehouseId });
const day = (date) => date.toISOString().slice(0, 10);
const brief = (record) => ({ id: String(record._id), status: record.status, version: record.version });
const sourceOf = (record, line) => ({ sourceType: 'GRN', sourceId: record._id, sourceLineId: line._id });

const shown = (record) => ({
  number: record.number,
  deliveryNoteNumber: record.deliveryNoteNumber,
  receivedDate: day(record.receivedDate),
  lines: record.lines.map((line) => ({
    material: line.material.code,
    delivered: text(line.deliveredQuantity, line.material),
    accepted: text(line.acceptedQuantity, line.material),
    rejected: text(line.rejectedQuantity, line.material),
    rejectReason: line.rejectReason,
  })),
});

export class GoodsReceiptActions {
  #receipts;
  #transactions;
  #repeats;
  #audit;
  #numbers;
  #history;
  #scope;
  #orders;
  #requests;
  #stock;
  #costing;
  #now;
  #status;

  constructor(services) {
    const { connection, audit, scope, now = () => new Date() } = services;
    this.#receipts = goodsReceiptModel(connection);
    this.#transactions = services.transactions;
    this.#repeats = services.repeats;
    this.#audit = audit;
    this.#numbers = services.numbers;
    this.#history = services.history;
    this.#scope = scope;
    this.#orders = services.orderRecords;
    this.#requests = services.requestRecords;
    this.#stock = services.stockRecords;
    this.#costing = services.costing;
    this.#now = now;

    const action = (name, from, to, more) => ({
      permission: `inventory.receipt.${name}`,
      from,
      to,
      otherPerson: true,
      versioned: true,
      ...more,
    });
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'goodsReceipt',
        scope: { places: PLACES, of: placesOf },
        actions: {
          post: action('post', ['DRAFT'], 'POSTED'),
          reverse: action('reverse', ['POSTED'], 'REVERSED', { reason: true }),
        },
      },
    );
  }

  async prepare() {
    await this.#receipts.init();
  }

  // Today or earlier in Sri Lanka, and not before the day the order was issued. Checked
  // when the receipt is created, changed and posted.
  #requireDate(date, order) {
    if (date > businessDay(this.#now())) {
      throw fieldError('receivedDate', 'The received date cannot be after today.');
    }
    if (order.issuedAt && date < businessDay(order.issuedAt)) {
      throw fieldError('receivedDate', 'The received date cannot be before the order was issued.');
    }
  }

  #requireOpen(order) {
    if (!OPEN_ORDER_STATUSES.includes(order.status)) {
      throw new ConflictError('WRONG_STATUS', `${order.number} is not open for receiving.`);
    }
  }

  // The database keeps one delivery note for each order.
  async #unique(work) {
    try {
      return await work();
    } catch (error) {
      if (error.code === 11000 && error.message.includes('oneDeliveryNoteForAnOrder')) {
        const message = 'This delivery note is already on a receipt of this order.';
        throw new ConflictError('DUPLICATE_NUMBER', message);
      }
      throw error;
    }
  }

  async #view(record, session) {
    const order = await this.#orders.getForReceipt(record.purchaseOrderId, session);
    const warehouse = await this.#stock.getWarehouse(record.warehouseId);
    return {
      id: String(record._id),
      number: record.number,
      purchaseOrderId: String(record.purchaseOrderId),
      orderNumber: order.number,
      orderStatus: order.status,
      supplier: { code: order.supplier.code, name: order.supplier.name },
      warehouseId: warehouse.warehouseId,
      warehouseName: warehouse.name,
      deliveryNoteNumber: record.deliveryNoteNumber,
      receivedDate: day(record.receivedDate),
      status: record.status,
      version: record.version,
      postedAt: record.postedAt ?? null,
      lines: record.lines.map((line) => {
        const show = (thousandths) => text(thousandths, line.material);
        const ordered = order.lines.find((entry) => entry.orderLineId === String(line.orderLineId));
        return {
          id: String(line._id),
          orderLineId: String(line.orderLineId),
          material: saved(line.material),
          delivered: show(line.deliveredQuantity),
          accepted: show(line.acceptedQuantity),
          rejected: show(line.rejectedQuantity),
          reason: line.rejectReason ?? null,
          forSiteRequest: Boolean(line.siteRequestLineId),
          // Known once posted: reserved for the request. The rest is free stock.
          reserved: record.status === 'DRAFT' || !line.siteRequestLineId ? null : show(line.releasedQuantity),
          outstanding: show(ordered.outstandingQuantity),
        };
      }),
    };
  }

  async list(actor, { page = 1, pageSize = 25, status, purchaseOrderId }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    if (purchaseOrderId) wanted.push({ purchaseOrderId });
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#receipts.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#receipts.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await readRecord(this.#receipts, id);
    await this.#scope.require(actor, placesOf(record));
    const view = await this.#view(record);
    view.youWorkedOnIt = workedOn(record, actor) || String(record.postedBy) === String(actor.id);
    view.history = await this.#history.of('goodsReceipt', record._id);
    return view;
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `goodsReceipt.${action}`, recordType: 'goodsReceipt', recordId: record._id, requestId, changes },
      session,
    );
  }

  async create(actor, input, requestId) {
    const number = await this.#numbers.next('goodsReceipts');
    return this.#unique(() =>
      this.#transactions.run(async (session) => {
        const order = await this.#orders.getForReceipt(input.purchaseOrderId, session);
        await this.#scope.require(actor, placesOf(order));
        this.#requireOpen(order);
        this.#requireDate(input.receivedDate, order);
        const [made] = await this.#receipts.create(
          [
            {
              number,
              purchaseOrderId: order.orderId,
              warehouseId: order.warehouseId,
              deliveryNoteNumber: input.deliveryNoteNumber,
              noteKey: noteKey(input.deliveryNoteNumber),
              receivedDate: input.receivedDate,
              lines: receiptLines(input.lines, order.lines),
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

  async update(actor, id, { version, deliveryNoteNumber, receivedDate, lines }, requestId) {
    return this.#unique(() =>
      this.#transactions.run(async (session) => {
        const before = await readRecord(this.#receipts, id, session);
        await this.#scope.require(actor, placesOf(before));
        if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
        if (before.version !== version) throw stale();
        const order = await this.#orders.getForReceipt(before.purchaseOrderId, session);
        this.#requireDate(receivedDate ?? day(before.receivedDate), order);
        const changes = { updatedBy: actor.id };
        if (deliveryNoteNumber !== undefined) {
          Object.assign(changes, { deliveryNoteNumber, noteKey: noteKey(deliveryNoteNumber) });
        }
        if (receivedDate !== undefined) changes.receivedDate = receivedDate;
        if (lines !== undefined) changes.lines = receiptLines(lines, order.lines);
        const after = await this.#receipts
          .findOneAndUpdate(
            { _id: id, version, status: 'DRAFT' },
            { $set: changes, $inc: { version: 1 }, $addToSet: { editedBy: actor.id } },
            { returnDocument: 'after', session },
          )
          .lean();
        if (!after) throw stale();
        await this.#write(actor, 'update', after, { before: shown(before), after: shown(after) }, requestId, session);
        return this.#view(after, session);
      }),
    );
  }

  async remove(actor, id, { version }, requestId) {
    await this.#transactions.run(async (session) => {
      const record = await readRecord(this.#receipts, id, session);
      await this.#scope.require(actor, placesOf(record));
      if (record.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'A posted receipt is never deleted.');
      if (record.version !== version) throw stale();
      const result = await this.#receipts.deleteOne({ _id: id, version, status: 'DRAFT' }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  // A request with an Idempotency-Key: a repeat gets the first answer, after checking
  // access again (D115). The status step comes first, then the work, all or nothing.
  async #decide(actor, action, id, { version, reason }, requestId, repeat, work) {
    const found = await readRecord(this.#receipts, id);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    const entry = { userId: actor.id, action: `goodsReceipt.${action}`, recordType: 'goodsReceipt', recordId: id, requestId };
    return logged(this.#audit, entry, () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const record = await readRecord(this.#receipts, id, session);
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
            const result = await this.#receipts.updateOne(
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

  post(actor, id, input, requestId, repeat) {
    return this.#decide(actor, 'post', id, input, requestId, repeat, async (record, session) => {
      const order = await this.#orders.lockForReceipt(record.purchaseOrderId, session);
      this.#requireDate(day(record.receivedDate), order);
      // Existing work: also into an inactive warehouse (D61).
      await this.#stock.lockWarehouse(record.warehouseId, session, { activeOnly: false });
      for (const line of record.lines) await this.#receive(actor, record, order, line, session);
      return { lines: record.lines, postedBy: actor.id, postedAt: this.#now() };
    });
  }

  // One line of a posting. A line where everything was rejected changes nothing.
  async #receive(actor, record, order, line, session) {
    const quantity = line.acceptedQuantity;
    if (quantity === 0) return;
    const orderLineId = String(line.orderLineId);
    const { released } = await this.#orders.addAccepted(orderLineId, quantity, session);
    const source = sourceOf(record, line);
    const { warehouseId } = record;
    const { materialId } = line;
    await this.#stock.receive({ ...source, warehouseId, materialId, quantity, userId: actor.id }, session);
    await this.#costing.record(
      {
        ...source,
        type: 'GOODS_RECEIPT',
        materialId,
        quantity,
        from: { type: 'SUPPLIER', id: order.supplier.id },
        to: { type: 'WAREHOUSE', id: warehouseId },
        orderLineId,
      },
      session,
    );
    line.releasedQuantity = released;
    if (released === 0) return;
    // Bought for a site request: these goods are now held for it (design/09, section 4).
    const siteRequestLineId = String(line.siteRequestLineId);
    const { siteRequestId } = await this.#requests.getLine(siteRequestLineId, session);
    await this.#requests.removeRequisitioned(siteRequestLineId, released, session);
    const held = { siteRequestId, siteRequestLineId, warehouseId, materialId };
    const { reservedQuantity } = await this.#stock.reserve(held, released, session);
    if (reservedQuantity !== released) {
      throw new ConflictError('TRY_AGAIN', 'The stock changed at the same time. Try again.');
    }
    await this.#requests.addReserved(siteRequestLineId, released, session);
  }

  // A linked reversal: it gives back exactly what this receipt posted, once (D10).
  reverse(actor, id, input, requestId, repeat) {
    return this.#decide(actor, 'reverse', id, input, requestId, repeat, async (record, session) => {
      await this.#stock.lockWarehouse(record.warehouseId, session, { activeOnly: false });
      for (const line of record.lines) await this.#giveBack(actor, record, line, session);
      return { noteActive: false, reversedBy: actor.id, reversedAt: this.#now() };
    });
  }

  async #giveBack(actor, record, line, session) {
    const quantity = line.acceptedQuantity;
    if (quantity === 0) return;
    const orderLineId = String(line.orderLineId);
    const released = line.releasedQuantity;
    const source = sourceOf(record, line);
    // Of what this receipt reserved, what is still held for the request. The rest was sent:
    // it stays counted as sent, so it is not bought again, and free stock stands in (D158).
    const taken = released > 0 ? await this.#unreserve(record, line, released, session) : 0;
    // Refused when what is not reserved is less than what came in.
    await this.#stock.reverseReceipt({ ...source, userId: actor.id }, session);
    // Refused when the goods are billed.
    const { restored } = await this.#orders.removeAccepted(orderLineId, quantity, taken, session);
    if (restored > 0) await this.#requests.addRequisitioned(String(line.siteRequestLineId), restored, session);
    await this.#costing.reverse(source, session);
  }

  // The reservation this receipt made, as far as it is still held. A closed request holds
  // nothing any more (D58). Gives back how much of the receipt no longer counts for it.
  async #unreserve(record, line, released, session) {
    const siteRequestLineId = String(line.siteRequestLineId);
    const { siteRequestId, requestStatus } = await this.#requests.getLine(siteRequestLineId, session);
    if (requestStatus === 'CLOSED') return released;
    const { warehouseId } = record;
    const held = { siteRequestId, siteRequestLineId, warehouseId, materialId: line.materialId };
    const { reservedQuantity } = await this.#stock.release(held, 0, session);
    const taken = Math.min(released, reservedQuantity);
    if (taken === 0) return 0;
    await this.#stock.release(held, taken, session);
    await this.#requests.removeReserved(siteRequestLineId, taken, session);
    return taken;
  }
}
