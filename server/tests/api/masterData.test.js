// Materials, warehouses and the user forms: every address with no login, a wrong role,
// wrong input, two people editing at once, and another warehouse. Needs Docker.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startAuthApp } from '../setup/authApp.js';

let app;
let admin;
let manager; // warehouse manager: adds materials, sees only an own warehouse
let engineer; // site engineer: reads, changes nothing
let finance; // finance officer: may not read warehouses
let auditor;
let own; // the manager's warehouse
let other;

const cement = { name: 'Cement OPC 43', category: 'CEMENT_CONCRETE', unit: 'BAG', decimals: 0 };
const steel = { name: 'Steel bar 12 mm', category: 'STEEL', unit: 'KG', decimals: 3 };

beforeAll(async () => {
  app = await startAuthApp();
}, 300_000);
afterAll(() => app.stop());

const make = async (as, path, body) => {
  const answer = await app.call('POST', path, { as, body });
  if (answer.status !== 201) throw new Error(answer.text);
  return answer.data;
};

beforeEach(async () => {
  await app.reset();
  admin = await app.addFirstAdmin();
  own = await make(admin, '/warehouses', { name: 'Central', address: 'Harbour Road' });
  other = await make(admin, '/warehouses', { name: 'North', address: 'Hill Street' });
  const user = (name, roles, places) => app.addUser(admin, { email: `${name}@example.test`, roles, ...places });
  manager = await user('wm', ['WM'], { warehouseIds: [own.id] });
  engineer = await user('se', ['SE']);
  finance = await user('fo', ['FO']);
  auditor = await user('au', ['AU']);
}, 60_000);

const stored = (collection, id) =>
  app.connection.db.collection(collection).findOne({ _id: new mongoose.Types.ObjectId(id) });
const count = (collection) => app.connection.db.collection(collection).countDocuments();
const list = async (as, path) => (await app.call('GET', path, { as })).data;

// Each address of one kind of record.
const addresses = (path, id) => [
  ['GET', path],
  ['GET', `${path}/${id}`],
  ['POST', path],
  ['PATCH', `${path}/${id}`],
  ['POST', `${path}/${id}/deactivate`],
  ['POST', `${path}/${id}/activate`],
];

