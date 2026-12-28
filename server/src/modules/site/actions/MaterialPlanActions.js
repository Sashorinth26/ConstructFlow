// Material plans (M3.2). Owner: M3.
// A plan says how much material a site may ask for, by phase. The site engineer prepares;
// a project manager who never worked on it approves. Revisions are not built (IC6).
import { Quantity } from '@constructflow/shared/src/quantity.js';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError } from '../../../common/errors/errors.js';
import { materialPlanModel } from '../models/materialPlan.model.js';
import { fieldError, logged, readRecord, returned, saved, stale, text, workedOn } from '../../../common/records/documentParts.js';

const PERCENT = /^([0-9]{1,3})(?:\.([0-9]{1,2}))?$/;

// "7.5" -> 750 hundredths of a percent. 0 is allowed, more than 100 is not.
function wasteLimit(value, field) {
  const match = PERCENT.exec(value);
  const hundredths = match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : NaN;
  if (!(hundredths <= 10_000)) throw fieldError(field, 'Enter a percentage from 0 to 100, with at most 2 decimals.');
  return hundredths;
}
const percentText = (hundredths) => String(hundredths / 100);

// What is saved in the audit log and compared in the history.
const shown = (record) => ({
  lines: record.lines.map((line) => ({
    phaseId: String(line.phaseId),
    material: line.material.code,
    quantity: text(line.plannedQuantity, line.material),
    wasteLimit: percentText(line.wasteLimitPercent),
  })),
});

export class MaterialPlanActions {
  #plans;
  #transactions;
  #audit;
  #numbers;
  #history;
  #scope;
  #projects;
  #materials;
  #status;

