// F14: the shared list, details, create, edit and delete addresses (D55 S7). Needs Docker.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { noPlace } from '../../src/common/auth/access.js';
import { crudRoutes } from '../../src/common/http/crudRoutes.js';
import { startAuthApp } from '../setup/authApp.js';
import { BY_WAREHOUSE, itemModel, itemRoutes, TABLE, W1, W2 } from '../helpers/testItems.js';

let app;
let admin;
let keeper;
let auditor;
let mine;
let other;

beforeAll(async () => {
  app = await startAuthApp({ permissions: TABLE, extraRoutes: (services, connection) => itemRoutes(connection) });
}, 300_000);
afterAll(() => app.stop());

beforeEach(async () => {
  await app.reset();
  const items = itemModel(app.connection);
  await items.deleteMany({});
  [mine, other] = await items.create([
    { name: 'Mine', warehouseId: W1 },
    { name: 'Other', warehouseId: W2 },
  ]);
  admin = await app.addFirstAdmin();
  keeper = await app.addUser(admin, { email: 'sk@example.test', roles: ['SK'], warehouseIds: [W1] });
  auditor = await app.addUser(admin, { email: 'au@example.test', roles: ['AU'] });
}, 60_000);

const count = () => itemModel(app.connection).countDocuments();

describe('crudRoutes', () => {
  it('needs a login, a role with the permission and the CSRF token', async () => {
    expect((await app.call('GET', '/test-items')).status).toBe(401);
    expect((await app.call('GET', '/test-items', { as: admin })).status).toBe(403);
    const body = { name: 'New', warehouseId: W1 };
    expect((await app.call('POST', '/test-items', { as: auditor, body })).status).toBe(403);
    const noToken = await app.call('POST', '/test-items', { as: { ...keeper, csrf: 'wrong' }, body });
    expect(noToken.error.code).toBe('CSRF_FAILED');
    expect(await count()).toBe(2);
  });

  it('lists only the records of the own warehouse, and everything for the auditor', async () => {
    const own = await app.call('GET', '/test-items', { as: keeper });
    expect(own.data.map((item) => item.name)).toEqual(['Mine']);
    const all = await app.call('GET', '/test-items?pageSize=1&sort=name', { as: auditor });
    expect(all.data).toHaveLength(1);
    expect(JSON.parse(all.text).meta).toMatchObject({ total: 2, pageSize: 1 });
    expect((await app.call('GET', '/test-items?warehouseId=x', { as: keeper })).status).toBe(422);
  });

  it('answers 404 for a record of another warehouse, and leaves it alone', async () => {
    const at = `/test-items/${other._id}`;
    expect((await app.call('GET', at, { as: keeper })).status).toBe(404);
    const edit = await app.call('PATCH', at, { as: keeper, body: { version: 1, name: 'Taken' } });
    expect(edit.status).toBe(404);
    expect((await app.call('DELETE', at, { as: keeper, body: { version: 1 } })).status).toBe(404);
    const made = await app.call('POST', '/test-items', { as: keeper, body: { name: 'New', warehouseId: W2 } });
    expect(made.status).toBe(404);
    expect(await count()).toBe(2);
    expect((await itemModel(app.connection).findById(other._id).lean()).name).toBe('Other');
  });

  it('does not let a record be moved to another warehouse', async () => {
    const answer = await app.call('PATCH', `/test-items/${mine._id}`, {
      as: keeper,
      body: { version: 1, warehouseId: W2 },
    });
    expect(answer.status).toBe(404);
    expect(String((await itemModel(app.connection).findById(mine._id).lean()).warehouseId)).toBe(W1);
  });

  it('creates, shows, edits and deletes in the own warehouse', async () => {
    const made = await app.call('POST', '/test-items', { as: keeper, body: { name: 'New', warehouseId: W1 } });
    expect(made.status).toBe(201);
    const at = `/test-items/${made.data._id}`;
    expect((await app.call('GET', at, { as: keeper })).data.name).toBe('New');
    const edited = await app.call('PATCH', at, { as: keeper, body: { version: 1, name: 'Renamed' } });
    expect(edited.data).toMatchObject({ name: 'Renamed', version: 2 });
    expect((await app.call('DELETE', at, { as: keeper, body: { version: 2 } })).status).toBe(200);
    expect(await count()).toBe(2);
  });

  it('refuses input that is wrong, unknown or without a version', async () => {
    const post = (body) => app.call('POST', '/test-items', { as: keeper, body });
    expect((await post({ name: '', warehouseId: W1 })).status).toBe(422);
    expect((await post({ name: 'A', warehouseId: W1, status: 'APPROVED' })).status).toBe(422);
    const edit = await app.call('PATCH', `/test-items/${mine._id}`, { as: keeper, body: { name: 'A' } });
    expect(edit.status).toBe(422);
    expect((await app.call('GET', '/test-items/not-an-id', { as: keeper })).status).toBe(422);
  });
});

