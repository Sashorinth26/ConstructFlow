// Document numbers such as PO-2026-0001 (design/04). Owner: M2.
// One counter per kind of record and year. A number is taken BEFORE the transaction, so
// that users do not wait for each other. A cancelled action leaves a gap; that is allowed.
import { CODE_PREFIXES, DOCUMENT_PREFIXES } from '@constructflow/shared/src/documentNumbers.js';
import mongoose from 'mongoose';

import { inTransaction } from '../transactions/TransactionRunner.js';

const schema = new mongoose.Schema(
  {
    // For example "PO-2026".
    name: { type: String, required: true, unique: true },
    // The number that is given next.
    next: { type: Number, required: true },
  },
  { versionKey: false, strict: 'throw' },
);

// The year in Sri Lanka, whatever the server's own time zone is (D37).
const yearFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Colombo', year: 'numeric' });

export class NumberService {
  #counters;
  #now;

  constructor(connection, { now = () => new Date() } = {}) {
    this.#counters = connection.models.Counter ?? connection.model('Counter', schema, 'counters');
    this.#now = now;
  }

  async prepare() {
    await this.#counters.init();
  }

  // type: a name in DOCUMENT_PREFIXES, such as 'purchaseOrders'.
  async next(type) {
    if (!Object.hasOwn(DOCUMENT_PREFIXES, type)) throw new Error(`No document number for "${type}".`);
    return this.#take(`${DOCUMENT_PREFIXES[type]}-${yearFormat.format(this.#now())}`);
  }

  // The code of a new material or warehouse (D86). kind: a name in CODE_PREFIXES.
  async nextCode(kind) {
    if (!Object.hasOwn(CODE_PREFIXES, kind)) throw new Error(`No code for "${kind}".`);
    return this.#take(CODE_PREFIXES[kind]);
  }

  // An ordering number for a ledger, taken on its own, also while a transaction is open:
  // a repeated transaction takes a new one, and a gap is allowed. Taking it inside would
  // make every posting wait for one counter. No session is given on purpose.
  async nextEntry(name) {
    const counter = await this.#counters.findOneAndUpdate(
      { name },
      [{ $set: { next: { $add: [{ $ifNull: ['$next', 1] }, 1] } } }],
      { upsert: true, returnDocument: 'after', updatePipeline: true },
    );
    return counter.next - 1;
  }

  // A document number for a record that another record's transaction creates, such as a
  // missing delivery. It is taken as nextEntry takes one: a repeat takes the next number.
  async nextInside(type) {
    if (!Object.hasOwn(DOCUMENT_PREFIXES, type)) throw new Error(`No document number for "${type}".`);
    const name = `${DOCUMENT_PREFIXES[type]}-${yearFormat.format(this.#now())}`;
    return `${name}-${String(await this.nextEntry(name)).padStart(4, '0')}`;
  }

  async #take(name) {
    if (inTransaction()) {
      // Inside, everyone would wait for one counter, and a repeat would take another number.
      throw new Error('Take the document number before the transaction starts.');
    }
    // Reading and raising the counter is ONE database step, so two never get the same.
    const counter = await this.#counters.findOneAndUpdate(
      { name },
      [{ $set: { next: { $add: [{ $ifNull: ['$next', 1] }, 1] } } }],
      { upsert: true, returnDocument: 'after', updatePipeline: true },
    );
    // At least four digits; number 10000 simply has five.
    return `${name}-${String(counter.next - 1).padStart(4, '0')}`;
  }
}
