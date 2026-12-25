// F9: named permissions and the scope check (D76). T-G16 through the API. Needs Docker.
// The test routes stand for the module routes that come later.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { LOGGED_IN, noPlace, permission, PUBLIC } from '../../src/common/auth/access.js';
import { ScopeService } from '../../src/common/auth/ScopeService.js';
import { answer } from '../../src/common/http/answer.js';
import { startAuthApp } from '../setup/authApp.js';

const newId = () => String(new mongoose.Types.ObjectId());
const [W1, W2, S1, S2, S3, P1, P2] = Array.from({ length: 7 }, newId);
// Sites S1 and S2 belong to project P1, site S3 to project P2.
const sitesOfProjects = async (ids) => [...(ids.includes(P1) ? [S1, S2] : []), ...(ids.includes(P2) ? [S3] : [])];

const permissions = {
  'shared.user.manage': ['AD'],
  'shared.audit.read': ['AD', 'AU'],
  'test.issue.read': ['SK', 'WM', 'SE', 'PJ', 'AU'],
  'test.transfer.read': ['SK', 'PO'],
};

let t;
let admin;
let Issue;
let issues;

const extraRoutes = () => [
  {
    method: 'get',
    path: '/test-issues',
    access: permission('test.issue.read'),
    places: ['warehouse', 'site'],
    async handler(req, res) {
      const filter = await req.scope.filter({ warehouse: 'warehouseId', site: 'siteId' });
      answer(req, res, (await Issue.find(filter).sort({ name: 1 })).map((i) => i.name));
    },
  },
  {
    method: 'get',
    path: '/test-issues/:id',
    access: permission('test.issue.read'),
    places: ['warehouse', 'site'],
    async handler(req, res) {
      const issue = await Issue.findById(req.params.id);
      await req.scope.require({ warehouse: issue.warehouseId, site: issue.siteId });
      answer(req, res, issue.name);
    },
  },
  {
    method: 'post',
    path: '/test-transfers',
    access: permission('test.transfer.read'),
    places: ['warehouse'],
    async handler(req, res) {
      await req.scope.require({ warehouse: [req.body.from, req.body.to] });
      answer(req, res, 'ok');
    },
  },
  {
    method: 'get',
    path: '/test-forgetful',
    access: permission('test.issue.read'),
    places: ['warehouse', 'site'],
    async handler(req, res) {
      await req.scope.require({ warehouse: W1 }); // forgets the site
      answer(req, res, 'ok');
    },
  },
];

beforeAll(async () => {
  t = await startAuthApp({ extraRoutes, permissions, sitesOfProjects });
  Issue = t.connection.model('TestIssue', new mongoose.Schema({ name: String, warehouseId: mongoose.ObjectId, siteId: mongoose.ObjectId }));
}, 300_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);
beforeEach(async () => {
  await t.reset();
  await Issue.deleteMany({});
  const made = await Issue.create(
    [
      ['w1-s1', W1, S1],
      ['w1-s3', W1, S3],
      ['w2-s1', W2, S1],
      ['w2-s2', W2, S2],
    ].map(([name, warehouseId, siteId]) => ({ name, warehouseId, siteId })),
  );
  issues = Object.fromEntries(made.map((i) => [i.name, String(i._id)]));
  admin = await t.addFirstAdmin();
}, 60_000);

let next = 0;
const userWith = (roles, places) => t.addUser(admin, { email: `u${(next += 1)}@example.test`, roles, ...places });

// What the user sees in the list, and that opening each record agrees with it.
async function seen(user) {
  const list = await t.call('GET', '/test-issues', { as: user });
  expect(list.status).toBe(200);
  for (const [name, id] of Object.entries(issues)) {
    const one = await t.call('GET', `/test-issues/${id}`, { as: user });
    expect([name, one.status]).toEqual([name, list.data.includes(name) ? 200 : 404]);
  }
  return list.data;
}

