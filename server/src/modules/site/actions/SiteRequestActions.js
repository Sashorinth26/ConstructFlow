// Site requests (M3.3). Owner: M3.
// The site engineer asks for material from an approved plan; the project manager approves
// all of it or none (D65). Approval checks the budget, reserves the stock there is and
// leaves the rest as a shortage, in one transaction. Orders, issues and site receipts are
// not built, so nothing is dispatched yet.
//
// Prices: the expected price is set at approval. It is sent only when a role that gives
// finance.cost.read covers this request (D121), never in a saved answer (D115) and never
// to the audit log.
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError } from '../../../common/errors/errors.js';
import { materialPlanModel } from '../models/materialPlan.model.js';
import { siteRequestModel } from '../models/siteRequest.model.js';
import { shortageOf } from '../records/RequestRecords.js';
import { fieldError, logged, readRecord, returned, saved, stale, text, workedOn } from '../../../common/records/documentParts.js';

const PLACES = ['project', 'site', 'warehouse'];
const placesOf = (request) => ({ project: request.projectId, site: request.siteId, warehouse: request.warehouseId });
const day = (date) => date.toISOString().slice(0, 10);
// Any unit with three decimals: the value depends only on the thousandths.
const amount = (thousandths) => Quantity.fromThousandths(thousandths, { unit: 'KG' });
const DECIDED = ['APPROVED', 'PARTLY_DELIVERED', 'DELIVERED', 'CLOSED'];
// Only this goes into a saved answer.
const brief = (record) => ({ id: String(record._id), status: record.status, version: record.version });

// What is saved in the audit log and compared in the history. No prices.
const shown = (record) => ({
  warehouseId: String(record.warehouseId),
  priority: record.priority,
  requiredDate: day(record.requiredDate),
  lines: record.lines.map((line) => ({ material: line.material.code, quantity: text(line.requestedQuantity, line.material) })),
});

export class SiteRequestActions {
  #requests;
  #plans;
  #transactions;
  #repeats;
  #audit;
  #numbers;
  #history;
  #scope;
  #projects;
  #materials;
  #stock;
  #costing;
  #budgets;
  #requisitions;
  #status;

