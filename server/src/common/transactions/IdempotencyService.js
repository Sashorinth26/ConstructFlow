// Repeat protection with Idempotency-Key (05_API_CONTRACT.md). Owner: M4.
// The same key with the same data gives the first answer again and does nothing else.
//
// An action service of a route with a key uses this INSTEAD of transactions.run:
//
//   return repeats.run(repeat, async (session) => { ...the effect...; return answerData; });
//
// The key, the effect and the answer are saved in one transaction: all or none. A failed
// action leaves no key, so a corrected new try works.
import { createHash } from 'node:crypto';

import mongoose from 'mongoose';

import { withoutSecrets } from '../audit/AuditService.js';
import { ConflictError } from '../errors/errors.js';

export const KEPT_MS = 24 * 60 * 60 * 1000;

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    action: { type: String, required: true },
    key: { type: String, required: true },
    requestHash: { type: String, required: true },
    // The answer as JSON text, exactly as it was first given.
    savedAnswer: String,
    // MongoDB removes the record by itself after this time.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { versionKey: false, strict: 'throw' },
);
schema.index({ userId: 1, action: 1, key: 1 }, { unique: true });

// The same data gives the same text, whatever order the fields were sent in.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((name) => [name, canonical(value[name])]));
}

export function requestHash(data) {
  const plain = JSON.parse(JSON.stringify(data));
  return createHash('sha256').update(JSON.stringify(canonical(plain))).digest('hex');
}

// The answer as it will be saved. A password or token in it is a programming mistake:
// nothing is saved and nothing is done.
function answerText(result) {
  const text = JSON.stringify(result ?? null);
  const plain = JSON.parse(text);
  if (JSON.stringify(withoutSecrets(plain)) !== text) {
    throw new Error('A route with a key must not answer with a password or token.');
  }
  return text;
}

export class IdempotencyService {
  #keys;
  #transactions;
  #now;
  // Keys being worked on by this server, so that a second request waits for the first.
  #running = new Map();

  constructor({ connection, transactions, now = () => new Date() }) {
    this.#keys = connection.models.IdempotencyKey ?? connection.model('IdempotencyKey', schema, 'idempotencyKeys');
    this.#transactions = transactions;
    this.#now = now;
  }

  async prepare() {
    await this.#keys.init();
  }

  // repeat: { userId, action, key, requestHash }, made by the key middleware.
  async run(repeat, work) {
    if (!repeat?.key) throw new Error('This action needs a route with "key: true".');
    repeat.used = true;
    const id = JSON.stringify([repeat.userId, repeat.action, repeat.key]);
    while (this.#running.has(id)) await this.#running.get(id);

    const running = this.#once(repeat, work);
    this.#running.set(id, running.then(() => {}, () => {}));
    try {
      return await running;
    } finally {
      this.#running.delete(id);
    }
  }

  async #once(repeat, work) {
    const { userId, action, key, requestHash: hash } = repeat;
    const where = { userId, action, key };
    try {
      return await this.#transactions.run(async (session) => {
        const saved = await this.#keys.findOne(where).session(session).lean();
        if (saved && saved.expiresAt > this.#now()) return this.#replay(saved, hash);
        if (saved) await this.#keys.deleteOne(where, { session });

        // Claim the key BEFORE the work. The unique index lets only one claim it.
        const expiresAt = new Date(this.#now().getTime() + KEPT_MS);
        await this.#keys.create([{ ...where, requestHash: hash, expiresAt }], { session });
        const text = answerText(await work(session));
        await this.#keys.updateOne(where, { savedAnswer: text }, { session });
        return JSON.parse(text);
      });
    } catch (error) {
      // Another server process may have saved the same key in the meantime.
      const saved = await this.#keys.findOne(where).lean();
      if (saved && saved.expiresAt > this.#now()) return this.#replay(saved, hash);
      throw error;
    }
  }

  #replay(saved, hash) {
    if (saved.requestHash !== hash) {
      throw new ConflictError('KEY_REUSED', 'This key was already used with other data. Use a new key.');
    }
    return JSON.parse(saved.savedAnswer);
  }
}
