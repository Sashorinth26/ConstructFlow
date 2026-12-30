// Missing deliveries (D11, design/02 and design/08, section 5). Owner: M2.
//
// The site receipt opens them. A warehouse manager may confirm the goods as found; the
// finance manager authorizes the loss, or returns found goods to stock, and may reverse a
// loss. Every step is one transaction over three modules: stock (M2), the request line (M3)
// and the value (M4).
//
// No answer, audit entry or error of this file holds a cost: it has none.
import mongoose from 'mongoose';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError } from '../../../common/errors/errors.js';
import { logged, readRecord, saved, stale, text } from '../../../common/records/documentParts.js';
import { materialIssueModel } from '../models/materialIssue.model.js';
import { transitDiscrepancyModel } from '../models/transitDiscrepancy.model.js';

const PLACES = ['project', 'site', 'warehouse'];
const placesOf = (record) => ({ project: record.projectId, site: record.siteId, warehouse: record.warehouseId });
const brief = (record) => ({ id: String(record._id), status: record.status, version: record.version });
// Each decision is its own source in finance: after a reversal it may be made again.
const sourceOf = (record, decisionId) => ({ sourceType: 'TD', sourceId: record._id, sourceLineId: decisionId });
const transitOf = (record) => ({ type: 'IN_TRANSIT', id: record.sourceLineId });

export class DiscrepancyActions {
  #discrepancies;
  #issues;
  #repeats;
  #audit;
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
    this.#discrepancies = transitDiscrepancyModel(connection);
    this.#issues = materialIssueModel(connection);
    this.#repeats = services.repeats;
    this.#audit = audit;
    this.#history = services.history;
    this.#scope = scope;
    this.#projects = services.projectRecords;
    this.#requests = services.requestRecords;
    this.#stock = services.stockRecords;
    this.#costing = services.costing;
    this.#now = now;

