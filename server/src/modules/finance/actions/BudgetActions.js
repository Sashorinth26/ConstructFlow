// Project budgets (M4.1). Owner: M4.
// The finance officer prepares; a finance manager who never worked on it approves (D108).
// The server calculates the total. An approved budget also shows what is committed, used
// and left (D118), only when a role that gives finance.cost.read covers the project (D121):
// the figures are made of prices (D103).
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { Money } from '@constructflow/shared/src/money.js';

import { statusChange } from '../../../common/auth/statusChange.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../common/errors/errors.js';
import { budgetModel } from '../models/budget.model.js';

const stale = () => new ConflictError('OLD_VERSION', 'Somebody else changed this budget. Load it again.');
const exists = () =>
  new ConflictError('DUPLICATE_NUMBER', 'This project already has a budget. Cancel its draft to start again.');

// The lines in the order of the category list, and their total.
function amounts(categories) {
  const given = new Map(
    categories.map((line, index) => [
      line.category,
      Money.parse(line.amount, { field: `categories.${index}.amount`, allowZero: true }),
    ]),
  );
  let total = Money.zero();
  const lines = [];
  for (const category of Object.keys(MATERIAL_CATEGORIES)) {
    const amount = given.get(category);
    if (!amount) continue;
    total = total.add(amount);
    lines.push({ category, amountCents: amount.cents });
  }
  return { categories: lines, totalCents: total.cents };
}

// What is saved in the audit log and compared in the history: amounts as text.
const shown = (record) => ({
  categories: record.categories.map((line) => ({
    category: line.category,
    amount: Money.fromCents(line.amountCents).toText(),
  })),
  total: Money.fromCents(record.totalCents).toText(),
});

export class BudgetActions {
  #budgets;
  #transactions;
  #audit;
  #history;
  #projects;
  #records;
  #scope;
  #status;

  constructor({ connection, transactions, audit, history, scope, projectRecords, budgetRecords }) {
    this.#budgets = budgetModel(connection);
    this.#transactions = transactions;
    this.#audit = audit;
    this.#history = history;
    this.#projects = projectRecords;
    this.#records = budgetRecords;
    this.#scope = scope;

    const prepare = 'finance.budget.prepare';
    const decide = 'finance.budget.approve';
    this.#status = statusChange(
      { audit, scope },
      {
        recordType: 'budget',
        scope: { places: ['project'], of: (budget) => ({ project: budget.projectId }) },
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
    await this.#budgets.init();
  }

  async #position(record, actor, session) {
    if (record.status !== 'APPROVED') return null;
    const place = { project: record.projectId };
    if (!(await this.#scope.allows(actor, 'finance.cost.read', place))) return null;
    const { committedCents, usedCents, availableCents } = await this.#records.getPosition(
      String(record.projectId),
      session,
    );
    const money = (cents) => (cents < 0 ? '-' : '') + Money.fromCents(Math.abs(cents)).toText();
    return { committed: money(committedCents), used: money(usedCents), available: money(availableCents) };
  }

  async #view(record, actor, session) {
    const project = await this.#projects.get(record.projectId);
    return {
      position: await this.#position(record, actor, session),
      id: String(record._id),
      projectId: project.projectId,
      project,
      status: record.status,
      version: record.version,
      ...shown(record),
      submissionCount: record.submissionCount,
      // Shown while the draft waits to be corrected.
      returned:
        record.status === 'DRAFT' && record.lastRejection
          ? { reason: record.lastRejection.reason, time: record.lastRejection.time }
          : null,
    };
  }

