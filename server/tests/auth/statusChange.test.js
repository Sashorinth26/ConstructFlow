// F14: the shared part of submit, approve, reject and cancel (D55 S7). Needs Docker.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { noPlace } from '../../src/common/auth/access.js';
import { statusChange } from '../../src/common/auth/statusChange.js';
import { BY_WAREHOUSE, itemModel, TABLE, W1, W2 } from '../helpers/testItems.js';
import { startAuthApp } from '../setup/authApp.js';

const DEFINITION = {
  recordType: 'testItem',
  scope: BY_WAREHOUSE,
  actions: {
    submit: { permission: 'test.item.manage', from: ['DRAFT'], to: 'SUBMITTED', submits: true },
    approve: { permission: 'test.item.approve', from: ['SUBMITTED'], to: 'APPROVED', otherPerson: true, approves: true },
    reject: { permission: 'test.item.approve', from: ['SUBMITTED'], to: 'DRAFT', otherPerson: true, reason: true, rejects: true },
  },
};

let app;
let change;
let keeper;
let manager;
let item;

beforeAll(async () => {
  app = await startAuthApp();
  change = statusChange(app.services, DEFINITION, { table: TABLE });
  await itemModel(app.connection).init();
}, 300_000);
afterAll(() => app.stop());

const person = (user, roles) => ({ id: user.id, roles, projectIds: [], siteIds: [], warehouseIds: [W1] });

beforeEach(async () => {
  await app.reset();
  await itemModel(app.connection).deleteMany({});
  const admin = await app.addFirstAdmin();
  keeper = person(await app.addUser(admin, { email: 'sk@example.test', roles: ['SK'], warehouseIds: [W1] }), ['SK']);
  manager = person(await app.addUser(admin, { email: 'wm@example.test', roles: ['WM'], warehouseIds: [W1] }), ['WM']);
  item = await itemModel(app.connection).create({ name: 'First', warehouseId: W1, createdBy: keeper.id });
}, 60_000);

// What an action service does: one transaction, read the record, then statusChange.
function run(action, actor, extra = {}, after = () => {}) {
  const items = itemModel(app.connection);
  return app.services.transactions.run(async (session) => {
    const record = await items.findById(item._id).session(session).lean();
    const changes = await change.apply({
      action,
      actor,
      record,
      version: record.version,
      requestId: 'test-request',
      session,
      save: (set) => items.updateOne({ _id: record._id }, set, { session }),
      ...extra,
    });
    await after();
    return changes;
  });
}

const saved = () => itemModel(app.connection).findById(item._id).lean();
const entries = () => app.audits().find({ recordType: 'testItem' }).sort({ time: 1 }).toArray();

