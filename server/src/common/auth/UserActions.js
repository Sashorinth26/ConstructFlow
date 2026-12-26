// User management by the administrator, with the rules of D60. Owner: M1.
import { cleanEmail, EMAIL_MESSAGE, isEmail } from '@constructflow/shared/src/email.js';
import { ADMIN_ROLE } from '@constructflow/shared/src/roles.js';

import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../errors/errors.js';
import { checkNewPassword, hashPassword, temporaryPassword } from './passwords.js';
import { userModel, userView } from './user.model.js';

// What nobody may change about themselves.
const PROTECTED = ['roles', 'projectIds', 'siteIds', 'warehouseIds'];

const sameList = (a, b) => [...a].sort().join() === [...b].sort().join();
const unique = (list) => [...new Set(list)];

// Checked here too, not only by the routes: create-admin has no route.
function checkEmail(email) {
  if (isEmail(email)) return cleanEmail(email);
  throw new ValidationError(EMAIL_MESSAGE, [{ field: 'email', message: EMAIL_MESSAGE }]);
}

function checkRoles(roles) {
  let message = null;
  if (roles.length === 0) message = 'Choose at least one role.';
  if (roles.includes(ADMIN_ROLE) && roles.length > 1) {
    message = 'The administrator role cannot be combined with another role.';
  }
  if (message) throw new ValidationError(message, [{ field: 'roles', message }]);
}

export class UserActions {
  #users;
  #sessions;
  #audit;
  #transactions;
  #places;