  constructor({ connection, transactions, audit, numbers, history, scope, projectRecords, materialRecords }) {
    this.#plans = materialPlanModel(connection);
    this.#transactions = transactions;
    this.#audit = audit;
    this.#numbers = numbers;
    this.#history = history;
    this.#scope = scope;
    this.#projects = projectRecords;
    this.#materials = materialRecords;

    const prepare = 'site.plan.prepare';
    const decide = 'site.plan.approve';
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'materialPlan',
        scope: { places: ['project', 'site'], of: (plan) => ({ project: plan.projectId, site: plan.siteId }) },
        actions: {
          submit: { permission: prepare, from: ['DRAFT'], to: 'SUBMITTED', submits: true },
          approve: { permission: decide, from: ['SUBMITTED'], to: 'APPROVED', otherPerson: true, approves: true },
          reject: { permission: decide, from: ['SUBMITTED'], to: 'DRAFT', reason: true, rejects: true },
          cancel: { permission: prepare, from: ['DRAFT'], to: 'CANCELLED', reason: true },
        },
      },
    );
  }

  async prepare() {
    await this.#plans.init();
  }

  #require(actor, plan) {
    return this.#scope.require(actor, { project: plan.projectId, site: plan.siteId });
  }

  async #view(record, session) {
    const site = await this.#projects.getSite(record.siteId, session);
    const phases = new Map(site.phases.map((phase) => [phase.phaseId, phase.name]));
    return {
      id: String(record._id),
      number: record.number,
      projectId: site.projectId,
      siteId: site.siteId,
      site: { code: site.siteCode, name: site.siteName, projectName: site.projectName },
      status: record.status,
      version: record.version,
      lines: record.lines.map((line) => ({
        id: String(line._id),
        phaseId: String(line.phaseId),
        phaseName: phases.get(String(line.phaseId)) ?? '',
        materialId: String(line.materialId),
        material: saved(line.material),
        quantity: text(line.plannedQuantity, line.material),
        wasteLimit: percentText(line.wasteLimitPercent),
        requested: text(line.requestedQuantity, line.material),
        free: text(line.plannedQuantity - line.requestedQuantity, line.material),
      })),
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
      this.#plans.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#plans.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await readRecord(this.#plans, id);
    await this.#require(actor, record);
    return {
      ...(await this.#view(record)),
      youWorkedOnIt: workedOn(record, actor),
      history: await this.#history.of('materialPlan', record._id),
    };
  }

  // The lines as they are stored. A material appears once; its unit is locked from now on.
  async #lines(input, site, session) {
    const phases = site.phases.map((phase) => phase.phaseId);
    const seen = new Set();
    const lines = [];
    for (const [index, line] of input.entries()) {
      const at = (field) => `lines.${index}.${field}`;
      if (!phases.includes(line.phaseId)) throw fieldError(at('phaseId'), 'Choose a phase of this site.');
      if (seen.has(line.materialId)) throw fieldError(at('materialId'), 'A material appears once in a plan.');
      seen.add(line.materialId);
      const material = await this.#materials.markUsed(line.materialId, session);
      lines.push({
        phaseId: line.phaseId,
        materialId: line.materialId,
        material: saved(material),
        plannedQuantity: Quantity.parse(line.quantity, { ...material, field: at('quantity') }).thousandths,
        wasteLimitPercent: wasteLimit(line.wasteLimit, at('wasteLimit')),
      });
    }
    return lines;
  }

  #write(actor, action, record, changes, requestId, session) {
    return this.#audit.write(
      { userId: actor.id, action: `materialPlan.${action}`, recordType: 'materialPlan', recordId: record._id, requestId, changes },
      session,
    );
  }

  async create(actor, { siteId, lines }, requestId) {
    await this.#require(actor, await this.#projects.getSite(siteId));
    const number = await this.#numbers.next('materialPlans');
    return this.#transactions.run(async (session) => {
      const site = await this.#projects.lockActiveSite(siteId, session, { allowPlanned: true });
      const [made] = await this.#plans.create(
        [{ number, siteId, projectId: site.projectId, lines: await this.#lines(lines, site, session), createdBy: actor.id }],
        { session },
      );
      await this.#write(actor, 'create', made, { after: shown(made.toObject()) }, requestId, session);
      return this.#view(made.toObject(), session);
    });
  }

  // Only a draft. Lines that were not sent stay as they are.
  async update(actor, id, { version, lines }, requestId) {
    return this.#transactions.run(async (session) => {
      const before = await readRecord(this.#plans, id, session);
      await this.#require(actor, before);
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      if (!lines) return this.#view(before, session);
      const site = await this.#projects.lockActiveSite(before.siteId, session, { allowPlanned: true });
      const after = await this.#plans
        .findOneAndUpdate(
          { _id: id, version, status: 'DRAFT' },
          {
            $set: { lines: await this.#lines(lines, site, session), updatedBy: actor.id },
            $inc: { version: 1 },
            $addToSet: { editedBy: actor.id },
          },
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
      const record = await readRecord(this.#plans, id, session);
      await this.#require(actor, record);
      if (record.status !== 'DRAFT' || record.submissionCount > 0) {
        throw new ConflictError('WRONG_STATUS', 'A plan that was submitted is never deleted. Cancel its draft.');
      }
      if (record.version !== version) throw stale();
      const result = await this.#plans.deleteOne({ _id: id, version }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#write(actor, 'delete', record, { before: shown(record) }, requestId, session);
    });
  }

  // submit, approve, reject, cancel. No repeat key (D55 S8).
  async changeStatus(actor, id, action, { version, reason }, requestId) {
    const entry = { userId: actor.id, action: `materialPlan.${action}`, recordType: 'materialPlan', recordId: id, requestId };
    return logged(this.#audit, entry, () =>
      this.#transactions.run(async (session) => {
        const record = await readRecord(this.#plans, id, session);
        const changes = await this.#status.apply({
          action,
          actor,
          record,
          version,
          reason,
          requestId,
          session,
          content: { siteId: record.siteId, ...shown(record) },
          save: async (values) => {
            if (action === 'submit' || action === 'approve') {
              // New work: blocked on hold and for an inactive material (D61, D62).
              await this.#projects.lockActiveSite(record.siteId, session, { allowPlanned: true });
              for (const line of record.lines) await this.#materials.requireActive(line.materialId);
            }
            const result = await this.#plans.updateOne({ _id: record._id, version: record.version }, values, { session });
            if (result.matchedCount !== 1) throw stale();
          },
        });
        return this.#view({ ...record, ...changes }, session);
      }),
    );
  }
}
