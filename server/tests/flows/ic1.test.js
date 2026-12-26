// Checkpoint IC1 (BUILD_PHASES.md, Phase 1). Needs Docker.
//
// The modules have no business code yet. One small test record service stands for each of
// M1 to M4, so this proves the shared foundation: one request, four owners, one
// transaction. It does not test any module.
import { Money } from '@constructflow/shared/src/money.js';
import { Quantity } from '@constructflow/shared/src/quantity.js';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { noPlace, permission } from '../../src/common/auth/access.js';
import { ConflictError } from '../../src/common/errors/errors.js';
import { answer } from '../../src/common/http/answer.js';
import { ADMIN, PASSWORD, startAuthApp } from '../setup/authApp.js';

const permissions = { 'test.receipt.post': ['SK'], 'shared.user.manage': ['AD'], 'shared.audit.read': ['AD'] };

// A record service: it keeps its own record and writes only inside a transaction.
class TestRecords {
  #model;

  constructor(connection, name) {
    this.#model = connection.model(name, new mongoose.Schema({ total: Number }), name);
  }

  prepare() {
    return this.#model.init();
  }

  async add(amount, session) {
    if (!session?.inTransaction()) throw new Error('A record service needs an open transaction.');
    await this.#model.create([{ total: amount }], { session });
  }

  count() {
    return this.#model.countDocuments();
  }

  clear() {
    return this.#model.deleteMany({});
  }
}

let app;
let modules;
let admin;
let keeper;
let failLast = false;

// The action service: one transaction, each owner changes only its own record.
async function postTestReceipt(services, req) {
  const quantity = Quantity.parse(req.body.quantity, { unit: 'BAG', field: 'quantity' });
  const value = Money.fromCents(192_000).times(quantity);
  const id = new mongoose.Types.ObjectId();
  try {
    return await services.repeats.run(req.repeat, { access: () => {} }, async (session) => {
      await modules.procurement.add(quantity.thousandths, session);
      await modules.inventory.add(quantity.thousandths, session);
      await modules.site.add(quantity.thousandths, session);
      await services.audit.write(
        { userId: req.actor.id, action: 'testReceipt.post', recordId: id, requestId: req.id },
        session,
      );
      // The last module, finance.
      if (failLast) throw new ConflictError('BUDGET_EXCEEDED', 'The last module refused.');
      await modules.finance.add(value.cents, session);
      return { id: String(id), quantity: quantity.toText() };
    });
  } catch (error) {
    await services.audit.writeRefused(
      { userId: req.actor.id, action: 'testReceipt.post', recordId: id, reason: error.code, requestId: req.id },
      'FAILED',
    );
    throw error;
  }
}

const extraRoutes = (services) => [
  {
    method: 'post',
    path: '/test-receipts',
    access: permission('test.receipt.post'),
    places: noPlace('A test record.'),
    key: true,
    async handler(req, res) {
      answer(req, res, await postTestReceipt(services, req), 201);
    },
  },
];

beforeAll(async () => {
  app = await startAuthApp({ extraRoutes, permissions });
  modules = Object.fromEntries(
    ['procurement', 'inventory', 'site', 'finance'].map((name) => [
      name,
      new TestRecords(app.connection, `ic1_${name}`),
    ]),
  );
  for (const records of Object.values(modules)) await records.prepare();
}, 300_000);
afterAll(() => app.stop());

beforeEach(async () => {
  failLast = false;
  await app.reset();
  for (const records of Object.values(modules)) await records.clear();
  await app.connection.db.collection('idempotencyKeys').deleteMany({});
  admin = await app.addFirstAdmin();
  keeper = await app.addUser(admin, { email: 'sk@example.test', roles: ['SK'] });
}, 60_000);

const counts = () => Promise.all(Object.values(modules).map((records) => records.count()));
const audits = (result) => app.audits().countDocuments({ action: 'testReceipt.post', result });
const post = (as, key = 'ic1-key-0001') =>
  app.call('POST', '/test-receipts', { as, body: { quantity: '3' }, headers: { 'idempotency-key': key } });

describe('checkpoint IC1', () => {
  it('a user can log in and out, and the old session stops working', async () => {
    const session = await app.login('sk@example.test', PASSWORD);
    expect((await app.call('GET', '/auth/me', { as: session })).status).toBe(200);
    expect((await app.call('POST', '/auth/logout', { as: session })).status).toBe(200);
    expect((await app.call('GET', '/auth/me', { as: session })).status).toBe(401);
  });

  it('a wrong role gets 403 and nothing is saved', async () => {
    const asAdmin = await app.login(ADMIN.email, ADMIN.password);
    const refused = await post(asAdmin);
    expect([refused.status, refused.error.code]).toEqual([403, 'NOT_ALLOWED']);
    expect(await counts()).toEqual([0, 0, 0, 0]);
  });

  it('a deactivated user is logged out', async () => {
    const stillIn = await app.call('GET', '/auth/me', { as: keeper });
    expect(stillIn.status).toBe(200);
    const done = await app.call('POST', `/users/${keeper.id}/deactivate`, {
      as: admin,
      body: { reason: 'Left the company' },
    });
    expect(done.status).toBe(200);
    expect((await app.call('GET', '/auth/me', { as: keeper })).status).toBe(401);
    expect((await post(keeper)).status).toBe(401);
    expect(await counts()).toEqual([0, 0, 0, 0]);
  });

  it('one action goes through all four modules in one transaction, once', async () => {
    const first = await post(keeper);
    expect([first.status, first.data.quantity]).toEqual([201, '3']);
    expect((await post(keeper)).data).toEqual(first.data);
    expect(await counts()).toEqual([1, 1, 1, 1]);
    expect(await audits('SUCCESS')).toBe(1);
  });

  it('a forced error in the last module leaves nothing saved in any of them', async () => {
    failLast = true;
    const failed = await post(keeper);
    expect([failed.status, failed.error.code]).toEqual([409, 'BUDGET_EXCEEDED']);
    expect(await counts()).toEqual([0, 0, 0, 0]);
    expect(await audits('SUCCESS')).toBe(0);
    expect(await audits('FAILED')).toBe(1);
    expect(await app.connection.db.collection('idempotencyKeys').countDocuments()).toBe(0);
  });
});
