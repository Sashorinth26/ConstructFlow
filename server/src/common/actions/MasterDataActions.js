// List, add, edit, deactivate and activate a simple record with a unique name. Owner: M2.
// Materials, warehouses and suppliers work the same way; each says what differs.
import { AppError, ConflictError, NotFoundError, ValidationError } from '../errors/errors.js';
import { SAME_NAME } from '../database/uniqueName.js';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class MasterDataActions {
  #model;
  #transactions;
  #audit;
  #numbers;
  #history;
  #kind;
  #fields;

  // kind: 'material', 'warehouse' or 'supplier'. fields: the names a person may set.
  constructor({ model, kind, fields, transactions, audit, numbers, history }) {
    this.#model = model;
    this.#kind = kind;
    this.#fields = fields;
    this.#transactions = transactions;
    this.#audit = audit;
    this.#numbers = numbers;
    this.#history = history;
  }

  async prepare() {
    await this.#model.init();
  }

  // For the start: the names that more than one record has, compared like the index does.
  // Read only. Each entry reads: materials with the same name: "Cement" (MAT-0001, MAT-0002).
  async duplicateNames() {
    const groups = await this.#model
      .aggregate([
        { $sort: { code: 1 } },
        { $group: { _id: { $trim: { input: '$name' } }, name: { $first: '$name' }, codes: { $push: '$code' } } },
        { $match: { 'codes.1': { $exists: true } } },
        { $sort: { _id: 1 } },
      ])
      .collation(SAME_NAME);
    return groups.map(
      ({ name, codes }) => `${this.#kind}s with the same name: "${name.trim()}" (${codes.join(', ')})`,
    );
  }

  // What the database refused, in words. Only a refused NAME is reported at the name field.
  async #explain(error, name, action) {
    if (error.code !== 11000) return error;
    if (!error.keyPattern?.name) {
      return new ConflictError('DUPLICATE_NUMBER', `This ${this.#kind} code is already used. Try again.`);
    }
    const other = await this.#model.findOne({ name: name.trim() }).collation(SAME_NAME).lean();
    let message = `Another ${this.#kind} already has this name.`;
    if (other?.active) message = `Another ${this.#kind} already has this name (${other.code}).`;
    else if (other) {
      const instead = action.endsWith('create') ? 'creating a new one' : 'renaming this one';
      message = `The inactive ${this.#kind} ${other.code} has this name. Activate it instead of ${instead}.`;
    }
    return new ValidationError(message, [{ field: 'name', message }]);
  }

  // What may leave the server.
  view(record) {
    const own = Object.fromEntries(this.#fields.map((name) => [name, record[name]]));
    return { id: String(record._id), code: record.code, ...own, active: record.active, version: record.version };
  }

  // Rules on the whole record, after a change is applied. A subclass adds its own.
  check() {}

  // What must hold, inside the transaction, before a record is deactivated.
  async beforeDeactivate() {}

  // scope: the filter of ScopeService, or {}. filters: further exact matches.
  async list({ page = 1, pageSize = 25, search, sort = 'name', ...filters }, scope = {}) {
    const wanted = [scope];
    for (const [name, value] of Object.entries(filters)) wanted.push({ [name]: value });
    if (search) {
      // The text is searched as written, not as a pattern.
      const pattern = new RegExp(escape(search), 'i');
      wanted.push({ $or: [{ name: pattern }, { code: pattern }] });
    }
    const filter = { $and: wanted };
    const [records, total] = await Promise.all([
      this.#model.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#model.countDocuments(filter),
    ]);
    return { items: records.map((record) => this.view(record)), total, page, pageSize };
  }

  async #read(id, session) {
    const record = await this.#model.findById(id).session(session ?? null).lean();
    if (!record) throw new NotFoundError();
    return record;
  }

  // The record with its history.
  async get(id) {
    const record = await this.#read(id);
    return { ...this.view(record), history: await this.#history.of(this.#kind, record._id) };
  }

  // One transaction for the change and its audit entry. A refusal is logged, except a
  // repeated click (old version, wrong status).
  async #change(action, actor, recordId, requestId, work, name) {
    try {
      return await this.#transactions.run(work);
    } catch (caught) {
      const error = await this.#explain(caught, name, action);
      if (error instanceof AppError && !['WRONG_STATUS', 'OLD_VERSION'].includes(error.code)) {
        await this.#audit.writeRefused({
          userId: actor.id,
          action,
          recordType: this.#kind,
          recordId,
          reason: error.message,
          requestId,
        });
      }
      throw error;
    }
  }

  async #record(action, actor, before, after, requestId, session, reason) {
    await this.#audit.write(
      {
        userId: actor.id,
        action: `${this.#kind}.${action}`,
        recordType: this.#kind,
        recordId: after._id,
        reason,
        requestId,
        changes: { before: before && this.view(before), after: this.view(after) },
      },
      session,
    );
  }

  async create(actor, input, requestId) {
    // Taken before the transaction (design/04). A refused create leaves a gap.
    const code = await this.#numbers.nextCode(this.#kind);
    return this.#change(`${this.#kind}.create`, actor, undefined, requestId, async (session) => {
      this.check(input, null);
      const [created] = await this.#model.create([{ ...input, code, createdBy: actor.id }], { session });
      await this.#record('create', actor, null, created, requestId, session);
      return this.view(created);
    }, input.name);
  }

  // Saves only if the version is still the one that was read, so of two people editing at
  // the same time one is told (OLD_VERSION).
  async #save(before, changes, actor, session) {
    const after = await this.#model
      .findOneAndUpdate(
        { _id: before._id, version: before.version },
        { $set: { ...changes, updatedBy: actor.id }, $inc: { version: 1 } },
        { returnDocument: 'after', session },
      )
      .lean();
    if (!after) throw new ConflictError('OLD_VERSION', `Somebody else changed this ${this.#kind}. Load it again.`);
    return after;
  }

  // input: the changed fields and the version that was read.
  update(actor, id, { version, ...changes }, requestId) {
    return this.#change(`${this.#kind}.update`, actor, id, requestId, async (session) => {
      const before = await this.#read(id, session);
      if (before.version !== version) {
        throw new ConflictError('OLD_VERSION', `Somebody else changed this ${this.#kind}. Load it again.`);
      }
      this.check({ ...before, ...changes }, before);
      const after = await this.#save(before, changes, actor, session);
      await this.#record('update', actor, before, after, requestId, session);
      return this.view(after);
    }, changes.name);
  }

  #setActive(actor, id, active, requestId, reason) {
    const action = active ? 'activate' : 'deactivate';
    return this.#change(`${this.#kind}.${action}`, actor, id, requestId, async (session) => {
      const before = await this.#read(id, session);
      if (before.active === active) {
        throw new ConflictError('WRONG_STATUS', `This ${this.#kind} is already ${active ? 'active' : 'inactive'}.`);
      }
      if (!active) await this.beforeDeactivate(before, session);
      const after = await this.#save(before, { active }, actor, session);
      await this.#record(action, actor, before, after, requestId, session, reason);
      return this.view(after);
    });
  }

  deactivate(actor, id, reason, requestId) {
    return this.#setActive(actor, id, false, requestId, reason);
  }

  activate(actor, id, requestId) {
    return this.#setActive(actor, id, true, requestId);
  }
}
