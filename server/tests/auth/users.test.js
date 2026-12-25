// F8: user management with the rules of D60. T-G17. Needs Docker.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PASSWORD, startAuthApp } from '../setup/authApp.js';

let t;
let admin;
let users;
const actor = () => ({ id: admin.id });

beforeAll(async () => {
  t = await startAuthApp();
  users = t.services.userActions;
}, 300_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);
beforeEach(async () => {
  await t.reset();
  admin = await t.addFirstAdmin();
}, 60_000);

const newUser = (email, roles, extra) => users.create(actor(), { name: `User ${email}`, email, roles, ...extra });
const snapshot = () => t.users().find({}, { projection: { version: 0 } }).sort({ email: 1 }).toArray();
const refusals = () => t.audits().find({ result: 'REFUSED' }).toArray();

// Nothing changes, and the refusal is logged.
async function refused(attempt, expected) {
  const before = await snapshot();
  await expect(attempt()).rejects.toMatchObject(expected);
  expect(await snapshot()).toEqual(before);
  expect(await refusals()).toHaveLength(1);
}

describe('creating users', () => {
  it('returns a temporary password once and saves only its hash', async () => {
    const made = await newUser('po@example.test', ['PO']);
    expect(made.temporaryPassword).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
    expect(made.user).toMatchObject({ roles: ['PO'], mustChangePassword: true, active: true });
    const stored = JSON.stringify([await t.users().find().toArray(), await t.audits().find().toArray()]);
    expect(stored).not.toContain(made.temporaryPassword);
    expect(await users.get(made.user.id)).toEqual(made.user);
    const other = await newUser('sk@example.test', ['SK']);
    expect(other.temporaryPassword).not.toBe(made.temporaryPassword);
  });

  it('refuses the same email twice, a second role for an administrator and no role', async () => {
    await newUser('po@example.test', ['PO']);
    for (const [email, roles, field] of [
      ['PO@example.test', ['PM'], 'email'],
      ['x@example.test', ['AD', 'FM'], 'roles'],
      ['y@example.test', [], 'roles'],
    ]) {
      await t.audits().deleteMany({});
      await refused(() => newUser(email, roles), { code: 'INVALID_INPUT', fieldErrors: [{ field }] });
    }
  });

  it('searches the text as written and filters', async () => {
    await newUser('po@example.test', ['PO']);
    await newUser('sk@example.test', ['SK']);
    expect((await users.list({ search: 'SK@' })).items.map((u) => u.email)).toEqual(['sk@example.test']);
    expect((await users.list({ search: '.*' })).total).toBe(0);
    expect((await users.list({ role: 'PO' })).total).toBe(1);
    expect((await users.list({ pageSize: 2, page: 2 })).items).toHaveLength(1);
  });
});