describe('materials', () => {
  let material;
  beforeEach(async () => {
    material = await make(manager, '/materials', cement);
  });

  it('refuses every address without a login', async () => {
    for (const [method, path] of addresses('/materials', material.id)) {
      expect((await app.call(method, path)).status, `${method} ${path}`).toBe(401);
    }
  });

  it('refuses a role without the permission with 403 and saves nothing', async () => {
    const before = await stored('materials', material.id);
    // The administrator may not even read materials; the engineer may only read.
    for (const [method, path] of addresses('/materials', material.id)) {
      const body = method === 'GET' ? undefined : { ...cement, version: 1, reason: 'x' };
      expect((await app.call(method, path, { as: admin, body })).status, `AD ${method} ${path}`).toBe(403);
      if (method !== 'GET') {
        expect((await app.call(method, path, { as: engineer, body })).status, `SE ${method} ${path}`).toBe(403);
      }
    }
    expect(await stored('materials', material.id)).toEqual(before);
    expect(await count('materials')).toBe(1);
    expect((await app.call('GET', `/materials/${material.id}`, { as: engineer })).status).toBe(200);
  });

  it('refuses a change without the CSRF token', async () => {
    const answer = await app.call('POST', '/materials', { as: { ...manager, csrf: 'x' }, body: steel });
    expect(answer.error.code).toBe('CSRF_FAILED');
  });

  it('numbers the codes and lists with search and filters', async () => {
    const second = await make(manager, '/materials', steel);
    expect([material.code, second.code]).toEqual(['MAT-0001', 'MAT-0002']);
    const names = async (query) => (await list(engineer, `/materials?${query}`)).map((m) => m.name);
    expect(await names('search=steel')).toEqual([steel.name]);
    expect(await names('search=MAT-0001')).toEqual([cement.name]);
    expect(await names('search=.*')).toEqual([]);
    expect(await names('category=STEEL')).toEqual([steel.name]);
    expect(await names('active=false')).toEqual([]);
    expect(await names('sort=-code&pageSize=1')).toEqual([steel.name]);
  });

  it.each([
    ['no name', { name: ' ' }, 'name'],
    ['an unknown category', { category: 'GOLD' }, 'category'],
    ['an unknown unit', { unit: 'TON' }, 'unit'],
    ['decimals for bags', { decimals: 1 }, 'decimals'],
    ['four decimals', { unit: 'KG', decimals: 4 }, 'decimals'],
    ['a typed code', { code: 'MY-1' }, 'body'],
  ])('refuses %s and saves nothing', async (_name, wrong, field) => {
    const answer = await app.call('POST', '/materials', { as: manager, body: { ...steel, ...wrong, ...(wrong.decimals === 1 ? cement : {}), ...wrong } });
    expect(answer.status).toBe(422);
    expect(answer.error.fieldErrors.map((e) => e.field).join()).toContain(field);
    expect(await count('materials')).toBe(1);
  });

  it('checks the decimals against the unit on an edit too', async () => {
    const answer = await app.call('PATCH', `/materials/${material.id}`, { as: manager, body: { version: 1, decimals: 2 } });
    expect([answer.status, answer.error.fieldErrors[0].field]).toEqual([422, 'decimals']);
    expect((await stored('materials', material.id)).decimals).toBe(0);
  });

  it('locks unit and decimals once the material is used (D14)', async () => {
    await app.connection.db
      .collection('materials')
      .updateOne({ _id: new mongoose.Types.ObjectId(material.id) }, { $set: { firstUsedAt: new Date() } });
    const at = `/materials/${material.id}`;
    const unit = await app.call('PATCH', at, { as: manager, body: { version: 1, unit: 'NOS' } });
    expect(unit.error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect((await app.call('PATCH', at, { as: manager, body: { version: 1, name: 'Cement 43' } })).status).toBe(200);
  });

  it('tells the second of two people editing that the record changed', async () => {
    const edit = (name) =>
      app.call('PATCH', `/materials/${material.id}`, { as: manager, body: { version: 1, name } });
    const both = await Promise.all([edit('First'), edit('Second')]);
    expect(both.map((a) => a.status).sort()).toEqual([200, 409]);
    expect(both.find((a) => a.status === 409).error.code).toBe('OLD_VERSION');
    const winner = both.find((a) => a.status === 200).data;
    expect(await stored('materials', material.id)).toMatchObject({ name: winner.name, version: 2 });
    expect(await app.audits().countDocuments({ action: 'material.update' })).toBe(1);
  });

  it('keeps who changed what, with the reason of a deactivation', async () => {
    const at = `/materials/${material.id}`;
    await app.call('PATCH', at, { as: manager, body: { version: 1, name: 'Cement 43' } });
    expect((await app.call('POST', `${at}/deactivate`, { as: manager, body: {} })).status).toBe(422);
    const off = await app.call('POST', `${at}/deactivate`, { as: manager, body: { reason: 'No longer bought' } });
    expect(off.data).toMatchObject({ active: false, version: 3 });
    const again = await app.call('POST', `${at}/deactivate`, { as: manager, body: { reason: 'x' } });
    expect(again.error.code).toBe('WRONG_STATUS');
    await app.call('POST', `${at}/activate`, { as: manager });

    const { history } = await list(engineer, at);
    expect(history.map((h) => [h.action, h.by, h.reason ?? null, h.changed.join()])).toEqual([
      ['activate', 'User wm', null, 'active'],
      ['deactivate', 'User wm', 'No longer bought', 'active'],
      ['update', 'User wm', null, 'name'],
      ['create', 'User wm', null, ''],
    ]);
    expect(JSON.stringify(history)).not.toContain('@');
  });

  it('keeps a refused attempt in the audit log, not in the history', async () => {
    const at = `/materials/${material.id}`;
    expect((await app.call('PATCH', at, { as: manager, body: { version: 1, decimals: 2 } })).status).toBe(422);
    expect(await app.audits().countDocuments({ action: 'material.update', result: 'REFUSED' })).toBe(1);
    const { history } = await list(manager, at);
    expect(history.map((entry) => entry.action)).toEqual(['create']);
  });

  // The three edit rules of the shared addresses (F053).
  describe('an edit changes only what was sent', () => {
    let made;
    beforeEach(async () => {
      made = await make(manager, '/materials', steel);
    });
    const edit = (body) => app.call('PATCH', `/materials/${made.id}`, { as: manager, body: { version: 1, ...body } });

    it('leaves omitted fields unchanged', async () => {
      expect((await edit({ name: 'Renamed' })).status).toBe(200);
      expect(await stored('materials', made.id)).toMatchObject({ name: 'Renamed', category: 'STEEL', unit: 'KG', decimals: 3, active: true });
    });

    it('saves a sent 0', async () => {
      expect((await edit({ decimals: 0 })).status).toBe(200);
      expect(await stored('materials', made.id)).toMatchObject({ name: steel.name, decimals: 0 });
    });

    it.each(['active', 'code', '_id', 'createdBy', 'firstUsedAt'])('refuses "%s" and saves nothing', async (field) => {
      const before = await stored('materials', made.id);
      const answer = await edit({ name: 'Renamed', [field]: false });
      expect(answer.status).toBe(422);
      expect(await stored('materials', made.id)).toEqual(before);
    });
  });
});

describe('warehouses', () => {
  it('refuses every address without a login', async () => {
    for (const [method, path] of addresses('/warehouses', own.id)) {
      expect((await app.call(method, path)).status, `${method} ${path}`).toBe(401);
    }
  });

  it('lets only the administrator change, and refuses a finance officer to read', async () => {
    const before = await stored('warehouses', own.id);
    for (const [method, path] of addresses('/warehouses', own.id)) {
      const body = method === 'GET' ? undefined : { name: 'X', address: 'Y', version: 1, reason: 'x' };
      expect((await app.call(method, path, { as: finance, body })).status, `FO ${method} ${path}`).toBe(403);
      if (method !== 'GET') {
        expect((await app.call(method, path, { as: manager, body })).status, `WM ${method} ${path}`).toBe(403);
      }
    }
    expect(await stored('warehouses', own.id)).toEqual(before);
    expect(await count('warehouses')).toBe(2);
  });

  it('shows a warehouse manager only the own warehouse, and 404 for another', async () => {
    expect((await list(manager, '/warehouses')).map((w) => w.name)).toEqual(['Central']);
    // A search cannot widen what may be seen.
    expect(await list(manager, '/warehouses?search=North')).toEqual([]);
    expect((await app.call('GET', `/warehouses/${own.id}`, { as: manager })).status).toBe(200);
    expect((await app.call('GET', `/warehouses/${other.id}`, { as: manager })).status).toBe(404);
    expect((await list(auditor, '/warehouses')).map((w) => w.name)).toEqual(['Central', 'North']);
    expect((await list(admin, '/warehouses')).map((w) => w.code)).toEqual(['WH-0001', 'WH-0002']);
  });

  it('refuses wrong input, and tells the second editor', async () => {
    const at = `/warehouses/${own.id}`;
    expect((await app.call('POST', '/warehouses', { as: admin, body: { name: 'No address' } })).status).toBe(422);
    const first = await app.call('PATCH', at, { as: admin, body: { version: 1, name: 'Main' } });
    expect(first.status).toBe(200);
    const late = await app.call('PATCH', at, { as: admin, body: { version: 1, name: 'Late' } });
    expect([late.status, late.error.code]).toEqual([409, 'OLD_VERSION']);
    expect((await stored('warehouses', own.id)).name).toBe('Main');
  });

  describe('an edit changes only what was sent', () => {
    const edit = (body) => app.call('PATCH', `/warehouses/${own.id}`, { as: admin, body: { version: 1, ...body } });

    it('leaves omitted fields unchanged', async () => {
      expect((await edit({ address: 'New Road' })).status).toBe(200);
      expect(await stored('warehouses', own.id)).toMatchObject({ name: 'Central', address: 'New Road', active: true });
    });

    it.each(['active', 'code', '_id', 'createdBy'])('refuses "%s" and saves nothing', async (field) => {
      const before = await stored('warehouses', own.id);
      expect((await edit({ name: 'Renamed', [field]: false })).status).toBe(422);
      expect(await stored('warehouses', own.id)).toEqual(before);
    });
  });
});

describe('warehouses of a user (F038)', () => {
  const unknown = 'f'.repeat(24);
  const newUser = (warehouseIds) =>
    app.call('POST', '/users', { as: admin, body: { name: 'New', email: 'new@example.test', roles: ['SK'], warehouseIds } });
  const off = (warehouse) =>
    app.call('POST', `/warehouses/${warehouse.id}/deactivate`, { as: admin, body: { reason: 'Closed' } });

  it('refuses an unknown or inactive warehouse for a new user', async () => {
    await off(other);
    for (const warehouseIds of [[unknown], [other.id], [own.id, unknown]]) {
      const answer = await newUser(warehouseIds);
      expect([answer.status, answer.error.fieldErrors[0].field]).toEqual([422, 'warehouseIds']);
    }
    expect(await app.users().countDocuments({ email: 'new@example.test' })).toBe(0);
    expect((await newUser([own.id])).status).toBe(201);
  });

  it('refuses to add one on an edit, but keeps one that became inactive', async () => {
    const at = `/users/${manager.id}`;
    const read = async () => (await app.call('GET', at, { as: admin })).data;
    const edit = async (body) => app.call('PATCH', at, { as: admin, body: { version: (await read()).version, ...body } });
    expect((await edit({ warehouseIds: [own.id, unknown] })).status).toBe(422);
    await off(own);
    expect((await edit({ name: 'Renamed', warehouseIds: [own.id] })).status).toBe(200);
    await off(other);
    expect((await edit({ warehouseIds: [own.id, other.id] })).status).toBe(422);
    expect((await read()).warehouseIds).toEqual([own.id]);
  });
});

describe('the user addresses', () => {
  it('give the history to the administrator only', async () => {
    const at = `/users/${manager.id}`;
    const { history } = (await app.call('GET', at, { as: admin })).data;
    expect(history.at(-1)).toMatchObject({ action: 'create', by: 'Test Admin' });
    expect((await app.call('GET', at, { as: auditor })).status).toBe(403);
    expect((await app.call('GET', at)).status).toBe(401);
  });

  describe('an edit changes only what was sent', () => {
    const edit = async (body) => {
      const version = (await app.users().findOne({ email: 'wm@example.test' })).version;
      return app.call('PATCH', `/users/${manager.id}`, { as: admin, body: { version, ...body } });
    };
    const read = () => app.users().findOne({ email: 'wm@example.test' });

    it('leaves omitted fields unchanged', async () => {
      const before = await read();
      expect((await edit({ name: 'Renamed' })).status).toBe(200);
      const after = await read();
      expect(after.name).toBe('Renamed');
      for (const field of ['email', 'roles', 'warehouseIds', 'passwordHash', 'active', 'mustChangePassword']) {
        expect(after[field], field).toEqual(before[field]);
      }
    });

    it('saves a sent empty list', async () => {
      expect((await edit({ warehouseIds: [] })).status).toBe(200);
      expect((await read()).warehouseIds).toEqual([]);
    });

    it.each(['active', 'passwordHash', 'mustChangePassword', '_id', 'createdBy', 'failedLogins'])(
      'refuses "%s" and saves nothing',
      async (field) => {
        const before = await read();
        expect((await edit({ name: 'Renamed', [field]: false })).status).toBe(422);
        expect(await read()).toEqual(before);
      },
    );
  });
});