    const action = (permission, from, to, more) => ({
      permission: `inventory.discrepancy.${permission}`,
      from,
      to,
      versioned: true,
      reason: true,
      ...more,
    });
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'transitDiscrepancy',
        scope: { places: PLACES, of: placesOf },
        actions: {
          confirmFound: action('confirmFound', ['OPEN'], 'FOUND'),
          authorizeLoss: action('decide', ['OPEN', 'FOUND'], 'LOSS_AUTHORIZED', { otherPerson: true }),
          returnToStock: action('decide', ['FOUND'], 'RETURNED_TO_STOCK', { otherPerson: true }),
          // A reversed loss goes back to what it was before the decision (D167): found only
          // if a warehouse manager had confirmed it.
          reverseLoss: action('reverse', ['LOSS_AUTHORIZED'], 'FOUND', { otherPerson: true }),
          reverseLossToOpen: action('reverse', ['LOSS_AUTHORIZED'], 'OPEN', { otherPerson: true }),
        },
      },
    );
  }

  async prepare() {
    await this.#discrepancies.init();
  }

  #view(record) {
    const id = (value) => (value ? String(value) : null);
    return {
      id: String(record._id),
      number: record.number,
      materialIssueId: String(record.materialIssueId),
      issueNumber: record.issueNumber,
      siteReceiptId: id(record.siteReceiptId),
      siteRequestId: String(record.siteRequestId),
      requestLineId: String(record.requestLineId),
      siteId: String(record.siteId),
      projectId: String(record.projectId),
      warehouseId: String(record.warehouseId),
      material: saved(record.material),
      missing: text(record.missingQuantity, record.material),
      note: record.note,
      foundNote: record.foundNote ?? null,
      decision: record.decision ? { type: record.decision.type, note: record.decision.note } : null,
      cancelledReason: record.cancelledReason ?? null,
      status: record.status,
      version: record.version,
      reportedAt: record.createdAt,
      // Only while it waits for a decision.
      daysOpen: ['OPEN', 'FOUND'].includes(record.status)
        ? Math.max(0, Math.floor((this.#now() - record.createdAt) / 86_400_000))
        : null,
    };
  }

  // What names a record on the pages: the warehouse and the site.
  async #named(record) {
    const warehouse = await this.#stock.getWarehouse(String(record.warehouseId));
    const site = await this.#projects.getSite(String(record.siteId));
    return { ...this.#view(record), warehouseName: warehouse.name, site: { name: site.siteName, projectName: site.projectName } };
  }

  async list(actor, { page = 1, pageSize = 25, status }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#discrepancies.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#discrepancies.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#named(record)));
    return { items, total, page, pageSize };
  }

  // Also says whether a replacement counts, and whether this user may not decide.
  async get(actor, id) {
    const record = await readRecord(this.#discrepancies, id);
    await this.#scope.require(actor, placesOf(record));
    const replacement = await this.#issues.findOne({ replacesDiscrepancyId: record._id, active: true }).lean();
    const worked = [record.dispatchedBy, record.reportedBy, record.foundBy].map(String);
    return {
      ...(await this.#named(record)),
      replacement: replacement ? { id: String(replacement._id), number: replacement.number } : null,
      youWorkedOnIt: worked.includes(String(actor.id)),
      youDecided: String(record.decision?.by) === String(actor.id),
      history: await this.#history.of('transitDiscrepancy', record._id),
    };
  }

  // A request with an Idempotency-Key: a repeat gets the first answer, after checking
  // access again (D115). The status step comes first, then the work, all or nothing.
  // others(record): who may not take this step. step: the name of the action, or
  // step(record) when the record decides which status it goes to.
  async #step(actor, step, id, { version, note }, requestId, repeat, { others, work }) {
    const found = await readRecord(this.#discrepancies, id);
    const name = typeof step === 'function' ? step(found) : step;
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    const entry = {
      userId: actor.id,
      action: `transitDiscrepancy.${name}`,
      recordType: 'transitDiscrepancy',
      recordId: id,
      requestId,
    };
    return logged(this.#audit, entry, () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const record = await readRecord(this.#discrepancies, id, session);
        const changes = await this.#status.apply({
          action: typeof step === 'function' ? step(record) : step,
          actor,
          record: { ...record, editedBy: others(record).filter(Boolean) },
          version,
          reason: note,
          requestId,
          session,
          save: async (values) => {
            // Nothing is decided for a closed site; it conflicts with closing it (D58).
            await this.#projects.lockOpenSite(String(record.siteId), session);
            const more = await work(record, session);
            const result = await this.#discrepancies.updateOne(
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

  confirmFound(actor, id, input, requestId, repeat) {
    return this.#step(actor, 'confirmFound', id, input, requestId, repeat, {
      others: () => [],
      work: async () => ({ foundBy: actor.id, foundAt: this.#now(), foundNote: input.note.trim() }),
    });
  }

  decide(actor, id, { version, decision, note }, requestId, repeat) {
    const name = decision === 'LOSS_AUTHORIZED' ? 'authorizeLoss' : 'returnToStock';
    return this.#step(actor, name, id, { version, note }, requestId, repeat, {
      // Whoever dispatched, received or found them cannot decide.
      others: (record) => [record.dispatchedBy, record.reportedBy, record.foundBy],
      work: async (record, session) => {
        const decisionId = new mongoose.Types.ObjectId();
        if (name === 'authorizeLoss') await this.#lose(record, decisionId, session);
        else await this.#takeBack(actor, record, decisionId, session);
        return { decision: { id: decisionId, type: decision, by: actor.id, at: this.#now(), note: note.trim() } };
      },
    });
  }

  // A company loss, never a project cost. The request is short again, unless it is closed.
  async #lose(record, decisionId, session) {
    await this.#requests.addLost(String(record.requestLineId), record.missingQuantity, session);
    await this.#costing.record(
      {
        ...sourceOf(record, decisionId),
        type: 'TRANSIT_LOSS',
        materialId: record.materialId,
        quantity: record.missingQuantity,
        from: transitOf(record),
        to: { type: 'COMPANY_LOSS', id: record.warehouseId },
      },
      session,
    );
  }

  // Back in the warehouse at the value it left with. An open request gets it reserved
  // again (D165); of a closed one it is free stock.
  async #takeBack(actor, record, decisionId, session) {
    if (!record.foundBy) {
      throw new ConflictError('WRONG_STATUS', 'A warehouse manager must first confirm that the goods were found.');
    }
    const requestLineId = String(record.requestLineId);
    const quantity = record.missingQuantity;
    const { warehouseId, materialId } = record;
    // Existing work: also into an inactive warehouse (D61).
    await this.#stock.lockWarehouse(warehouseId, session, { activeOnly: false });
    await this.#requests.addBroughtBack(requestLineId, quantity, session);
    await this.#stock.receive(
      { ...sourceOf(record, decisionId), warehouseId, materialId, quantity, userId: actor.id },
      session,
    );
    const { requestStatus } = await this.#requests.getLine(requestLineId, session);
    if (requestStatus !== 'CLOSED') {
      const held = { siteRequestId: record.siteRequestId, siteRequestLineId: requestLineId, warehouseId, materialId };
      const { reservedQuantity } = await this.#stock.reserve(held, quantity, session);
      if (reservedQuantity !== quantity) {
        throw new ConflictError('TRY_AGAIN', 'The stock changed at the same time. Try again.');
      }
      await this.#requests.addReserved(requestLineId, quantity, session);
    }
    await this.#costing.record(
      {
        ...sourceOf(record, decisionId),
        type: 'TRANSIT_RETURN',
        materialId,
        quantity,
        from: transitOf(record),
        to: { type: 'WAREHOUSE', id: warehouseId },
      },
      session,
    );
  }

  // The loss was wrong: the goods are missing on the way again, as before the decision
  // (D167). Without a warehouse confirmation they are open, not found.
  reverse(actor, id, { version, reason }, requestId, repeat) {
    const step = (record) => (record.foundBy ? 'reverseLoss' : 'reverseLossToOpen');
    return this.#step(actor, step, id, { version, note: reason }, requestId, repeat, {
      others: (record) => [record.decision?.by],
      // Who found the goods stays as it was: reversing is not finding them.
      work: async (record, session) => {
        // Sent again already: reverse the replacement first (D10).
        const replacement = await this.#issues
          .findOne({ replacesDiscrepancyId: record._id, status: { $in: ['DISPATCHED', 'CONFIRMED'] } })
          .session(session)
          .lean();
        if (replacement) {
          throw new ConflictError('HAS_DEPENDENT_RECORDS', `${replacement.number} already replaces these goods.`);
        }
        await this.#requests.removeLost(String(record.requestLineId), record.missingQuantity, session);
        await this.#costing.reverse(sourceOf(record, record.decision.id), session);
        return { $unset: { decision: 1 } };
      },
    });
  }
}