describe('an edit changes only the fields that were sent', () => {
  // Both values differ from the defaults (7 and true).
  const stored = { count: 3, flag: false, code: 'A-1' };
  const read = () => itemModel(app.connection).findById(mine._id).lean();
  const edit = (body) => app.call('PATCH', `/test-items/${mine._id}`, { as: keeper, body: { version: 1, ...body } });
  beforeEach(() => itemModel(app.connection).updateOne({ _id: mine._id }, stored));

  it('leaves omitted fields unchanged, also when they differ from the default', async () => {
    expect((await edit({ name: 'Renamed' })).status).toBe(200);
    expect(await read()).toMatchObject({ name: 'Renamed', count: 3, flag: false, code: 'A-1' });
  });

  it('saves a sent false and 0', async () => {
    await itemModel(app.connection).updateOne({ _id: mine._id }, { flag: true });
    expect((await edit({ count: 0, flag: false })).status).toBe(200);
    expect(await read()).toMatchObject({ name: 'Mine', count: 0, flag: false });
  });

  it.each([
    ['status', 'APPROVED'],
    ['createdBy', 'a'.repeat(24)],
    ['code', 'B-2'],
    ['_id', 'b'.repeat(24)],
    ['version2', 9],
  ])('refuses "%s" with 422 and saves nothing, also not the allowed fields', async (field, value) => {
    const before = await read();
    const answer = await edit({ name: 'Renamed', count: 0, [field]: value });
    expect([answer.status, answer.error.code]).toEqual([422, 'INVALID_INPUT']);
    expect(await read()).toEqual(before);
  });
});

describe('T-S06: crudRoutes without a rule does not start', () => {
  const good = {
    path: '/x',
    table: TABLE,
    permissions: { read: 'test.item.read', write: 'test.item.manage' },
    scope: noPlace('A test record with no place.'),
    actions: { list: () => ({}) },
  };
  const build = (changes) => () => crudRoutes({ ...good, ...changes });

  it('starts with both rules', () => {
    expect(build({})()).toHaveLength(1);
  });

  it.each([
    ['no scope rule', { scope: undefined }],
    ['an empty reason', { scope: noPlace(' ') }],
    ['places without "of"', { scope: { places: ['warehouse'], fields: { warehouse: 'w' } } }],
    ['fields for other places', { scope: { ...BY_WAREHOUSE, fields: { site: 'siteId' } } }],
    ['edit without "get"', { scope: BY_WAREHOUSE, actions: { remove: () => {} } }],
  ])('refuses %s', (_name, changes) => {
    expect(build(changes)).toThrow(/crudRoutes \/x/);
  });

  it.each([
    ['no permissions', { permissions: undefined }],
    ['no read permission', { permissions: { write: 'test.item.manage' } }],
    ['an unknown permission', { permissions: { read: 'no.such.permission' } }],
    ['no write permission', { permissions: { read: 'test.item.read' }, actions: { remove: () => {} } }],
  ])('refuses %s', (_name, changes) => {
    expect(build(changes)).toThrow(/permission/);
  });
});