describe('a route must say who may call it and name its places', () => {
  const route = { method: 'get', path: '/x', handler: () => {} };
  const good = { access: PUBLIC, places: noPlace('test') };

  it.each([
    ['no access', { access: undefined }, /who may call it/],
    ['a made-up access', { access: { kind: 'public' } }, /who may call it/],
    ['an unknown permission', { access: permission('no.such.permission') }, /unknown permission/],
    ['no places', { places: undefined }, /places/],
    ['an empty list of places', { places: [] }, /places/],
    ['an unknown kind of place', { places: ['site', 'planet'] }, /places/],
    ['a kind twice', { places: ['site', 'site'] }, /places/],
    ['no reason for having none', { places: noPlace(' ') }, /places/],
  ])('does not start with %s', (_label, change, message) => {
    expect(() => createApp({ routes: [{ ...route, ...good, ...change }] })).toThrow(message);
  });

  it('does not start when a login is needed and there is none', () => {
    expect(() => createApp({ routes: [{ ...route, ...good, access: LOGGED_IN }] })).toThrow(/no sessions/);
  });

  it('starts with the real routes', () => {
    expect(() => createApp({ ...t.services, routes: t.services.routes, appOrigin: 'x' })).not.toThrow();
  });

  it('fails a request whose code does not check every named place', async () => {
    const answerTo = await t.call('GET', '/test-forgetful', { as: await userWith(['AU']) });
    expect(answerTo.status).toBe(500);
  });
});

describe('the permission check', () => {
  it('answers 401 without a login and 403 with the wrong role, and logs the refusal', async () => {
    expect((await t.call('GET', '/users')).status).toBe(401);
    const po = await userWith(['PO']);
    for (const path of ['/users', '/audit-logs', '/test-issues', `/test-issues/${issues['w1-s1']}`]) {
      const refused = await t.call('GET', path, { as: po });
      expect([path, refused.status, refused.error.code]).toEqual([path, 403, 'NOT_ALLOWED']);
    }
    expect(await t.audits().countDocuments({ reason: 'NOT_ALLOWED', result: 'REFUSED' })).toBe(4);
  }, 30_000);

  it('reads roles, places and active state again for every request', async () => {
    const user = await userWith(['SK'], { warehouseIds: [W1] });
    const change = (set) => t.users().updateOne({ _id: new mongoose.Types.ObjectId(user.id) }, { $set: set });
    expect(await seen(user)).toEqual(['w1-s1', 'w1-s3']);
    await change({ warehouseIds: [new mongoose.Types.ObjectId(W2)] });
    expect(await seen(user)).toEqual(['w2-s1', 'w2-s2']);
    await change({ roles: ['PO'] });
    expect((await t.call('GET', '/test-issues', { as: user })).status).toBe(403);
    await change({ active: false });
    expect((await t.call('GET', '/test-issues', { as: user })).status).toBe(401);
  }, 30_000);
});

