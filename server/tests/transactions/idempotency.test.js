// F12: repeat protection. T-D01, T-D02. Needs Docker.
// The test routes and the "testPosts" record stand for the postings that come later.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { noPlace, permission, PUBLIC } from '../../src/common/auth/access.js';
import { ConflictError, ForbiddenError } from '../../src/common/errors/errors.js';
import { answer } from '../../src/common/http/answer.js';
import { IdempotencyService, requestHash } from '../../src/common/transactions/IdempotencyService.js';
import { startAuthApp } from '../setup/authApp.js';

const HOUR = 60 * 60 * 1000;
const permissions = { 'test.post': ['PO'], 'shared.user.manage': ['AD'], 'shared.audit.read': ['AD'] };
const places = noPlace('test');
// The test records belong to no place.
const open = { access: () => {} };

let t;
let admin;
let user;
let posts;
let control; // what the next action should do

async function post(services, req, session) {
  const [made] = await posts.create([{ name: req.body.name, on: req.params.id }], { session });
  await services.audit.write({ userId: req.actor.id, action: 'test.post', recordId: made._id }, session);
  await control.pause?.();
  if (control.fail) throw new ConflictError('INSUFFICIENT_STOCK', 'Not enough.');
  return { id: String(made._id), name: made.name, ...control.extra };
}

const extraRoutes = (services) => {
  const route = (path, handler, more) => ({
    method: 'post', path, access: permission('test.post'), places, key: true, handler, ...more,
  });
  const create = async (req, res) =>
    answer(req, res, await services.repeats.run(req.repeat, open, (session) => post(services, req, session)), 201);
  return [
    route('/test-posts', create),
    route('/test-posts/:id/post', create),
    route('/test-forgetful', (req, res) => answer(req, res, {})),
  ];
};

beforeAll(async () => {
  t = await startAuthApp({ extraRoutes, permissions });
  posts = t.connection.model('TestPost', new mongoose.Schema({ name: String, on: String }), 'testPosts');
  await posts.init();
}, 300_000);
afterAll(async () => {
  await t?.stop();
});

async function freshUsers() {
  admin = await t.addFirstAdmin();
  user = await t.addUser(admin, { email: 'po@example.test', roles: ['PO'] });
}
beforeEach(async () => {
  control = {};
  await t.reset();
  await posts.deleteMany({});
  await t.connection.db.collection('idempotencyKeys').deleteMany({});
  await freshUsers();
});

const send = (body, { key = 'key-00000001', as = user, path = '/test-posts' } = {}) =>
  t.call('POST', path, { as, body, headers: key === null ? {} : { 'idempotency-key': key } });
const effects = async () => [await posts.countDocuments(), await t.audits().countDocuments({ action: 'test.post' })];
const keys = () => t.connection.db.collection('idempotencyKeys').find().toArray();
const first = (response) => [response.status, response.data];
const bags = { name: 'bags', quantity: '10' };

describe('the same request again', () => {
  it('T-D01: gives the first answer again and has one effect', async () => {
    const one = await send(bags);
    expect(one.status).toBe(201);
    control = { extra: { changed: true } }; // would show if the work ran again
    const two = await send(bags);
    const reordered = await send({ quantity: '10', name: 'bags' });
    expect(first(two)).toEqual(first(one));
    expect(first(reordered)).toEqual(first(one));
    expect(await effects()).toEqual([1, 1]);
  });

  it('T-D02: the same key with other data is refused with KEY_REUSED', async () => {
    await send(bags);
    const other = await send({ name: 'bags', quantity: '11' });
    expect([other.status, other.error.code]).toEqual([409, 'KEY_REUSED']);
    expect(await effects()).toEqual([1, 1]);
  });

  it('ten at the same moment: one effect, the same answer to all', async () => {
    control = { pause: () => new Promise((done) => setTimeout(done, 700)) }; // a slow action
    const all = await Promise.all(Array.from({ length: 10 }, () => send(bags)));
    for (const response of all) expect(first(response)).toEqual(first(all[0]));
    expect(all[0].status).toBe(201);
    expect(await effects()).toEqual([1, 1]);
  });

  it('two at the same moment with other data: one is done, one refused', async () => {
    const both = await Promise.all([send(bags), send({ name: 'sand' })]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await effects()).toEqual([1, 1]);
  });

  it('has one effect also without the waiting line, as with two server processes', async () => {
    const services = [0, 1].map(
      () => new IdempotencyService({ connection: t.connection, transactions: t.services.transactions }),
    );
    const actorNow = async () => ({ id: user.id });
    const repeat = () => ({ userId: user.id, action: 'POST /x', key: 'key-00000002', requestHash: requestHash(bags), actorNow });
    for (let round = 0; round < 5; round += 1) {
      await posts.deleteMany({});
      await t.connection.db.collection('idempotencyKeys').deleteMany({});
      const results = await Promise.all(
        services.map((service) =>
          service.run(repeat(), open, async (session) => {
            const [made] = await posts.create([{ name: 'x' }], { session });
            return { id: String(made._id) };
          }),
        ),
      );
      expect(results[0]).toEqual(results[1]);
      expect(await posts.countDocuments()).toBe(1);
    }
  });
});

