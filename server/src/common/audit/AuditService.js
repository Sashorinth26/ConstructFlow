// The audit log: who did what, when, with which result. Owner: M1.
// Entries are only ever added. This file is the only one that reaches the collection,
// and it offers no way to change or delete an entry.
import mongoose from 'mongoose';

const RESULTS = ['SUCCESS', 'REFUSED', 'FAILED'];

// Values under these names are never saved.
const SECRET_NAME = /token|cookie|secret|csrf|authorization|^(current|new|temporary)?password(hash)?$/i;

const schema = new mongoose.Schema(
  {
    time: { type: Date, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId },
    action: { type: String, required: true },
    recordType: String,
    recordId: { type: mongoose.Schema.Types.ObjectId },
    result: { type: String, enum: RESULTS, required: true },
    reason: String,
    requestId: String,
    // The project of the record, for entries whose amounts depend on it (D113).
    projectId: { type: mongoose.Schema.Types.ObjectId },
    changes: mongoose.Schema.Types.Mixed,
    submissionNumber: Number,
    submittedContent: mongoose.Schema.Types.Mixed,
  },
  { versionKey: false, strict: 'throw' },
);
schema.index({ time: -1 });
schema.index({ recordType: 1, recordId: 1, time: -1 });
schema.index({ userId: 1, time: -1 });

// Refuse every way Mongoose has to change or remove a saved entry.
function refuseChange() {
  throw new Error('Audit log entries cannot be changed or deleted.');
}
const CHANGING_QUERIES = [
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndUpdate',
  'findOneAndReplace',
  'findOneAndDelete',
];
schema.pre(CHANGING_QUERIES, { document: false, query: true }, refuseChange);
schema.pre(['updateOne', 'deleteOne'], { document: true, query: false }, refuseChange);
schema.pre('bulkWrite', refuseChange);
schema.pre('save', function onlyNew() {
  if (!this.isNew) refuseChange();
});

export const auditModel = (connection) =>
  connection.models.AuditLog ?? connection.model('AuditLog', schema, 'auditLogs');

// A copy without secrets. Dates, IDs and other objects are kept as they are.
export function withoutSecrets(value) {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  const isPlain = value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
  if (!isPlain) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => !SECRET_NAME.test(name))
      .map(([name, inner]) => [name, withoutSecrets(inner)]),
  );
}

export class AuditService {
  #model;

  constructor(connection) {
    this.#model = auditModel(connection);
  }

  #entry(entry, result) {
    return {
      ...entry,
      time: new Date(),
      result,
      changes: withoutSecrets(entry.changes),
      submittedContent: withoutSecrets(entry.submittedContent),
    };
  }

  // A success. It is part of the transaction: if the action is cancelled, so is this entry.
  // entry: { userId, action, recordType, recordId, projectId, reason, requestId, changes,
  //          submissionNumber, submittedContent }
  async write(entry, session) {
    if (!session?.inTransaction()) {
      throw new Error('AuditService.write needs the session of an open transaction.');
    }
    await this.#model.create([this.#entry(entry, 'SUCCESS')], { session });
  }

  // A refusal or failure. Saved on its own, so it stays when the transaction is cancelled.
  // Not for a repeated click (WRONG_STATUS, OLD_VERSION).
  async writeRefused(entry, result = 'REFUSED') {
    await this.#model.create(this.#entry(entry, result));
  }

  // Newest first. Only these filters exist.
  async list({ userId, recordType, recordId, action, result, page = 1, pageSize = 25 } = {}) {
    const filter = Object.fromEntries(
      Object.entries({ userId, recordType, recordId, action, result }).filter(([, v]) => v !== undefined),
    );
    const [items, total] = await Promise.all([
      this.#model
        .find(filter)
        .sort({ time: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.#model.countDocuments(filter),
    ]);
    return { items, total, page, pageSize };
  }

  // Creates the collection and indexes before the first transaction uses it.
  async prepare() {
    await this.#model.init();
  }
}
