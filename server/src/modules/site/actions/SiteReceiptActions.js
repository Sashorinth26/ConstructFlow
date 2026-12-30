// Confirming a delivery at a site (M3.4, D11). Owner: M3.
//
// The site engineer confirms a dispatch once, for all its lines: accepted plus missing is
// what was sent. It is posted at once; only the project manager can reverse it, with a
// reason. Each is one transaction over three modules: the issue and missing deliveries (M2),
// the request line and site stock (M3) and the value (M4).
//
// No answer, audit entry or error of this file holds a cost: it has none. M4 works the
// value out itself.
import { businessDay } from '@constructflow/shared/src/dates.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';
import mongoose from 'mongoose';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError } from '../../../common/errors/errors.js';
import { fieldError, logged, readRecord, saved, stale, text } from '../../../common/records/documentParts.js';
import { siteBalanceModel } from '../models/siteBalance.model.js';
import { siteReceiptModel } from '../models/siteReceipt.model.js';

const PLACES = ['project', 'site', 'warehouse'];
const placesOf = (record) => ({ project: record.projectId, site: record.siteId, warehouse: record.warehouseId });
const brief = (record) => ({ id: String(record._id), status: record.status, version: record.version });
const day = (date) => date.toISOString().slice(0, 10);
const sourceOf = (record, line) => ({ sourceType: 'SRC', sourceId: record._id, sourceLineId: line._id });
const shown = (record) => ({
  number: record.number,
  issueNumber: record.issueNumber,
  receivedDate: day(record.receivedDate),
  lines: record.lines.map((line) => ({
    material: line.material.code,
    accepted: text(line.acceptedQuantity, line.material),
    missing: text(line.missingQuantity, line.material),
    missingReason: line.missingReason,
  })),
});

export class SiteReceiptActions {
  #receipts;
  #balances;
  #repeats;
  #audit;
  #numbers;
  #history;
  #scope;
  #projects;
  #requests;
  #siteStock;
  #stock;
  #transit;
  #costing;
  #now;
  #status;

