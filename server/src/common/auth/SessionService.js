// Sessions kept on the server (D01). Owner: M1.
// The browser gets a random token in a cookie. Only a hash of it is saved, so a copy of
// the database cannot be used to log in.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import mongoose from 'mongoose';

import { userModel } from './user.model.js';

export const IDLE_LIMIT_MS = 30 * 60 * 1000;
export const MAX_AGE_MS = 8 * 60 * 60 * 1000;

const schema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    csrfHash: { type: String, required: true },
    lastUsedAt: { type: Date, required: true },
    // MongoDB removes the record by itself after this time.
    expiresAt: { type: Date, required: true, expires: 0 },
    device: String,
  },
  { timestamps: true, versionKey: false, strict: 'throw' },
);

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// The CSRF token is made from the session token, so it can be given again after a page
// reload. A foreign website knows neither of them.
export const csrfTokenFor = (token) => createHmac('sha256', token).update('csrf').digest('base64url');

export class SessionService {
  #sessions;
  #users;
  #now;

  constructor(connection, { now = () => new Date() } = {}) {
    this.#sessions = connection.models.Session ?? connection.model('Session', schema);
    this.#users = userModel(connection);
    this.#now = now;
  }

  async prepare() {
    await this.#sessions.init();
  }

  async create(userId, device, dbSession) {
    const token = randomBytes(32).toString('base64url');
    const csrfToken = csrfTokenFor(token);
    const now = this.#now();
    await this.#sessions.create(
      [
        {
          tokenHash: sha256(token),
          csrfHash: sha256(csrfToken),
          userId,
          device: String(device ?? '').slice(0, 200),
          lastUsedAt: now,
          expiresAt: new Date(now.getTime() + MAX_AGE_MS),
        },
      ],
      { session: dbSession },
    );
    return { token, csrfToken };
  }

  // The session and its user, both read now, or null. Called for every request, so a
  // change of roles, places or active state works at once.
  async load(token) {
    const session = await this.#sessions.findOne({ tokenHash: sha256(token) }).lean();
    if (!session) return null;
    const now = this.#now();
    const idleTooLong = now - session.lastUsedAt >= IDLE_LIMIT_MS;
    const tooOld = now >= session.expiresAt;
    const user = await this.#users.findById(session.userId).lean();
    if (idleTooLong || tooOld || !user?.active) {
      await this.#sessions.deleteOne({ _id: session._id });
      return null;
    }
    await this.#sessions.updateOne({ _id: session._id }, { lastUsedAt: now });
    return { session, user };
  }

  // The user of a session as they are now, or null when the session has ended. Reads only.
  async current(sessionId) {
    const session = await this.#sessions.findById(sessionId).lean();
    if (!session || this.#now() >= session.expiresAt) return null;
    const user = await this.#users.findById(session.userId).lean();
    return user?.active ? user : null;
  }

  csrfMatches(session, token) {
    if (typeof token !== 'string') return false;
    return timingSafeEqual(Buffer.from(sha256(token)), Buffer.from(session.csrfHash));
  }

  async remove(token, dbSession) {
    await this.#sessions.deleteOne({ tokenHash: sha256(token) }, { session: dbSession });
  }

  async removeAllForUser(userId, dbSession) {
    await this.#sessions.deleteMany({ userId }, { session: dbSession });
  }

  // True when the session existed and belongs to this user.
  async removeOwn(userId, sessionId, dbSession) {
    const result = await this.#sessions.deleteOne({ _id: sessionId, userId }, { session: dbSession });
    return result.deletedCount === 1;
  }

  async list(userId, currentId) {
    const sessions = await this.#sessions
      .find({ userId, expiresAt: { $gt: this.#now() }, lastUsedAt: { $gt: new Date(this.#now() - IDLE_LIMIT_MS) } })
      .sort({ lastUsedAt: -1 })
      .lean();
    return sessions.map((s) => ({
      id: String(s._id),
      device: s.device,
      lastUsedAt: s.lastUsedAt,
      expiresAt: s.expiresAt,
      current: String(s._id) === String(currentId),
    }));
  }
}