  async #read(id, session) {
    const record = await this.#budgets.findById(id).session(session ?? null).lean();
    if (!record) throw new NotFoundError();
    return record;
  }

  async list(actor, { page = 1, pageSize = 25, status, projectId }, places = {}) {
    const wanted = [places];
    if (status) wanted.push({ status });
    if (projectId) wanted.push({ projectId });
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#budgets.find(filter).sort({ _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#budgets.countDocuments(filter),
    ]);
    const items = await Promise.all(records.map((record) => this.#view(record, actor)));
    return { items, total, page, pageSize };
  }

  async get(actor, id) {
    const record = await this.#read(id);
    const worked = [record.createdBy, record.submittedBy, ...record.editedBy].map(String);
    return {
      ...(await this.#view(record, actor)),
      // Only to explain a missing button; the server checks again at approval.
      youWorkedOnIt: worked.includes(String(actor.id)),
      history: await this.#history.of('budget', record._id),
    };
  }

  async create(actor, { projectId, categories }, requestId) {
    const values = amounts(categories);
    try {
      return await this.#transactions.run(async (session) => {
        await this.#projects.lockOpenProject(projectId, session);
        const [made] = await this.#budgets.create([{ projectId, ...values, createdBy: actor.id }], { session });
        await this.#audit.write(
          {
            userId: actor.id,
            action: 'budget.create',
            recordType: 'budget',
            projectId,
            recordId: made._id,
            requestId,
            changes: { after: shown(made) },
          },
          session,
        );
        return this.#view(made.toObject(), actor);
      });
    } catch (error) {
      if (error.code === 11000) throw exists();
      throw error;
    }
  }

  // Only a draft. A field that was not sent stays as it is.
  async update(actor, id, { version, categories }, requestId) {
    const values = categories && amounts(categories);
    return this.#transactions.run(async (session) => {
      const before = await this.#read(id, session);
      if (before.status !== 'DRAFT') throw new ConflictError('WRONG_STATUS', 'Only a draft can be edited.');
      if (before.version !== version) throw stale();
      if (!values) return this.#view(before, actor);
      const after = await this.#budgets
        .findOneAndUpdate(
          { _id: id, version, status: 'DRAFT' },
          { $set: { ...values, updatedBy: actor.id }, $inc: { version: 1 }, $addToSet: { editedBy: actor.id } },
          { returnDocument: 'after', session },
        )
        .lean();
      if (!after) throw stale();
      await this.#audit.write(
        {
          userId: actor.id,
          action: 'budget.update',
          recordType: 'budget',
          projectId: after.projectId,
          recordId: after._id,
          requestId,
          changes: { before: shown(before), after: shown(after) },
        },
        session,
      );
      return this.#view(after, actor);
    });
  }

  // A record that was ever submitted is never deleted (D55 S1).
  async remove(actor, id, { version }, requestId) {
    await this.#transactions.run(async (session) => {
      const record = await this.#read(id, session);
      if (record.status !== 'DRAFT' || record.submissionCount > 0) {
        throw new ConflictError('WRONG_STATUS', 'A budget that was submitted is never deleted. Cancel its draft.');
      }
      if (record.version !== version) throw stale();
      const result = await this.#budgets.deleteOne({ _id: id, version }, { session });
      if (result.deletedCount !== 1) throw stale();
      await this.#audit.write(
        {
          userId: actor.id,
          action: 'budget.delete',
          recordType: 'budget',
          projectId: record.projectId,
          recordId: record._id,
          requestId,
          changes: { before: shown(record) },
        },
        session,
      );
    });
  }

  // submit, approve, reject, cancel. No repeat key (D55 S8): a second approval finds the
  // status changed and gets WRONG_STATUS; two at the same moment conflict and one retries.
  async changeStatus(actor, id, action, { version, reason }, requestId) {
    return this.#transactions.run(async (session) => {
      const record = await this.#read(id, session);
      const changes = await this.#status.apply({
        action,
        actor,
        record,
        version,
        reason,
        requestId,
        session,
        content: { projectId: record.projectId, ...shown(record) },
        save: async (values) => {
          if (action === 'submit' && record.totalCents === 0) {
            const message = 'The total must be more than zero before it is submitted.';
            throw new ValidationError(message, [{ field: 'categories', message }]);
          }
          if (action === 'submit' || action === 'approve') {
            await this.#projects.lockOpenProject(record.projectId, session);
          }
          const result = await this.#budgets.updateOne(
            { _id: record._id, status: record.status, version: record.version },
            { ...values, ...(action === 'cancel' ? { open: false } : {}) },
            { session },
          );
          if (result.matchedCount !== 1) throw stale();
        },
      });
      return this.#view({ ...record, ...changes }, actor, session);
    });
  }
}