describe('what a key belongs to', () => {
  it('one user and one address', async () => {
    const other = await t.addUser(admin, { email: 'po2@example.test', roles: ['PO'] });
    const a = 'a'.repeat(24);
    const b = 'b'.repeat(24);
    await send(bags);
    await send(bags, { as: other });
    await send(bags, { path: `/test-posts/${a}/post` });
    await send(bags, { path: `/test-posts/${b}/post` });
    expect(await posts.countDocuments()).toBe(4);
    await send(bags, { path: `/test-posts/${b}/post/` }); // written differently, same address
    expect(await posts.countDocuments()).toBe(4);
  });

  it('is saved with the user, the address and an end after 24 hours', async () => {
    await send(bags);
    const [saved] = await keys();
    expect(saved).toMatchObject({ action: 'POST /test-posts', key: 'key-00000001', requestHash: expect.any(String) });
    expect(String(saved.userId)).toBe(user.id);
    const left = saved.expiresAt - new Date(saved._id.getTimestamp());
    expect(JSON.parse(saved.savedAnswer)).toMatchObject({ name: 'bags' });
    expect(left).toBeGreaterThan(23 * HOUR);
    const indexes = await t.connection.db.collection('idempotencyKeys').indexes();
    expect(indexes.find((i) => i.key.expiresAt)).toMatchObject({ expireAfterSeconds: 0 });
  });

  it('ends after 24 hours: the same key then does the work again', async () => {
    const services = t.services.repeats;
    const actorNow = async () => ({ id: user.id });
    const repeat = () => ({ userId: user.id, action: 'POST /x', key: 'key-00000003', requestHash: 'h', actorNow });
    let runs = 0;
    const work = async () => ({ runs: (runs += 1) });
    expect(await services.run(repeat(), open, work)).toEqual({ runs: 1 });
    t.clock.advance(24 * HOUR - 1000);
    expect(await services.run(repeat(), open, work)).toEqual({ runs: 1 });
    t.clock.advance(1000);
    expect(await services.run(repeat(), open, work)).toEqual({ runs: 2 });
  });
});