describe('one email rule: who can be created can log in', () => {
  const addresses = [
    ['First.Last+site@Example.co.lk', true],
    ['  padded@example.test  ', true],
    ["o'brien@example.test", true],
    ['admin@constructflow', false],
    ['a@b', false],
    ['two@@example.test', false],
    ['with space@example.test', false],
    ['two..dots@example.test', false],
    ['ádmin@example.test', false],
    [`${'x'.repeat(250)}@example.test`, false],
  ];
  const logIn = (email, password) => t.call('POST', '/auth/login', { body: { email, password } });

  it.each(addresses)('first administrator %j', async (email, accepted) => {
    await t.users().deleteMany({});
    const attempt = users.createFirstAdministrator({ name: 'First', email, password: PASSWORD });
    if (!accepted) {
      await expect(attempt).rejects.toMatchObject({ code: 'INVALID_INPUT', fieldErrors: [{ field: 'email' }] });
      expect(await t.users().countDocuments()).toBe(0);
      return;
    }
    await attempt;
    expect((await logIn(email, PASSWORD)).status).toBe(200);
  });

  it.each(addresses)('user made by the administrator %j', async (email, accepted) => {
    const made = await t.call('POST', '/users', { as: admin, body: { name: 'Someone', email, roles: ['PO'] } });
    expect(made.status).toBe(accepted ? 201 : 422);
    if (accepted) expect((await logIn(email, made.data.temporaryPassword)).status).toBe(200);
    // Also without the route in front.
    else await expect(newUser(email, ['PO'])).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('keeps the rule when an email is changed', async () => {
    const { user } = await newUser('po@example.test', ['PO']);
    await expect(
      users.update(actor(), user.id, { version: user.version, email: 'po@constructflow' }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect((await users.get(user.id)).email).toBe('po@example.test');
  });
});

describe('D60: nobody changes their own roles, places or active state', () => {
  const place = 'a'.repeat(24);
  it.each([
    ['roles', () => users.update(actor(), admin.id, { version: 1, roles: ['AU'] })],
    ['projects', () => users.update(actor(), admin.id, { version: 1, projectIds: [place] })],
    ['sites', () => users.update(actor(), admin.id, { version: 1, siteIds: [place] })],
    ['warehouses', () => users.update(actor(), admin.id, { version: 1, warehouseIds: [place] })],
    ['deactivate', () => users.deactivate(actor(), admin.id, 'leaving')],
    ['activate', () => users.activate(actor(), admin.id)],
  ])('refuses %s', async (_label, attempt) => {
    await t.users().updateOne({}, { $set: { version: 1 } });
    await refused(attempt, { code: 'SAME_PERSON', status: 403 });
    expect((await t.call('GET', '/auth/me', { as: admin })).status).toBe(200);
  });

  it('allows changing the own name', async () => {
    const { version } = await users.get(admin.id);
    expect((await users.update(actor(), admin.id, { version, name: 'New Name' })).name).toBe('New Name');
  });

  it('refuses a user who is not an active administrator', async () => {
    const { user } = await newUser('au@example.test', ['AU']);
    await refused(() => users.deactivate({ id: user.id }, admin.id, 'x'), { code: 'NOT_ALLOWED' });
  });
});

describe('D60: changing another user', () => {
  it('ends their sessions at once and logs old and new roles', async () => {
    const user = await t.addUser(admin, { email: 'po@example.test', roles: ['PO'] });
    const { version } = await users.get(user.id);
    await users.update(actor(), user.id, { version, roles: ['PM'] });
    expect((await t.call('GET', '/auth/me', { as: user })).status).toBe(401);
    const entry = await t.audits().findOne({ action: 'user.update' });
    expect(entry.changes.before.roles).toEqual(['PO']);
    expect(entry.changes.after.roles).toEqual(['PM']);
  }, 30_000);

  it('deactivates and activates', async () => {
    const user = await t.addUser(admin, { email: 'po@example.test', roles: ['PO'] });
    await users.deactivate(actor(), user.id, 'left the company');
    expect((await t.call('GET', '/auth/me', { as: user })).status).toBe(401);
    const login = () => t.call('POST', '/auth/login', { body: { email: 'po@example.test', password: PASSWORD } });
    expect((await login()).status).toBe(401);
    await expect(users.deactivate(actor(), user.id, 'again')).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    expect(await refusals()).toHaveLength(1); // the login only: a repeated click is not logged
    await users.activate(actor(), user.id);
    expect((await login()).status).toBe(200);
  }, 30_000);

  it('refuses an old version without logging it, and an unknown user', async () => {
    const { user } = await newUser('po@example.test', ['PO']);
    await expect(users.update(actor(), user.id, { version: 9, name: 'X' })).rejects.toMatchObject({
      code: 'OLD_VERSION',
    });
    expect(await refusals()).toHaveLength(0);
    await expect(users.deactivate(actor(), 'b'.repeat(24), 'x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('D60: the last active administrator stays (T-G17)', () => {
  let second;
  beforeEach(async () => {
    second = await t.addUser(admin, { email: 'admin2@example.test', roles: ['AD'] });
  }, 30_000);

  const activeAdmins = () => t.users().countDocuments({ roles: 'AD', active: true });
  const removeRole = async (by, id) => {
    const { version } = await users.get(id);
    return users.update({ id: by }, id, { version, roles: ['AU'] });
  };

  it.each([
    ['deactivate each other', (by, id) => users.deactivate({ id: by }, id, 'x')],
    ['remove each other’s role', removeRole],
  ])('two administrators %s at the same moment: exactly one succeeds', async (_label, act) => {
    for (let round = 0; round < 5; round += 1) {
      await t.users().updateMany({}, { $set: { roles: ['AD'], active: true } });
      const results = await Promise.allSettled([act(admin.id, second.id), act(second.id, admin.id)]);
      expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(await activeAdmins()).toBe(1);
    }
  }, 60_000);

  it('creating the first administrator again is refused', async () => {
    await expect(
      users.createFirstAdministrator({ name: 'N', email: 'n@example.test', password: PASSWORD }),
    ).rejects.toThrow(/already exists/);
  });
});