describe('the scope check (D76)', () => {
  it.each([
    ['a storekeeper: by warehouse only', ['SK'], { warehouseIds: [W1] }, ['w1-s1', 'w1-s3']],
    ['a warehouse manager with two', ['WM'], { warehouseIds: [W1, W2] }, ['w1-s1', 'w1-s3', 'w2-s1', 'w2-s2']],
    ['a site engineer: by site, from any warehouse', ['SE'], { siteIds: [S1] }, ['w1-s1', 'w2-s1']],
    ['a project manager: all sites of the project', ['PJ'], { projectIds: [P1] }, ['w1-s1', 'w2-s1', 'w2-s2']],
    ['an auditor: everything', ['AU'], {}, ['w1-s1', 'w1-s3', 'w2-s1', 'w2-s2']],
    ['a storekeeper with no warehouse: nothing', ['SK'], {}, []],
    ['a site engineer with no site: nothing', ['SE'], { warehouseIds: [W1] }, []],
    ['a project manager with no project: nothing', ['PJ'], { siteIds: [S1] }, []],
  ])('%s', async (_label, roles, places, expected) => {
    expect(await seen(await userWith(roles, places))).toEqual(expected);
  }, 30_000);

  it('checks each role with its own places and adds up only what each role sees', async () => {
    // As storekeeper W1, as site engineer S2. Never "W1 or any site", never "both at once".
    const both = await userWith(['SK', 'SE'], { warehouseIds: [W1], siteIds: [S2] });
    expect(await seen(both)).toEqual(['w1-s1', 'w1-s3', 'w2-s2']);
  }, 30_000);

  it('does not give one permission the wider scope of another role', async () => {
    // Procurement officers see every warehouse, but cannot read issues here.
    const user = await userWith(['SK', 'PO'], { warehouseIds: [W1] });
    expect(await seen(user)).toEqual(['w1-s1', 'w1-s3']);
    const transfer = await t.call('POST', '/test-transfers', { as: user, body: { from: W1, to: W2 } });
    expect(transfer.status).toBe(200); // PO has THIS permission, so here PO's scope counts
  }, 30_000);

  it('needs every warehouse of a record with two', async () => {
    const user = await userWith(['SK'], { warehouseIds: [W1] });
    const send = (from, to) => t.call('POST', '/test-transfers', { as: user, body: { from, to } });
    expect((await send(W1, W1)).status).toBe(200);
    expect((await send(W1, W2)).status).toBe(404);
    expect((await send(W2, W1)).status).toBe(404);
  }, 30_000);

  it('gives a project manager no site record while the sites of a project are unknown', async () => {
    const scope = new ScopeService();
    const user = { actingRoles: ['PJ'], projectIds: [P1] };
    await expect(scope.requireSite(user, S1)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(scope.requireProject(user, P1)).resolves.toBeUndefined();
    await expect(scope.requireProject(user, P2)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses to guess: no acting role or a missing place is a programming error', async () => {
    const scope = new ScopeService();
    await expect(scope.requireSite({ roles: ['AU'] }, S1)).rejects.toThrow(/route with a permission/);
    await expect(scope.require({ actingRoles: ['AU'] }, {})).rejects.toThrow(/needs the places/);
    await expect(scope.requireSite({ actingRoles: ['AU'] }, undefined)).rejects.toThrow(/needs the places/);
  });
});

describe('user management through the API', () => {
  const version = async (id) => (await t.call('GET', `/users/${id}`, { as: admin })).data.version;

  it('creates, edits, resets, deactivates and activates', async () => {
    const made = await t.call('POST', '/users', {
      as: admin,
      body: { name: 'Nimal', email: 'nimal@example.test', roles: ['PO'] },
    });
    expect(made.status).toBe(201);
    const { id } = made.data.user;
    expect(made.data.temporaryPassword).toBeTruthy();
    const edit = await t.call('PATCH', `/users/${id}`, { as: admin, body: { version: await version(id), roles: ['PM'] } });
    expect(edit.data.roles).toEqual(['PM']);
    expect((await t.call('POST', `/users/${id}/reset-password`, { as: admin })).data.temporaryPassword).toBeTruthy();
    expect((await t.call('POST', `/users/${id}/deactivate`, { as: admin, body: { reason: 'left' } })).data.active).toBe(false);
    expect((await t.call('POST', `/users/${id}/activate`, { as: admin })).data.active).toBe(true);
    const list = await t.call('GET', '/users?search=nimal&active=true', { as: admin });
    expect(list.data.map((u) => u.email)).toEqual(['nimal@example.test']);
    const log = await t.call('GET', `/audit-logs?recordId=${id}&pageSize=2`, { as: admin });
    expect(log.data).toHaveLength(2);
    expect(log.data[0].action).toBe('user.activate');
  });

  it.each([
    ['an unknown filter', 'GET', '/users?password=x', undefined],
    ['a page that is too large', 'GET', '/users?pageSize=101', undefined],
    ['a sort by password hash', 'GET', '/users?sort=passwordHash', undefined],
    ['a field the client may not set', 'POST', '/users', { name: 'X', email: 'x@example.test', roles: ['PO'], active: false }],
  ])('refuses %s', async (_label, method, path, body) => {
    expect((await t.call(method, path, { as: admin, body })).status).toBe(422);
  });

  it('T-G16: direct calls cannot break the rules, nothing changes and each is logged', async () => {
    const state = () => t.users().find({}, { projection: { name: 1, roles: 1, active: 1, siteIds: 1 } }).toArray();
    const before = await state();
    const v = await version(admin.id);
    const attempts = [
      [403, 'PATCH', `/users/${admin.id}`, { version: v, roles: ['FM'] }],
      [403, 'PATCH', `/users/${admin.id}`, { version: v, siteIds: [S1] }],
      [403, 'POST', `/users/${admin.id}/deactivate`, { reason: 'me' }],
      [422, 'POST', '/users', { name: 'X', email: 'x@example.test', roles: ['AD', 'FM'] }],
    ];
    for (const [status, method, path, body] of attempts) {
      expect((await t.call(method, path, { as: admin, body })).status).toBe(status);
    }
    expect(await state()).toEqual(before);
    expect(await t.audits().countDocuments({ result: 'REFUSED' })).toBe(attempts.length);
  });
});