// F046: a request that is already waiting when the access changes.
describe('the access check while requests wait for each other', () => {
  const change = (set) => t.users().updateOne({ _id: new mongoose.Types.ObjectId(user.id) }, { $set: set });

  it.each([
    ['the role is removed', () => change({ roles: ['SK'] }), 403],
    ['the user is deactivated', () => change({ active: false }), 401],
    ['the session ends', () => t.sessions().deleteMany({}), 401],
  ])('refuses the second request when %s', async (_name, take, status) => {
    let entered;
    let release;
    const inside = new Promise((done) => (entered = done));
    control = { pause: () => new Promise((done) => ((release = done), entered())) };
    const first_ = send(bags);
    await inside;
    const second = send(bags);
    await new Promise((done) => setTimeout(done, 500)); // it is past the route's own check
    await take();
    release();
    expect((await first_).status).toBe(201);
    const answer = await second;
    expect([answer.status, answer.data]).toEqual([status, undefined]);
    expect(await effects()).toEqual([1, 1]);
  });

  it('checks an answer that another server process saved', async () => {
    const services = [0, 1].map(
      () => new IdempotencyService({ connection: t.connection, transactions: t.services.transactions }),
    );
    const repeat = () => ({
      userId: user.id, action: 'POST /x', key: 'key-00000005', requestHash: 'h', actorNow: async () => ({ id: user.id }),
    });
    const checked = [];
    const closed = {
      access: () => {
        checked.push(1);
        throw new ForbiddenError('no access');
      },
    };
    const results = await Promise.allSettled(
      services.map((service) =>
        service.run(repeat(), closed, async (session) => {
          await posts.create([{ name: 'x' }], { session });
          await new Promise((done) => setTimeout(done, 200));
          return { ok: true };
        }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.reason).reason.message).toBe('no access');
    expect(checked).toHaveLength(1);
    expect(await posts.countDocuments()).toBe(1);
  });
});

// F046: the two paths that the route's own checks would otherwise hide.
describe('a saved answer, asked for directly', () => {
  const deny = {
    access: () => {
      throw new ForbiddenError('no access');
    },
  };
  const repeat = (requestHash) => ({
    userId: user.id, action: 'POST /x', key: 'key-00000006', requestHash, actorNow: async () => ({ id: user.id }),
  });
  beforeEach(() => t.services.repeats.run(repeat('h'), open, async () => ({ ok: true })));

  it.each(['h', 'other data'])('refuses before anything is told (%s)', async (hash) => {
    await expect(t.services.repeats.run(repeat(hash), deny, async () => ({}))).rejects.toThrow('no access');
  });

  // The transaction fails and the answer of another process is found afterwards.
  it('checks also on the path after a failed transaction', async () => {
    const transactions = {
      run: async () => {
        throw new Error('duplicate key');
      },
    };
    const other = new IdempotencyService({ connection: t.connection, transactions });
    await expect(other.run(repeat('h'), deny, async () => ({}))).rejects.toThrow('no access');
    expect(await other.run(repeat('h'), open, async () => ({}))).toEqual({ ok: true });
  });
});

describe('failures and mistakes', () => {
  it('a failed action saves nothing, so a new try with the same key works', async () => {
    control = { fail: true };
    expect((await send(bags)).error.code).toBe('INSUFFICIENT_STOCK');
    expect(await effects()).toEqual([0, 0]);
    expect(await keys()).toEqual([]);
    control = {};
    expect((await send({ name: 'bags', quantity: '5' })).status).toBe(201);
    expect(await effects()).toEqual([1, 1]);
  });

  it.each([
    ['no key', null],
    ['an empty key', ''],
    ['a short key', 'abc'],
    ['a key with spaces', 'key 00000001'],
    ['a key that is too long', 'k'.repeat(101)],
  ])('refuses %s', async (_label, key) => {
    const response = await send(bags, { key });
    expect([response.status, response.error.code]).toEqual([422, 'INVALID_INPUT']);
    expect(response.error.fieldErrors[0].field).toBe('Idempotency-Key');
    expect(await effects()).toEqual([0, 0]);
  });

  it('never saves a password or token: such an answer stops the action', async () => {
    for (const extra of [{ temporaryPassword: 'hunter2' }, { list: [{ sessionToken: 'hunter2' }] }]) {
      control = { extra };
      expect((await send(bags)).status).toBe(500);
      expect(await effects()).toEqual([0, 0]);
      expect(await keys()).toEqual([]);
    }
  });

  // F046: impossible to forget.
  it.each([
    ['no check', (repeat, work) => [repeat, work]],
    ['an empty check', (repeat, work) => [repeat, {}, work]],
    ['a check that is no function', (repeat, work) => [repeat, { access: true }, work]],
  ])('fails with a clear programming error for %s', async (_name, args) => {
    let ran = false;
    const repeat = { userId: user.id, action: 'POST /x', key: 'key-00000004', requestHash: 'h', actorNow: async () => ({}) };
    const call = t.services.repeats.run(...args(repeat, async () => (ran = true)));
    await expect(call).rejects.toThrow(/needs an access check/);
    expect([ran, await keys()]).toEqual([false, []]);
  });

  it('never saves a cost or price: such an answer stops the action', async () => {
    for (const extra of [{ total: '1', unitCost: '1' }, { lines: [{ expectedPrice: '1' }] }, { valueCents: 1 }]) {
      control = { extra };
      expect((await send(bags)).status).toBe(500);
      expect([await effects(), await keys()]).toEqual([[0, 0], []]);
    }
  });

  it('shows a mistake when a route with a key does not use it', async () => {
    expect((await send(bags, { path: '/test-forgetful' })).status).toBe(500);
  });

  it('does not start a key route that is public or only reads', () => {
    const route = { path: '/x', places, key: true, handler: () => {} };
    for (const bad of [
      { method: 'post', access: PUBLIC },
      { method: 'get', access: permission('shared.audit.read') },
    ]) {
      expect(() => createApp({ routes: [{ ...route, ...bad }] })).toThrow(/key/);
    }
  });
});