  constructor(services) {
    const { connection, audit, scope } = services;
    this.#requests = siteRequestModel(connection);
    this.#plans = materialPlanModel(connection);
    this.#transactions = services.transactions;
    this.#repeats = services.repeats;
    this.#audit = audit;
    this.#numbers = services.numbers;
    this.#history = services.history;
    this.#scope = scope;
    this.#projects = services.projectRecords;
    this.#materials = services.materialRecords;
    this.#stock = services.stockRecords;
    this.#costing = services.costing;
    this.#budgets = services.budgetRecords;
    this.#requisitions = services.requisitionRecords;

    const prepare = 'site.request.prepare';
    const decide = 'site.request.approve';
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'siteRequest',
        scope: { places: PLACES, of: placesOf },
        actions: {
          submit: { permission: prepare, from: ['DRAFT'], to: 'SUBMITTED', submits: true },
          approve: { permission: decide, from: ['SUBMITTED'], to: 'APPROVED', otherPerson: true, approves: true },
          reject: { permission: decide, from: ['SUBMITTED'], to: 'DRAFT', reason: true, rejects: true },
          cancel: { permission: prepare, from: ['DRAFT', 'SUBMITTED'], to: 'CANCELLED', reason: true },
          close: {
            permission: 'site.request.close',
            from: ['APPROVED', 'PARTLY_DELIVERED'],
            to: 'CLOSED',
            reason: true,
            versioned: true,
          },
        },
      },
    );
  }

  async prepare() {
    await this.#requests.init();
  }

  async #view(record, session) {
    const site = await this.#projects.getSite(record.siteId, session);
    const warehouse = await this.#stock.getWarehouse(record.warehouseId);
    const plan = await readRecord(this.#plans, record.materialPlanId, session);
    const free = new Map(plan.lines.map((line) => [String(line._id), line.plannedQuantity - line.requestedQuantity]));
    const decided = DECIDED.includes(record.status);
    return {
      id: String(record._id),
      number: record.number,
      projectId: site.projectId,
      siteId: site.siteId,
      site: { code: site.siteCode, name: site.siteName, projectName: site.projectName },
      materialPlanId: String(plan._id),
      planNumber: plan.number,
      warehouseId: warehouse.warehouseId,
      warehouseName: warehouse.name,
      priority: record.priority,
      requiredDate: day(record.requiredDate),
      status: record.status,
      version: record.version,
      lines: record.lines.map((line) => {
        const show = (thousandths) => text(thousandths, line.material);
        return {
          id: String(line._id),
          planLineId: String(line.planLineId),
          materialId: String(line.materialId),
          material: saved(line.material),
          quantity: show(line.requestedQuantity),
          planFree: show(free.get(String(line.planLineId)) ?? 0),
          // Before approval nothing is held or short.
          reserved: show(line.reservedQuantity),
          shortage: show(decided ? shortageOf(line) : 0),
          received: show(line.receivedQuantity),
          closed: show(line.closedQuantity),
        };
      }),
      submissionCount: record.submissionCount,
      returned: returned(record),
    };
  }

  async list(actor, { page = 1, pageSize = 25, status, siteId }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    if (siteId) wanted.push({ siteId });
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#requests.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#requests.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record)));
    return { items, total, page, pageSize };
  }

  // The prices: the saved one once approved, else the latest one. Only for get().
  async #prices(record, view) {
    let value = Money.zero();
    let complete = true;
    for (const [index, line] of record.lines.entries()) {
      const cents = DECIDED.includes(record.status)
        ? line.expectedUnitPriceCents
        : (await this.#costing.getExpectedPrice(line.materialId))?.unitPriceCents;
      view.lines[index].expectedPrice = cents === undefined ? null : Money.fromCents(cents).toText();
      if (cents === undefined) complete = false;
      else value = value.add(Money.fromCents(cents).times(amount(line.requestedQuantity)));
    }
    view.expectedValue = complete ? value.toText() : null;
  }

  // For the approver: is there an approved budget, and what is left of it?
  async #budgetOf(record) {
    try {
      const { availableCents } = await this.#budgets.getPosition(String(record.projectId));
      const sign = availableCents < 0 ? '-' : '';
      return { approved: true, available: sign + Money.fromCents(Math.abs(availableCents)).toText() };
    } catch (error) {
      if (error.code === 'WRONG_STATUS') return { approved: false, available: null };
      throw error;
    }
  }

  async get(actor, id) {
    const record = await readRecord(this.#requests, id);
    await this.#scope.require(actor, placesOf(record));
    const view = await this.#view(record);
    // Each permission on its own, with its own roles and their places (D121).
    const may = (permission) => this.#scope.allows(actor, permission, placesOf(record));
    if (await may('finance.cost.read')) {
      await this.#prices(record, view);
      if (record.status === 'SUBMITTED' && (await may('finance.budget.read'))) {
        view.budget = await this.#budgetOf(record);
      }
    }
    view.youWorkedOnIt = workedOn(record, actor);
    view.history = await this.#history.of('siteRequest', record._id);
    return view;
  }

  // The lines as they are stored, from the lines of the plan.
  #lines(input, plan) {
    const seen = new Set();
    return input.map((line, index) => {
      const at = (field) => `lines.${index}.${field}`;
      const planned = plan.lines.find((entry) => String(entry._id) === line.planLineId);
      if (!planned) throw fieldError(at('planLineId'), 'Choose a line of the plan.');
      if (seen.has(line.planLineId)) throw fieldError(at('planLineId'), 'A material appears once in a request.');
      seen.add(line.planLineId);
      const quantity = Quantity.parse(line.quantity, { ...saved(planned.material), field: at('quantity') });
      const free = planned.plannedQuantity - planned.requestedQuantity;
      if (quantity.thousandths > free) {
        throw fieldError(at('quantity'), `The plan has only ${text(free, planned.material)} left.`);
      }
      return {
        planLineId: planned._id,
        materialId: planned.materialId,
        material: saved(planned.material),
        requestedQuantity: quantity.thousandths,
      };
    });
  }

  async #approvedPlan(planId, session) {
    const plan = await readRecord(this.#plans, planId, session);
    if (plan.status !== 'APPROVED') throw new ConflictError('WRONG_STATUS', 'The plan is not approved.');
    return plan;
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `siteRequest.${action}`, recordType: 'siteRequest', recordId: record._id, requestId, changes },
      session,
    );
  }

  async create(actor, { materialPlanId, warehouseId, lines, ...facts }, requestId) {
    const plan = await readRecord(this.#plans, materialPlanId);
    await this.#scope.require(actor, { project: plan.projectId, site: plan.siteId, warehouse: warehouseId });
    const number = await this.#numbers.next('siteRequests');
    return this.#transactions.run(async (session) => {
      await this.#projects.lockActiveSite(plan.siteId, session);
      await this.#stock.requireActiveWarehouse(warehouseId);
      const approved = await this.#approvedPlan(materialPlanId, session);
      const [made] = await this.#requests.create(
        [
          {
            ...facts,
            number,
            materialPlanId,
            siteId: approved.siteId,
            projectId: approved.projectId,
            warehouseId,
            lines: this.#lines(lines, approved),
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
  async update(actor, id, { version, lines, ...facts }, requestId) {
    return this.#transactions.run(async (session) => {
      const before = await readRecord(this.#requests, id, session);
      await this.#scope.require(actor, placesOf(before));
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      await this.#projects.lockActiveSite(before.siteId, session);
      if (facts.warehouseId) await this.#stock.requireActiveWarehouse(facts.warehouseId);
      const set = { ...facts, updatedBy: actor.id };
      if (lines) set.lines = this.#lines(lines, await this.#approvedPlan(before.materialPlanId, session));
      const after = await this.#requests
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
      const record = await readRecord(this.#requests, id, session);
      await this.#scope.require(actor, placesOf(record));
      if (record.status !== 'DRAFT' || record.submissionCount > 0) {
        throw new ConflictError('WRONG_STATUS', 'A request that was submitted is never deleted. Cancel it.');
      }
      if (record.version !== version) throw stale();
      const result = await this.#requests.deleteOne({ _id: id, version }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  async #savePlan(plan, session) {
    const result = await this.#plans.updateOne(
      { _id: plan._id, version: plan.version },
      // The version of a plan is for its own edits; holding quantity does not raise it.
      { $set: { lines: plan.lines } },
      { session },
    );
    if (result.matchedCount !== 1) throw stale();
  }

  // Takes each line's quantity from the plan (D117). Two submits of one plan conflict in
  // the database, and the repeated one sees what the other took.
  async #holdPlan(record, session) {
    const plan = await this.#approvedPlan(record.materialPlanId, session);
    for (const line of record.lines) {
      const planned = plan.lines.find((entry) => String(entry._id) === String(line.planLineId));
      const free = planned.plannedQuantity - planned.requestedQuantity;
      if (line.requestedQuantity > free) {
        throw new ConflictError(
          'EXCEEDS_REQUEST',
          `${line.material.name}: the plan has only ${text(free, line.material)} left.`,
        );
      }
      planned.requestedQuantity += line.requestedQuantity;
      line.planHeldQuantity = line.requestedQuantity;
    }
    await this.#savePlan(plan, session);
  }

  // Gives back to the plan what each line still holds, at most "of(line)" (D57).
  async #releasePlan(record, session, of = (line) => line.planHeldQuantity) {
    const plan = await readRecord(this.#plans, record.materialPlanId, session);
    for (const line of record.lines) {
      const back = Math.min(line.planHeldQuantity, of(line));
      if (back === 0) continue;
      plan.lines.find((entry) => String(entry._id) === String(line.planLineId)).requestedQuantity -= back;
      line.planHeldQuantity -= back;
    }
    await this.#savePlan(plan, session);
  }

  // One status step: statusChange, then what belongs to it, saved in one write.
  async #step(action, actor, record, { version, reason }, requestId, session, work = async () => {}) {
    const changes = await this.#status.apply({
      action,
      actor,
      record,
      version,
      reason,
      requestId,
      session,
      content: { number: record.number, siteId: record.siteId, ...shown(record) },
      save: async (values) => {
        await work();
        const result = await this.#requests.updateOne(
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
    return { userId: actor.id, action: `siteRequest.${action}`, recordType: 'siteRequest', recordId: id, requestId };
  }

  // submit, reject, cancel. No repeat key: the status check protects them.
  async changeStatus(actor, id, action, input, requestId) {
    return logged(this.#audit, this.#entry(actor, action, id, requestId), () =>
      this.#transactions.run(async (session) => {
        const record = await readRecord(this.#requests, id, session);
        const after = await this.#step(action, actor, record, input, requestId, session, async () => {
          if (action !== 'submit') return this.#releasePlan(record, session);
          await this.#newWork(record, session);
          return this.#holdPlan(record, session);
        });
        return this.#view(after, session);
      }),
    );
  }

  // Blocked on hold, on a site that is not active, and for inactive records (D61, D62).
  async #newWork(record, session) {
    await this.#projects.lockActiveSite(record.siteId, session);
    await this.#stock.lockWarehouse(record.warehouseId, session);
    for (const line of record.lines) await this.#materials.requireActive(line.materialId);
  }

  // Sets the expected price of each line and gives the value of the whole request.
  async #priceLines(record, estimates, session) {
    const given = new Map(estimates.map((entry) => [entry.lineId, entry.price]));
    if (given.size !== estimates.length || estimates.some((e) => !record.lines.some((l) => String(l._id) === e.lineId))) {
      throw fieldError('estimates', 'Give one estimate for a line of this request.');
    }
    let value = Money.zero();
    for (const [index, line] of record.lines.entries()) {
      const known = await this.#costing.getExpectedPrice(line.materialId, session);
      const estimate = given.get(String(line._id));
      const field = `lines.${index}.estimate`;
      // D54: an estimate only for a material that has no price.
      if (known && estimate !== undefined) throw fieldError(field, `${line.material.name} has a price already.`);
      if (!known && estimate === undefined) {
        throw fieldError(field, `${line.material.name} was never bought. Enter an estimated price.`);
      }
      line.expectedUnitPriceCents = known?.unitPriceCents ?? Money.parseUnitPrice(estimate, { field }).cents;
      value = value.add(Money.fromCents(line.expectedUnitPriceCents).times(amount(line.requestedQuantity)));
    }
    return value.cents;
  }

  // Budget, reservation, shortage and commitment together, or nothing (design/08, 09).
  // The Idempotency-Key gives a repeated request the first answer, after checking access.
  async approve(actor, id, { version, estimates = [] }, requestId, repeat) {
    const found = await readRecord(this.#requests, id);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    return logged(this.#audit, this.#entry(actor, 'approve', id, requestId), () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const record = await readRecord(this.#requests, id, session);
        const after = await this.#step('approve', actor, record, { version }, requestId, session, async () => {
          await this.#newWork(record, session);
          await this.#approvedPlan(record.materialPlanId, session);
          const projectId = String(record.projectId);
          await this.#budgets.requireApprovedBudget(projectId, session);
          const value = await this.#priceLines(record, estimates, session);
          // Before the status changes: this request is not yet one of the commitments.
          await this.#holdBudget(actor, record, value, session);
          for (const line of record.lines) {
            const held = await this.#stock.reserve(this.#stockLine(record, line), line.requestedQuantity, session);
            line.reservedQuantity = held.reservedQuantity;
          }
        });
        return brief(after);
      }),
    );
  }

  // The shortfall is told only to who may see costs of this project (D121, F080).
  async #holdBudget(actor, record, value, session) {
    const source = { sourceType: 'SITE_REQUEST', sourceId: String(record._id) };
    try {
      await this.#budgets.checkAndHold(String(record.projectId), value, source, session);
    } catch (error) {
      if (error.code !== 'BUDGET_EXCEEDED' || !(await this.#scope.allows(actor, 'finance.cost.read', placesOf(record)))) {
        throw error;
      }
      const short = Money.fromCents(error.shortfallCents).toText();
      throw new ConflictError('BUDGET_EXCEEDED', `${error.message} Short by LKR ${short}.`);
    }
  }

  #stockLine(record, line) {
    return {
      siteRequestId: record._id,
      siteRequestLineId: line._id,
      warehouseId: record.warehouseId,
      materialId: line.materialId,
    };
  }

  // Ends what is still open: releases what is held and ends the claims of requisitions,
  // once and in this transaction (D57, D58). Existing work, so it is allowed on hold.
  async close(actor, id, { version, reason }, requestId, repeat) {
    const found = await readRecord(this.#requests, id);
    const access = (who) => this.#scope.require(who, placesOf(found));
    await access(actor);
    return logged(this.#audit, this.#entry(actor, 'close', id, requestId), () =>
      this.#repeats.run(repeat, { access }, async (session) => {
        const record = await readRecord(this.#requests, id, session);
        const after = await this.#step('close', actor, record, { version, reason }, requestId, session, async () => {
          const ids = record.lines.map((line) => String(line._id));
          const { requestLines } = await this.#requisitions.endClaims(ids, session);
          const ended = new Map(requestLines.map((entry) => [entry.siteRequestLineId, entry.endedQuantity]));
          for (const line of record.lines) {
            await this.#stock.release(this.#stockLine(record, line), line.reservedQuantity, session);
            line.reservedQuantity = 0;
            // Exactly what M1 ended (design/09, section 4).
            line.requisitionedQuantity -= ended.get(String(line._id)) ?? 0;
            line.closedQuantity =
              line.requestedQuantity - (line.dispatchedQuantity - line.lostQuantity - line.broughtBackQuantity);
          }
          await this.#releasePlan(record, session, (line) => line.closedQuantity);
        });
        return brief(after);
      }),
    );
  }
}