  // warehouses: M2's StockRecords. projects: M3's ProjectRecords (F038, D88, D94).
  constructor({ connection, sessions, audit, transactions, warehouses, projects }) {
    this.#places = [
      ['warehouseIds', 'warehouses', (id) => warehouses.requireActiveWarehouse(id)],
      ['projectIds', 'projects', (id) => projects.requireAssignableProject(id)],
      ['siteIds', 'sites', (id) => projects.requireAssignableSite(id)],
    ];
    this.#users = userModel(connection);
    this.#sessions = sessions;
    this.#audit = audit;
    this.#transactions = transactions;
  }

  // Only places that exist and are still open may be newly assigned (F038). added: the
  // lists of new IDs, by field.
  async #requirePlaces(added) {
    for (const [field, what, require] of this.#places) {
      for (const id of added[field] ?? []) {
        try {
          await require(id);
        } catch (error) {
          if (!['NOT_FOUND', 'WRONG_STATUS'].includes(error.code)) throw error;
          const message = `One of the ${what} is unknown or no longer open.`;
          throw new ValidationError(message, [{ field, message }]);
        }
      }
    }
  }

  async prepare() {
    await this.#users.init();
  }

  async list({ page = 1, pageSize = 25, sort = 'name', search, role, active } = {}) {
    const filter = {};
    if (role) filter.roles = role;
    if (active !== undefined) filter.active = active;
    if (search) {
      // The text is searched as written, not as a pattern.
      const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: pattern }, { email: pattern }];
    }
    const [users, total] = await Promise.all([
      this.#users.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.#users.countDocuments(filter),
    ]);
    return { items: users.map(userView), total, page, pageSize };
  }

  async get(id) {
    const user = await this.#users.findById(id).lean();
    if (!user) throw new NotFoundError();
    return userView(user);
  }

  // Every change runs here: one transaction, by an administrator who is still active,
  // and every refusal is saved in the audit log.
  async #change(action, actor, recordId, requestId, work) {
    try {
      return await this.#transactions.run(async (dbSession) => {
        await this.#requireActiveAdmin(actor, dbSession);
        return work(dbSession);
      });
    } catch (error) {
      const refused =
        error.code === 11000
          ? new ValidationError('Another user has this email.', [
              { field: 'email', message: 'Another user has this email.' },
            ])
          : error;
      // A repeated click (old version, wrong status) is not a refused attempt.
      const repeatedClick = ['WRONG_STATUS', 'OLD_VERSION'].includes(refused.code) && !refused.alwaysLog;
      if (refused instanceof AppError && !repeatedClick) {
        await this.#audit.writeRefused({
          userId: actor.id,
          action,
          recordType: 'user',
          recordId,
          reason: refused.message,
          requestId,
        });
      }
      throw refused;
    }
  }

  async #requireActiveAdmin(actor, dbSession) {
    const admin = await this.#users
      .exists({ _id: actor.id, active: true, roles: ADMIN_ROLE })
      .session(dbSession);
    if (!admin) throw new ForbiddenError();
  }

  async #read(id, dbSession) {
    const user = await this.#users.findById(id).session(dbSession).lean();
    if (!user) throw new NotFoundError();
    return user;
  }

  // D60, rule 4. Two administrators may remove each other at the same moment. Writing to
  // EVERY active administrator makes the database let only one of the two through; the
  // other is repeated, sees the new state and is refused.
  async #lockAdmins(actor, dbSession) {
    await this.#users.updateMany(
      { roles: ADMIN_ROLE, active: true },
      { $inc: { version: 1 } },
      { session: dbSession },
    );
    await this.#requireActiveAdmin(actor, dbSession);
  }

  // D60, rule 3: at least one active administrator stays.
  async #requireAdminLeft(dbSession) {
    const left = await this.#users.countDocuments({ roles: ADMIN_ROLE, active: true }).session(dbSession);
    if (left === 0) {
      const error = new ConflictError('WRONG_STATUS', 'The last active administrator must stay.');
      error.alwaysLog = true;
      throw error;
    }
  }

  #refuseSelf(actor, id) {
    if (String(actor.id) === String(id)) {
      throw new ForbiddenError(
        'Nobody changes their own roles, places or active state. Ask another administrator.',
        'SAME_PERSON',
      );
    }
  }

  async #record(action, actor, before, after, requestId, dbSession, reason) {
    await this.#audit.write(
      {
        userId: actor.id,
        action,
        recordType: 'user',
        recordId: after._id,
        reason,
        requestId,
        changes: { before: before && userView(before), after: userView(after) },
      },
      dbSession,
    );
  }

  // The temporary password is returned once and saved only as a hash.
  async create(actor, input, requestId) {
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const user = await this.#change('user.create', actor, undefined, requestId, async (dbSession) => {
      const roles = unique(input.roles);
      checkRoles(roles);
      const email = checkEmail(input.email);
      if (roles.includes(ADMIN_ROLE)) await this.#lockAdmins(actor, dbSession);
      await this.#requirePlaces(input);
      const [created] = await this.#users.create(
        [
          {
            name: input.name,
            email,
            roles,
            projectIds: unique(input.projectIds ?? []),
            siteIds: unique(input.siteIds ?? []),
            warehouseIds: unique(input.warehouseIds ?? []),
            passwordHash,
            mustChangePassword: true,
            createdBy: actor.id,
          },
        ],
        { session: dbSession },
      );
      await this.#record('user.create', actor, null, created, requestId, dbSession);
      return created;
    });
    return { user: userView(user), temporaryPassword: password };
  }

  // Changes the user that `decide` describes, ends their sessions and writes the audit log.
  #edit(action, actor, id, requestId, decide, reason) {
    return this.#change(action, actor, id, requestId, async (dbSession) => {
      const before = await this.#read(id, dbSession);
      const { set, removesAdmin, givesAdmin } = decide(before);
      // What the user already has stays; only additions are checked.
      const added = this.#places.map(([field]) => {
        const had = new Set((before[field] ?? []).map(String));
        return [field, (set[field] ?? []).filter((placeId) => !had.has(placeId))];
      });
      await this.#requirePlaces(Object.fromEntries(added));
      if (before.roles.includes(ADMIN_ROLE) || givesAdmin) await this.#lockAdmins(actor, dbSession);
      const after = await this.#users
        .findByIdAndUpdate(
          id,
          { $set: { ...set, updatedBy: actor.id }, $inc: { version: 1 } },
          { returnDocument: 'after', session: dbSession },
        )
        .lean();
      if (removesAdmin) await this.#requireAdminLeft(dbSession);
      await this.#sessions.removeAllForUser(before._id, dbSession);
      await this.#record(action, actor, before, after, requestId, dbSession, reason);
      return userView(after);
    });
  }

  // input: the changed fields and the version that was read.
  update(actor, id, { version, ...fields }, requestId) {
    return this.#edit('user.update', actor, id, requestId, (before) => {
      if (before.version !== version) {
        throw new ConflictError('OLD_VERSION', 'Somebody else changed this user. Load it again.');
      }
      const set = { ...fields };
      if (set.email !== undefined) set.email = checkEmail(set.email);
      for (const name of PROTECTED) {
        if (set[name]) set[name] = unique(set[name]);
      }
      const current = userView(before);
      if (PROTECTED.some((name) => set[name] && !sameList(set[name], current[name]))) {
        this.#refuseSelf(actor, id);
      }
      const roles = set.roles ?? before.roles;
      checkRoles(roles);
      const wasAdmin = before.roles.includes(ADMIN_ROLE);
      const isAdmin = roles.includes(ADMIN_ROLE);
      return { set, removesAdmin: wasAdmin && !isAdmin, givesAdmin: isAdmin };
    });
  }

  deactivate(actor, id, reason, requestId) {
    const decide = (before) => {
      this.#refuseSelf(actor, id);
      if (!before.active) throw new ConflictError('WRONG_STATUS', 'This user is already inactive.');
      return { set: { active: false }, removesAdmin: before.roles.includes(ADMIN_ROLE) };
    };
    return this.#edit('user.deactivate', actor, id, requestId, decide, reason);
  }

  activate(actor, id, requestId) {
    return this.#edit('user.activate', actor, id, requestId, (before) => {
      this.#refuseSelf(actor, id);
      if (before.active) throw new ConflictError('WRONG_STATUS', 'This user is already active.');
      return { set: { active: true, failedLogins: 0, lockedUntil: null } };
    });
  }

  // For a forgotten password. All sessions end and a lock is lifted.
  async resetPassword(actor, id, requestId) {
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const user = await this.#edit('user.resetPassword', actor, id, requestId, () => ({
      set: { passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null },
    }));
    return { user, temporaryPassword: password };
  }

  // Used once by scripts/create-admin.js. There is no web address for it.
  async createFirstAdministrator({ name, email: typed, password }) {
    const email = checkEmail(typed);
    checkNewPassword(password, { name, email });
    const passwordHash = await hashPassword(password);
    return this.#transactions.run(async (dbSession) => {
      const exists = await this.#users.exists({ active: true, roles: ADMIN_ROLE }).session(dbSession);
      if (exists) throw new ConflictError('WRONG_STATUS', 'An active administrator already exists.');
      const [created] = await this.#users.create([{ name, email, passwordHash, roles: [ADMIN_ROLE] }], {
        session: dbSession,
      });
      await this.#audit.write(
        {
          userId: created._id,
          action: 'user.createFirstAdministrator',
          recordType: 'user',
          recordId: created._id,
          changes: { before: null, after: userView(created) },
        },
        dbSession,
      );
      return userView(created);
    });
  }
}
