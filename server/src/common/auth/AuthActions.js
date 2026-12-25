// Log in, log out, change the password, and the user's own sessions. Owner: M1.
import { NotFoundError, NotLoggedInError, ValidationError } from '../errors/errors.js';
import { checkNewPassword, hashPassword, verifyPassword } from './passwords.js';
import { userModel, userView } from './user.model.js';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MS = 15 * 60 * 1000;

// One message for every failed login, so it never shows whether an account exists.
const WRONG_LOGIN =
  'Wrong email or password. After 5 wrong tries the login is locked for 15 minutes.';

export class AuthActions {
  #users;
  #sessions;
  #audit;
  #transactions;
  #limiter;
  #now;
  #dummyHash;

  constructor({ connection, sessions, audit, transactions, limiter, now = () => new Date() }) {
    this.#users = userModel(connection);
    this.#sessions = sessions;
    this.#audit = audit;
    this.#transactions = transactions;
    this.#limiter = limiter;
    this.#now = now;
  }

  // Counts this try BEFORE the password is checked, in one database step. So also many
  // requests at the same moment get at most 5 tries. Null when the login is locked.
  async #takeAttempt(userId) {
    const now = this.#now();
    const lockUntil = new Date(now.getTime() + LOCK_MS);
    return this.#users
      .findOneAndUpdate(
        { _id: userId, $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
        [
          { $set: { failedLogins: { $add: [{ $ifNull: ['$failedLogins', 0] }, 1] } } },
          {
            $set: {
              lockedUntil: { $cond: [{ $gte: ['$failedLogins', MAX_FAILED_LOGINS] }, lockUntil, null] },
              failedLogins: { $cond: [{ $gte: ['$failedLogins', MAX_FAILED_LOGINS] }, 0, '$failedLogins'] },
            },
          },
        ],
        { returnDocument: 'after', updatePipeline: true },
      )
      .select('+passwordHash');
  }

  // Checked when there is no account too, so both take about the same time.
  async #checkPassword(user, password) {
    this.#dummyHash ??= hashPassword('no account has this password');
    const matches = await verifyPassword(user?.passwordHash ?? (await this.#dummyHash), password);
    return Boolean(user) && matches;
  }

  async login({ email, password }, { address, device, oldToken, requestId }) {
    const attempt = this.#limiter.start(address);
    const user = await this.#users.findOne({ email: email.toLowerCase() });
    const counted = user ? await this.#takeAttempt(user._id) : null;
    const usable = counted?.active ? counted : null;

    const refuse = async () => {
      let reason = 'No such account';
      if (user) reason = !counted ? 'Login is locked' : !usable ? 'Account is inactive' : 'Wrong password';
      await this.#audit.writeRefused({
        action: 'auth.login',
        recordType: 'user',
        recordId: user?._id,
        reason,
        requestId,
      });
      throw new NotLoggedInError(WRONG_LOGIN, 'WRONG_LOGIN');
    };
    if (!(await this.#checkPassword(usable, password))) await refuse();

    const created = await this.#transactions.run(async (dbSession) => {
      // Only if nothing changed since the check: a reset or deactivation at this moment wins.
      const still = await this.#users.updateOne(
        { _id: usable._id, passwordHash: usable.passwordHash, active: true },
        { failedLogins: 0, lockedUntil: null },
        { session: dbSession },
      );
      if (still.matchedCount !== 1) return null;
      // Always a new session. One sent with the login is ended.
      if (oldToken) await this.#sessions.remove(oldToken, dbSession);
      const session = await this.#sessions.create(usable._id, device, dbSession);
      await this.#audit.write(
        { userId: usable._id, action: 'auth.login', recordType: 'user', recordId: usable._id, requestId },
        dbSession,
      );
      return session;
    });
    if (!created) await refuse();

    attempt.succeeded();
    return { ...created, user: userView(usable) };
  }

  async logout(actor, token, requestId) {
    await this.#transactions.run(async (dbSession) => {
      await this.#sessions.remove(token, dbSession);
      await this.#audit.write(
        { userId: actor.id, action: 'auth.logout', recordType: 'user', recordId: actor.id, requestId },
        dbSession,
      );
    });
  }

  async changePassword(actor, { currentPassword, newPassword }, { device, requestId }) {
    const counted = await this.#takeAttempt(actor.id);
    if (!(await this.#checkPassword(counted, currentPassword))) {
      await this.#audit.writeRefused({
        userId: actor.id,
        action: 'auth.changePassword',
        recordType: 'user',
        recordId: actor.id,
        reason: counted ? 'Wrong current password' : 'Login is locked',
        requestId,
      });
      const message = 'The current password is wrong, or too many wrong tries.';
      throw new ValidationError(message, [{ field: 'currentPassword', message }]);
    }
    await this.#users.updateOne({ _id: actor.id }, { failedLogins: 0, lockedUntil: null });

    checkNewPassword(newPassword, counted, 'newPassword');
    if (newPassword === currentPassword) {
      const message = 'Choose a password that differs from the current one.';
      throw new ValidationError(message, [{ field: 'newPassword', message }]);
    }
    const passwordHash = await hashPassword(newPassword);

    return this.#transactions.run(async (dbSession) => {
      const changed = await this.#users.updateOne(
        { _id: actor.id, passwordHash: counted.passwordHash, active: true },
        { passwordHash, mustChangePassword: false, $inc: { version: 1 } },
        { session: dbSession },
      );
      if (changed.matchedCount !== 1) throw new NotLoggedInError();
      // All old sessions end, and this browser gets a new one.
      await this.#sessions.removeAllForUser(actor.id, dbSession);
      const session = await this.#sessions.create(actor.id, device, dbSession);
      await this.#audit.write(
        { userId: actor.id, action: 'auth.changePassword', recordType: 'user', recordId: actor.id, requestId },
        dbSession,
      );
      return session;
    });
  }

  listSessions(actor, currentId) {
    return this.#sessions.list(actor.id, currentId);
  }

  async endSession(actor, sessionId, requestId) {
    await this.#transactions.run(async (dbSession) => {
      // Somebody else's session is "not found": it is not revealed that it exists.
      if (!(await this.#sessions.removeOwn(actor.id, sessionId, dbSession))) throw new NotFoundError();
      await this.#audit.write(
        { userId: actor.id, action: 'auth.endSession', recordType: 'session', recordId: sessionId, requestId },
        dbSession,
      );
    });
  }
}