  constructor(services) {
    const { connection, audit, scope, now = () => new Date() } = services;
    this.#receipts = siteReceiptModel(connection);
    this.#balances = siteBalanceModel(connection);
    this.#repeats = services.repeats;
    this.#audit = audit;
    this.#numbers = services.numbers;
    this.#history = services.history;
    this.#scope = scope;
    this.#projects = services.projectRecords;
    this.#requests = services.requestRecords;
    this.#siteStock = services.siteStockRecords;
    this.#stock = services.stockRecords;
    this.#transit = services.transitRecords;
    this.#costing = services.costing;
    this.#now = now;

    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'siteReceipt',
        scope: { places: PLACES, of: placesOf },
        actions: {
          reverse: {
            permission: 'site.receipt.reverse',
            from: ['POSTED'],
            to: 'REVERSED',
            otherPerson: true,
            versioned: true,
            reason: true,
          },
        },
      },
    );
  }

  async prepare() {
    await this.#receipts.init();
  }

  // Today or earlier in Sri Lanka, and not before the day of the dispatch (D161).
  #requireDate(date, issue) {
    if (date > businessDay(this.#now())) {
      throw fieldError('receivedDate', 'The received date cannot be after today.');
    }
    if (date < businessDay(issue.dispatchedAt)) {
      throw fieldError('receivedDate', 'The received date cannot be before the goods were dispatched.');
    }
  }

  // Every line of the dispatch exactly once; accepted plus missing is what was sent.
  #lines(input, issue) {
    const found = issue.lines.map((sent) => {
      const index = input.findIndex((entry) => entry.issueLineId === sent.issueLineId);
      if (index < 0) throw fieldError('lines', `Say what arrived of every line: ${sent.material.name} is left out.`);
      const at = (name) => `lines.${index}.${name}`;
      const typed = input[index];
      const read = (name) =>
        Quantity.parse(typed[name], { ...sent.material, field: at(name), allowZero: true }).thousandths;
      const [accepted, missing] = ['accepted', 'missing'].map(read);
      if (accepted + missing !== sent.dispatchedQuantity) {
        const whole = text(sent.dispatchedQuantity, sent.material);
        throw fieldError(at('accepted'), `Accepted and missing must add up to ${whole}.`);
      }
      const reason = typed.reason?.trim();
      if (missing > 0 && !reason) throw fieldError(at('reason'), 'Say why it is missing.');
      return { ...sent, accepted, missing, reason: missing > 0 ? reason : undefined };
    });
    if (input.length !== found.length) throw fieldError('lines', 'Give each line of the dispatch once.');
    return found;
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `siteReceipt.${action}`, recordType: 'siteReceipt', recordId: record._id, requestId, changes },
      session,
    );
  }

  // Confirms and posts in one step, once: with an Idempotency-Key.
  async create(actor, { materialIssueId, receivedDate, lines }, requestId, repeat) {
    const found = await this.#transit.getIssue(materialIssueId);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    const number = await this.#numbers.next('siteReceipts');
    const receiptId = new mongoose.Types.ObjectId();
    const entry = {
      userId: actor.id,
      action: 'siteReceipt.confirm',
      recordType: 'materialIssue',
      recordId: found.issueId,
      requestId,
    };
    return logged(this.#audit, entry, () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const issue = await this.#transit.getIssue(materialIssueId, session);
        if (issue.status !== 'DISPATCHED') {
          throw new ConflictError('WRONG_STATUS', `${issue.number} is not on the way to the site.`);
        }
        this.#requireDate(receivedDate, issue);
        // Existing work: allowed on hold, and on a site open for correction (D59, D62).
        await this.#projects.lockOpenSite(issue.siteId, session);
        const checked = this.#lines(lines, issue);
        await this.#transit.confirmIssue(
          issue.issueId,
          checked.map((line) => ({
            issueLineId: line.issueLineId,
            acceptedQuantity: line.accepted,
            missingQuantity: line.missing,
            missingReason: line.reason,
          })),
          session,
          { userId: actor.id, siteReceiptId: receiptId },
        );
        const [made] = await this.#receipts.create(
          [
            {
              _id: receiptId,
              number,
              materialIssueId: issue.issueId,
              issueNumber: issue.number,
              siteRequestId: issue.siteRequestId,
              siteId: issue.siteId,
              projectId: issue.projectId,
              warehouseId: issue.warehouseId,
              receivedDate,
              lines: checked.map((line) => ({
                issueLineId: line.issueLineId,
                requestLineId: line.requestLineId,
                materialId: line.materialId,
                material: line.material,
                sentQuantity: line.dispatchedQuantity,
                acceptedQuantity: line.accepted,
                missingQuantity: line.missing,
                missingReason: line.reason,
              })),
              createdBy: actor.id,
              postedBy: actor.id,
              postedAt: this.#now(),
            },
          ],
          { session },
        );
        for (const line of made.toObject().lines) await this.#arrive(made, line, session);
        await this.#write(actor, 'confirm', made, { after: shown(made.toObject()) }, requestId, session);
        return brief(made);
      }),
    );
  }

  // What was accepted: the request counts it, the site holds it, and its value becomes
  // project cost, once. Nothing accepted changes nothing: it is all still in transit.
  async #arrive(record, line, session) {
    const quantity = line.acceptedQuantity;
    if (quantity === 0) return;
    const source = sourceOf(record, line);
    const { siteId, projectId } = record;
    const { materialId, material } = line;
    await this.#requests.addReceived(String(line.requestLineId), quantity, session);
    await this.#siteStock.receive({ ...source, siteId, projectId, materialId, material, quantity }, session);
    await this.#costing.record(
      {
        ...source,
        type: 'SITE_RECEIPT',
        materialId,
        quantity: line.sentQuantity,
        accepted: quantity,
        missing: line.missingQuantity,
        from: { type: 'IN_TRANSIT', id: line.issueLineId },
        to: { type: 'SITE', id: siteId },
        projectId,
      },
      session,
    );
  }

  // A linked reversal (D10): the goods are on the way again. Refused when the site no longer
  // holds them, or the finance manager decided about the missing quantity (D162, D163).
  async reverse(actor, id, { version, reason }, requestId, repeat) {
    const found = await readRecord(this.#receipts, id);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    const entry = { userId: actor.id, action: 'siteReceipt.reverse', recordType: 'siteReceipt', recordId: id, requestId };
    return logged(this.#audit, entry, () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const record = await readRecord(this.#receipts, id, session);
        const changes = await this.#status.apply({
          action: 'reverse',
          actor,
          record,
          version,
          reason,
          requestId,
          session,
          save: async (values) => {
            // A closed site is first opened for correction (D58, D59).
            await this.#projects.lockOpenSite(String(record.siteId), session);
            await this.#transit.undoConfirm(String(record.materialIssueId), session, {
              userId: actor.id,
              reason: reason.trim(),
            });
            for (const line of record.lines) await this.#takeBack(record, line, session);
            const result = await this.#receipts.updateOne(
              { _id: record._id, version: record.version },
              { ...values, active: false, reversedBy: actor.id, reversedAt: this.#now(), reverseReason: reason.trim() },
              { session },
            );
            if (result.matchedCount !== 1) throw stale();
          },
        });
        return brief({ ...record, ...changes });
      }),
    );
  }

  async #takeBack(record, line, session) {
    const quantity = line.acceptedQuantity;
    if (quantity === 0) return;
    const { materialId } = line;
    await this.#siteStock.reverseReceipt({ siteId: record.siteId, materialId, quantity }, session);
    await this.#requests.removeReceived(String(line.requestLineId), quantity, session);
    await this.#costing.reverse(sourceOf(record, line), session);
  }

  async #view(record) {
    const site = await this.#projects.getSite(String(record.siteId));
    const warehouse = await this.#stock.getWarehouse(String(record.warehouseId));
    return {
      id: String(record._id),
      number: record.number,
      materialIssueId: String(record.materialIssueId),
      issueNumber: record.issueNumber,
      siteRequestId: String(record.siteRequestId),
      siteId: String(record.siteId),
      projectId: String(record.projectId),
      warehouseId: String(record.warehouseId),
      site: { name: site.siteName, projectName: site.projectName },
      warehouseName: warehouse.name,
      receivedDate: day(record.receivedDate),
      status: record.status,
      version: record.version,
      reverseReason: record.reverseReason ?? null,
      lines: record.lines.map((line) => ({
        id: String(line._id),
        issueLineId: String(line.issueLineId),
        material: saved(line.material),
        sent: text(line.sentQuantity, line.material),
        accepted: text(line.acceptedQuantity, line.material),
        missing: text(line.missingQuantity, line.material),
        missingReason: line.missingReason ?? null,
      })),
    };
  }

  async list(actor, { page = 1, pageSize = 25, status, materialIssueId }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    if (materialIssueId) wanted.push({ materialIssueId });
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
    return {
      ...(await this.#view(record)),
      youWorkedOnIt: String(record.postedBy) === String(actor.id),
      discrepancies: await this.#transit.getReported(record._id),
      history: await this.#history.of('siteReceipt', record._id),
    };
  }

  // What each site holds. Read only.
  async balances(actor, { page = 1, pageSize = 25 }, places = {}) {
    const [records, total] = await Promise.all([
      this.#balances.find(places).sort({ siteId: 1, _id: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#balances.countDocuments(places),
    ]);
    const items = await Promise.all(
      records.map(async (balance) => {
        const site = await this.#projects.getSite(String(balance.siteId));
        return {
          id: String(balance._id),
          siteId: String(balance.siteId),
          site: { name: site.siteName, projectName: site.projectName },
          materialId: String(balance.materialId),
          material: saved(balance.material),
          onSite: text(balance.onHandQuantity, balance.material),
        };
      }),
    );
    return { items, total, page, pageSize };
  }
}