describe('statusChange', () => {
  it('T-S01: keeps a full copy of each submission, also after an edit and a rejection', async () => {
    await run('submit', keeper);
    await run('reject', manager, { reason: '  Wrong name  ' });
    await itemModel(app.connection).updateOne({ _id: item._id }, { name: 'Second' });
    await run('submit', keeper);
    await run('approve', manager);

    expect(await saved()).toMatchObject({ status: 'APPROVED', submissionCount: 2 });
    expect((await saved()).lastRejection).toMatchObject({ reason: 'Wrong name' });
    const log = await entries();
    expect(log.map((entry) => entry.action)).toEqual([
      'testItem.submit',
      'testItem.reject',
      'testItem.submit',
      'testItem.approve',
    ]);
    const copies = log.filter((entry) => entry.submittedContent);
    expect(copies.map((entry) => [entry.submissionNumber, entry.submittedContent.name])).toEqual([
      [1, 'First'],
      [2, 'Second'],
    ]);
    expect(log[1].reason).toBe('Wrong name');
  });

  it('refuses the person who made or submitted the record, and logs it', async () => {
    const both = person({ id: keeper.id }, ['SK', 'WM']);
    await run('submit', keeper);
    await expect(run('approve', both)).rejects.toMatchObject({ code: 'SAME_PERSON' });
    expect((await saved()).status).toBe('SUBMITTED');
    expect(await entries()).toEqual(
      expect.arrayContaining([expect.objectContaining({ result: 'REFUSED', reason: 'SAME_PERSON' })]),
    );
  });

  it('refuses a role without the permission, and another warehouse', async () => {
    await expect(run('approve', person(keeper, ['AU']))).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await expect(run('submit', { ...keeper, warehouseIds: [W2] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await saved()).status).toBe('DRAFT');
  });

  it('refuses a wrong status without logging it, and a missing reason', async () => {
    await expect(run('approve', manager)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    expect(await entries()).toEqual([]);
    await run('submit', keeper);
    await expect(run('reject', manager, { reason: '   ' })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect((await saved()).status).toBe('SUBMITTED');
  });

  it.each(['submit', 'approve', 'reject'])('%s needs the version the person saw (D112)', async (name) => {
    if (name !== 'submit') await run('submit', keeper);
    const actor = name === 'submit' ? keeper : manager;
    const before = await saved();
    await expect(run(name, actor, { version: before.version - 1, reason: 'x' })).rejects.toMatchObject({
      code: 'OLD_VERSION',
    });
    await expect(run(name, actor, { version: undefined, reason: 'x' })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(await saved()).toEqual(before);
    expect((await entries()).filter((entry) => entry.action === `testItem.${name}`)).toEqual([]);
  });

  it('T-S04: two approvals at the same moment give one approval and one audit entry', async () => {
    await run('submit', keeper);
    const results = await Promise.allSettled([run('approve', manager), run('approve', manager)]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((result) => result.reason).reason.code).toBe('WRONG_STATUS');
    expect((await entries()).filter((entry) => entry.action === 'testItem.approve')).toHaveLength(1);
  });

  it('saves nothing when the rest of the action fails', async () => {
    const fail = () => {
      throw new Error('later step failed');
    };
    await expect(run('submit', keeper, {}, fail)).rejects.toThrow('later step failed');
    expect((await saved()).status).toBe('DRAFT');
    expect(await entries()).toEqual([]);
  });

  it('refuses to work outside a transaction', async () => {
    const record = await saved();
    await expect(change.apply({ action: 'submit', actor: keeper, record })).rejects.toThrow(/transaction/);
  });
});

describe('T-S06: statusChange without a rule does not start', () => {
  const build = (changes) => () => statusChange({}, { ...DEFINITION, ...changes }, { table: TABLE });
  const one = (action) => ({ actions: { submit: action } });

  it.each([
    ['no scope rule', { scope: undefined }, /scope rule/],
    ['places without "of"', { scope: { places: ['warehouse'] } }, /scope rule/],
    ['an unknown kind of place', { scope: { places: ['planet'], of: () => ({}) } }, /scope rule/],
    ['no permission', one({ from: ['DRAFT'], to: 'SUBMITTED' }), /permission/],
    ['an unknown permission', one({ permission: 'no.such', from: ['DRAFT'], to: 'SUBMITTED' }), /permission/],
    ['no statuses', one({ permission: 'test.item.manage' }), /statuses/],
    ['no actions', { actions: {} }, /actions/],
  ])('refuses %s', (_name, changes, message) => {
    expect(build(changes)).toThrow(message);
  });

  it('accepts a record with no place, when it says why', () => {
    expect(build({ scope: noPlace('A test record.') })).not.toThrow();
  });
});

describe('T-S07: the two helpers hold no business logic', () => {
  it.each(['auth/statusChange.js', 'http/crudRoutes.js'])('%s names no stock, cost or payment code', async (file) => {
    const { readFileSync } = await import('node:fs');
    const code = readFileSync(new URL(`../../src/common/${file}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/stock|reserv|cost|matching|budget|payment|modules\//i);
  });
});
