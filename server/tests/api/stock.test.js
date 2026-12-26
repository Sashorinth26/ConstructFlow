// Opening stock, levels, movements and the value report. Needs Docker.
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { CostingService } from '../../src/modules/finance/index.js';
import { ADMIN, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
let central; // warehouse of the manager
let north;
let cement; // 0 decimals
let sand; // 2 decimals

beforeAll(async () => {
  app = await startAuthApp();
}, 300_000);
afterAll(() => app.stop());

const send = (method, path, as, body, headers) => app.call(method, path, { as, body, headers });
const must = async (status, method, path, as, body, headers) => {
  const answer = await send(method, path, as, body, headers);
  if (answer.status !== status) throw new Error(`${method} ${path}: ${answer.text}`);
  return answer.data;
};
let keys = 0;
const newKey = () => `test-key-${(keys += 1)}-abcdef`;
const open = (body, { as = users.WM, key = newKey() } = {}) =>
  send('POST', '/opening-stock', as, body, { 'idempotency-key': key });
const opening = (more) => ({ warehouseId: central.id, materialId: cement.id, quantity: '80', unitCost: '1900.00', ...more });
const reverse = (movementId, { as = users.WM2, reason = 'Typed wrongly', key = newKey() } = {}) =>
  send('POST', `/opening-stock/${movementId}/reverse`, as, { reason }, { 'idempotency-key': key });
const db = (name) => app.connection.db.collection(name);
const all = (name) => db(name).find().sort({ _id: 1 }).toArray();
const balanceOf = async (body = opening()) =>
  db('stockBalances').findOne({
    warehouseId: new mongoose.Types.ObjectId(body.warehouseId),
    materialId: new mongoose.Types.ObjectId(body.materialId),
  });
// Everything a posting writes.
const written = async () => ({
  balances: await db('stockBalances').countDocuments(),
  movements: await db('stockMovements').countDocuments(),
  entries: await db('costEntries').countDocuments(),
  values: await db('materialCostBalances').countDocuments(),
  audit: await app.audits().countDocuments({ action: 'stockBalance.opening', result: 'SUCCESS' }),
});
const NOTHING = { balances: 0, movements: 0, entries: 0, values: 0, audit: 0 };
const ONE = { balances: 1, movements: 1, entries: 1, values: 1, audit: 1 };

// The quantity of every balance is the sum of its movements, and finance holds the same.
async function consistent() {
  const movements = await all('stockMovements');
  for (const balance of await all('stockBalances')) {
    const sum = movements
      .filter((m) => String(m.stockBalanceId) === String(balance._id))
      .reduce((total, m) => total + m.signedQuantity, 0);
    expect(sum).toBe(balance.onHandQuantity);
    const value = await db('materialCostBalances').findOne({
      locationId: balance.warehouseId,
      materialId: balance.materialId,
    });
    expect(value?.quantity ?? 0).toBe(balance.onHandQuantity);
    expect((value?.valueCents ?? 0) === 0).toBe(balance.onHandQuantity === 0);
  }
}

// People and warehouses are made once: each needs several password hashes.
beforeAll(async () => {
  await app.reset();
  admin = await app.addFirstAdmin();
  central = await must(201, 'POST', '/warehouses', admin, { name: 'Central', address: 'Harbour Road' });
  north = await must(201, 'POST', '/warehouses', admin, { name: 'North', address: 'Hill Street' });
  const user = async (key, roles, places) => {
    users[key] = await app.addUser(admin, { email: `${key.toLowerCase()}@example.test`, roles, ...places });
  };
  await user('WM', ['WM'], { warehouseIds: [central.id] });
  await user('WM2', ['WM'], { warehouseIds: [central.id] });
  await user('OTHER', ['WM'], { warehouseIds: [north.id] });
  await user('SK', ['SK'], { warehouseIds: [central.id] });
  for (const role of ['PO', 'PM', 'SE', 'FO', 'FM', 'AU']) await user(role, [role]);
  // A project manager sees something only with a project (D76).
  await user('PJ', ['PJ'], { projectIds: ['c'.repeat(24)] });
}, 300_000);

// Every test starts with no material and no stock.
beforeEach(async () => {
  const clear = ['materials', 'stockBalances', 'stockMovements', 'costEntries', 'materialCostBalances', 'idempotencyKeys', 'auditLogs'];
  for (const name of clear) await db(name).deleteMany({});
  await db('counters').deleteMany({ name: { $ne: 'WH' } });
  await db('warehouses').deleteMany({ name: /^Race / });
  await db('warehouses').updateMany({}, { $set: { active: true } });
  cement = await must(201, 'POST', '/materials', users.WM, { name: 'Cement', category: 'CEMENT_CONCRETE', unit: 'BAG', decimals: 0 });
  sand = await must(201, 'POST', '/materials', users.WM, { name: 'Sand', category: 'AGGREGATES', unit: 'M3', decimals: 2 });
}, 60_000);

const ADDRESSES = () => [
  ['GET', '/stock-balances'],
  ['GET', `/stock-balances/${'a'.repeat(24)}`],
  ['PUT', '/stock-balances/settings'],
  ['GET', '/stock-movements'],
  ['POST', '/opening-stock'],
  ['POST', `/opening-stock/${'a'.repeat(24)}/reverse`],
  ['GET', '/reports/finance/stock-value'],
];

describe('who may do what', () => {
  it('refuses every address without a login', async () => {
    for (const [method, path] of ADDRESSES()) expect((await send(method, path)).status, `${method} ${path}`).toBe(401);
  });

  it('lets only a warehouse manager post, set levels or reverse', async () => {
    for (const key of ['SK', 'PO', 'PM', 'SE', 'PJ', 'FO', 'FM', 'AU', 'AD']) {
      const as = key === 'AD' ? admin : users[key];
      expect((await open(opening(), { as })).status, `${key} opening`).toBe(403);
      const levels = { warehouseId: central.id, materialId: cement.id, reorderLevel: '1', targetLevel: '2', version: 0 };
      expect((await send('PUT', '/stock-balances/settings', as, levels)).status, `${key} levels`).toBe(403);
      expect((await reverse('a'.repeat(24), { as })).status, `${key} reverse`).toBe(403);
    }
    expect(await written()).toEqual(NOTHING);
  });

  it('keeps a warehouse manager and a storekeeper to their own warehouse', async () => {
    const made = (await open(opening())).data;
    await open(opening({ warehouseId: north.id }), { as: users.OTHER });
    const movement = await db('stockMovements').findOne({ quantityAfter: 80_000 });
    for (const as of [users.OTHER]) {
      expect((await send('GET', `/stock-balances/${made.id}`, as)).status).toBe(404);
      expect((await open(opening({ materialId: sand.id }), { as })).status).toBe(404);
      expect((await reverse(String(movement._id), { as })).status).toBe(404);
    }
    const names = async (as, path) => (await must(200, 'GET', path, as)).map((row) => row.warehouse.name);
    expect(await names(users.SK, '/stock-balances')).toEqual(['Central']);
    expect(await names(users.SK, '/stock-movements')).toEqual(['Central']);
    expect(await names(users.SK, `/stock-balances?warehouseId=${north.id}`)).toEqual([]);
    expect(await names(users.FM, '/stock-balances')).toEqual(['Central', 'North']);
  });
});

describe('posting opening stock', () => {
  it('saves quantity, movement, cost and audit together', async () => {
    const answer = await open(opening());
    expect(answer.status, answer.text).toBe(201);
    expect(answer.data).toEqual({ id: expect.any(String), quantity: '80', onHand: '80' });
    expect(await written()).toEqual(ONE);
    expect(await balanceOf()).toMatchObject({ onHandQuantity: 80_000, reservedQuantity: 0 });
    expect((await all('costEntries'))[0]).toMatchObject({
      type: 'OPENING_STOCK', quantity: 80_000, valueCents: 80 * 190_000, sourceType: 'OPENING_STOCK',
    });
    expect((await all('materialCostBalances'))[0]).toMatchObject({ quantity: 80_000, valueCents: 15_200_000 });
    await consistent();
    const row = (await must(200, 'GET', '/stock-balances', users.WM))[0];
    expect(row).toMatchObject({ onHand: '80', reserved: '0', available: '80', reorderLevel: '0' });
    const [moved] = await must(200, 'GET', '/stock-movements', users.WM);
    expect(moved).toMatchObject({ type: 'OPENING', quantity: '80', quantityAfter: '80' });
  });

  it('rounds a value to whole cents once, from the whole quantity', async () => {
    const body = opening({ materialId: sand.id, quantity: '0.33', unitCost: '100.05' });
    expect((await open(body)).status).toBe(201);
    expect((await all('materialCostBalances'))[0].valueCents).toBe(3302);
  });

  it.each([
    ['quantity', '0'], ['quantity', '-5'], ['quantity', '1.5'], ['quantity', '1e3'], ['quantity', ''],
    ['unitCost', '0'], ['unitCost', '-1'], ['unitCost', '1.005'], ['unitCost', 'abc'], ['unitCost', '10000000.01'],
  ])('refuses %s "%s" and saves nothing', async (field, value) => {
    const answer = await open(opening({ [field]: value }));
    expect([answer.status, answer.error.fieldErrors[0].field]).toEqual([422, field]);
    expect(await written()).toEqual(NOTHING);
  });

  it('refuses too many decimals for the material, and fields that are not asked for', async () => {
    expect((await open(opening({ materialId: sand.id, quantity: '1.005' }))).status).toBe(422);
    expect((await open({ ...opening(), valueCents: 1 })).status).toBe(422);
    expect((await open(opening({ quantity: 80 }))).status).toBe(422);
    expect((await send('POST', '/opening-stock', users.WM, opening())).status).toBe(422); // no key
    expect(await written()).toEqual(NOTHING);
  });

  it('refuses an inactive material and an inactive warehouse', async () => {
    await must(200, 'POST', `/materials/${cement.id}/deactivate`, users.WM, { reason: 'x' });
    expect((await open(opening())).error.code).toBe('WRONG_STATUS');
    await must(200, 'POST', `/warehouses/${north.id}/deactivate`, admin, { reason: 'x' });
    expect((await open(opening({ warehouseId: north.id, materialId: sand.id }), { as: users.OTHER })).error.code).toBe(
      'WRONG_STATUS',
    );
    expect(await written()).toEqual(NOTHING);
  });

  it('gives the first answer again for the same key, with one effect', async () => {
    const key = newKey();
    const first = await open(opening(), { key });
    const again = await open(opening(), { key });
    expect([again.status, again.data]).toEqual([201, first.data]);
    expect((await open(opening({ quantity: '81' }), { key })).error.code).toBe('KEY_REUSED');
    expect((await open(opening())).error.code).toBe('DUPLICATE_NUMBER');
    expect(await written()).toEqual(ONE);
  });

  it('posts exactly once when clicked twice or sent at the same moment', async () => {
    for (const material of [cement, sand]) {
      const key = newKey();
      const same = opening({ materialId: material.id, quantity: '7' });
      const doubleClick = await Promise.all([open(same, { key }), open(same, { key })]);
      expect(doubleClick.map((a) => a.status), doubleClick[1].text).toEqual([201, 201]);
      expect(doubleClick[0].data).toEqual(doubleClick[1].data);
    }
    const two = opening({ warehouseId: north.id });
    const both = await Promise.all([open(two, { as: users.OTHER }), open(two, { as: users.OTHER })]);
    expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([201, 409]);
    expect(await written()).toEqual({ balances: 3, movements: 3, entries: 3, values: 3, audit: 3 });
    await consistent();
  });

  it('saves nothing anywhere when costing fails', async () => {
    const original = CostingService.prototype.record;
    CostingService.prototype.record = async function failing(event, session) {
      await original.call(this, event, session); // writes first, then fails
      throw new Error('costing is broken');
    };
    try {
      const key = newKey();
      expect((await open(opening(), { key })).status).toBe(500);
      expect(await written()).toEqual(NOTHING);
      expect(await db('idempotencyKeys').countDocuments()).toBe(0);
      const material = await db('materials').findOne({ _id: new mongoose.Types.ObjectId(cement.id) });
      expect(material.firstUsedAt).toBeUndefined();
    } finally {
      CostingService.prototype.record = original;
    }
  });
});

describe('one transaction', () => {
  it('keeps no quantity and no value when a later step fails', async () => {
    const original = AuditService.prototype.write;
    AuditService.prototype.write = async function failing(entry, session) {
      if (entry.action === 'stockBalance.opening') throw new Error('audit is broken');
      return original.call(this, entry, session);
    };
    try {
      expect((await open(opening())).status).toBe(500);
      expect(await written()).toEqual(NOTHING);
    } finally {
      AuditService.prototype.write = original;
    }
  });
});

describe('reversing a wrong opening stock (D101)', () => {
  let movement;
  beforeEach(async () => {
    await open(opening());
    movement = String((await all('stockMovements'))[0]._id);
  });

  it('takes quantity and value back, keeps both records, and allows a new opening', async () => {
    const answer = await reverse(movement);
    expect(answer.status, answer.text).toBe(200);
    expect(answer.data.onHand).toBe('0');
    await consistent();
    const [first, second] = await all('stockMovements');
    expect([first.active, String(first.reversedById)]).toEqual([false, String(second._id)]);
    expect([second.type, second.signedQuantity, String(second.reversesId)]).toEqual([
      'OPENING_REVERSAL', -80_000, movement,
    ]);
    const [, reversal] = await all('costEntries');
    expect(reversal).toMatchObject({ type: 'OPENING_REVERSAL', valueCents: 15_200_000 });
    expect((await reverse(movement)).error.code).toBe('ALREADY_REVERSED');
    expect((await open(opening({ quantity: '70' }))).status).toBe(201);
    await consistent();
  });

  it('needs another person, a reason and nothing else depending on it', async () => {
    expect((await reverse(movement, { as: users.WM })).error.code).toBe('SAME_PERSON');
    expect((await reverse(movement, { reason: ' ' })).status).toBe(422);
    await db('stockBalances').updateOne({}, { $set: { reservedQuantity: 1000 } });
    expect((await reverse(movement)).error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect(await db('stockMovements').countDocuments()).toBe(1);
    expect((await all('materialCostBalances'))[0].quantity).toBe(80_000);
  });

  it('stays correct when posted, reversed, posted, reversed and posted again', async () => {
    // beforeEach posted the first one: 80 bags at 1,900.00.
    const check = async (quantity, valueCents, movements, entries) => {
      expect((await balanceOf()).onHandQuantity).toBe(quantity);
      expect((await all('materialCostBalances'))[0]).toMatchObject({ quantity, valueCents });
      expect((await all('stockMovements')).map((m) => [m.type, m.signedQuantity, m.quantityAfter, m.active])).toEqual(movements);
      expect((await all('costEntries')).map((e) => [e.type, e.quantity, e.valueCents])).toEqual(entries);
      await consistent();
    };
    const active = async () => String((await db('stockMovements').findOne({ active: true }))._id);
    const moved = [['OPENING', 80_000, 80_000, true]];
    const costed = [['OPENING_STOCK', 80_000, 15_200_000]];
    await check(80_000, 15_200_000, moved, costed);

    expect((await reverse(movement)).status).toBe(200);
    moved[0][3] = false;
    moved.push(['OPENING_REVERSAL', -80_000, 0, false]);
    costed.push(['OPENING_REVERSAL', 80_000, 15_200_000]);
    await check(0, 0, moved, costed);

    expect((await open(opening({ quantity: '70', unitCost: '2000.00' }))).status).toBe(201);
    moved.push(['OPENING', 70_000, 70_000, true]);
    costed.push(['OPENING_STOCK', 70_000, 14_000_000]);
    await check(70_000, 14_000_000, moved, costed);

    expect((await reverse(await active())).status).toBe(200);
    moved[2][3] = false;
    moved.push(['OPENING_REVERSAL', -70_000, 0, false]);
    costed.push(['OPENING_REVERSAL', 70_000, 14_000_000]);
    await check(0, 0, moved, costed);

    expect((await open(opening({ quantity: '65', unitCost: '1850.50' }))).status).toBe(201);
    moved.push(['OPENING', 65_000, 65_000, true]);
    costed.push(['OPENING_STOCK', 65_000, 12_028_250]);
    await check(65_000, 12_028_250, moved, costed);
    expect((await db('stockMovements').countDocuments({ active: true }))).toBe(1);
  });

  it('counts once when two reverse at the same moment', async () => {
    const both = await Promise.all([reverse(movement), reverse(movement)]);
    expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([200, 409]);
    expect(await db('stockMovements').countDocuments()).toBe(2);
    await consistent();
  });

  it('frees the warehouse: it can be deactivated once it holds nothing', async () => {
    const off = await send('POST', `/warehouses/${central.id}/deactivate`, admin, { reason: 'x' });
    expect(off.error.code).toBe('HAS_DEPENDENT_RECORDS');
    await reverse(movement);
    expect((await send('POST', `/warehouses/${central.id}/deactivate`, admin, { reason: 'x' })).status).toBe(200);
  });
});

describe('a warehouse that holds stock (F054)', () => {
  // The posting is held open after it has taken its warehouse, and the deactivation is sent
  // into that gap. So the two overlap every time, not only by luck.
  it('is never both posted to and deactivated at the same moment', async () => {
    const original = CostingService.prototype.record;
    let off;
    CostingService.prototype.record = async function held(event, session) {
      off ??= send('POST', `/warehouses/${central.id}/deactivate`, admin, { reason: 'x' });
      await Promise.race([off, new Promise((done) => setTimeout(done, 1500))]);
      return original.call(this, event, session);
    };
    try {
      const posted = await open(opening());
      const answer = await off;
      const saved = await db('warehouses').findOne({ _id: new mongoose.Types.ObjectId(central.id) });
      const stock = await db('stockBalances').countDocuments({ warehouseId: saved._id, onHandQuantity: { $gt: 0 } });
      expect(saved.active || stock === 0, `${posted.text} ${answer.text}`).toBe(true);
      expect([posted.status, answer.status]).not.toEqual([201, 200]);
    } finally {
      CostingService.prototype.record = original;
    }
  });
});

describe('the first use of a material locks unit and decimals (F055)', () => {
  const edit = (material, more) => send('PATCH', `/materials/${material.id}`, users.WM, { version: material.version, ...more });

  it('refuses a change of unit after opening stock', async () => {
    await open(opening());
    expect((await edit(cement, { unit: 'NOS' })).error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect((await edit(cement, { name: 'Cement 43' })).status).toBe(200);
  });

  it('also when the edit and the posting happen at the same moment', async () => {
    for (let round = 0; round < 6; round += 1) {
      const material = await must(201, 'POST', '/materials', users.WM, {
        name: `Race ${round}`, category: 'OTHER', unit: 'KG', decimals: 3,
      });
      const [posted, edited] = await Promise.all([
        open(opening({ materialId: material.id, quantity: '1.234' })),
        edit(material, { decimals: 0 }),
      ]);
      const saved = await db('materials').findOne({ _id: new mongoose.Types.ObjectId(material.id) });
      const stock = await db('stockBalances').findOne({ materialId: saved._id });
      // Either the edit came first (and 1.234 was refused), or the posting did.
      if (stock) expect(saved.decimals, `${posted.text} ${edited.text}`).toBe(3);
      expect([posted.status === 201, edited.status === 200]).not.toEqual([true, true]);
    }
  });
});

describe('levels (D106)', () => {
  const set = (more, as = users.WM) =>
    send('PUT', '/stock-balances/settings', as, {
      warehouseId: central.id, materialId: sand.id, reorderLevel: '10', targetLevel: '40.50', version: 0, ...more,
    });

  it('may be set before any stock, locks the unit, and then allows the opening', async () => {
    expect((await set()).data).toMatchObject({ reorderLevel: '10.00', targetLevel: '40.50', version: 1 });
    const locked = await send('PATCH', `/materials/${sand.id}`, users.WM, { version: sand.version, unit: 'KG' });
    expect(locked.error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect((await open(opening({ materialId: sand.id, quantity: '5' }))).status).toBe(201);
    expect(await db('stockBalances').countDocuments()).toBe(1);
    await consistent();
  });

  it.each([
    [{ targetLevel: '9' }, 422, 'INVALID_INPUT'],
    [{ reorderLevel: '-1' }, 422, 'INVALID_INPUT'],
    [{ reorderLevel: '1.005' }, 422, 'INVALID_INPUT'],
    [{ version: 3 }, 409, 'OLD_VERSION'],
    [{ onHandQuantity: 5 }, 422, 'INVALID_INPUT'],
  ])('refuses %j', async (wrong, status, code) => {
    const answer = await set(wrong);
    expect([answer.status, answer.error.code]).toEqual([status, code]);
    expect(await db('stockBalances').countDocuments()).toBe(0);
  });

  it('accepts 0 as none, and tells the second of two editors', async () => {
    expect((await set({ reorderLevel: '10', targetLevel: '0' })).status).toBe(200);
    const both = await Promise.all([set({ version: 1, targetLevel: '50' }), set({ version: 1, targetLevel: '60' })]);
    expect(both.map((a) => a.status).sort()).toEqual([200, 409]);
  });

  it('are refused for an inactive material', async () => {
    await must(200, 'POST', `/materials/${sand.id}/deactivate`, users.WM, { reason: 'x' });
    expect((await set()).error.code).toBe('WRONG_STATUS');
  });
});

// Cost security (D103, D104, D105). Numbers that cannot appear by chance: any of them in a
// raw answer means a cost or value got out.
describe('nobody without finance.cost.read gets a cost or value', () => {
  const COST = '9137264.53';
  // "unitCost" alone is the name of an input, which a refusal may mention.
  const SECRETS = ['9137264', '913726453', '63960851', '6396085171', 'unitCostCents', 'valueCents', 'averageCost', 'totalValue'];
  const clean = (answer, where) => {
    for (const secret of SECRETS) expect(answer.text, `${where} shows ${secret}`).not.toContain(secret);
  };
  const WITHOUT = ['AD', 'PO', 'PM', 'SK', 'WM', 'WM2', 'SE'];
  const WITH = ['PJ', 'FO', 'FM', 'AU'];
  let made;
  let key;
  let posted;

  beforeEach(async () => {
    key = newKey();
    posted = await open(opening({ quantity: '7', unitCost: COST }), { key });
    expect(posted.status, posted.text).toBe(201);
    made = posted.data;
  });

  const reads = () => [
    '/stock-balances',
    `/stock-balances/${made.id}`,
    '/stock-movements',
    '/materials',
    `/materials/${cement.id}`,
    '/warehouses',
    `/warehouses/${central.id}`,
    '/audit-logs?pageSize=100',
    `/users/${users.WM.id}`,
    '/reports/finance/stock-value',
  ];

  it.each(WITHOUT)('%s: on no address that answers, allowed or not', async (role) => {
    const as = role === 'AD' ? await app.login(ADMIN.email, ADMIN.password) : users[role];
    for (const path of reads()) clean(await send('GET', path, as), `${role} GET ${path}`);
    expect((await send('GET', '/reports/finance/stock-value', as)).status).toBe(403);
  });

  it('not in the answer of the posting, its repeat, or a refusal', async () => {
    clean(posted, 'posting');
    clean(await open(opening({ quantity: '7', unitCost: COST }), { key }), 'repeat');
    clean(await open(opening({ quantity: '8', unitCost: COST }), { key }), 'key reused');
    clean(await open(opening({ quantity: '7', unitCost: COST })), 'duplicate');
    clean(await open(opening({ materialId: sand.id, quantity: '0', unitCost: COST })), 'zero quantity');
    clean(await open(opening({ materialId: sand.id, unitCost: `${COST}9` })), 'bad cost');
    const movement = String((await all('stockMovements'))[0]._id);
    clean(await reverse(movement, { as: users.WM }), 'own reversal');
    clean(await reverse(movement), 'reversal');
    clean(await reverse(movement), 'second reversal');
  });

  it('not in the audit log, the saved answer of a repeat, or the server log', async () => {
    await reverse(String((await all('stockMovements'))[0]._id));
    for (const collection of ['auditLogs', 'idempotencyKeys', 'stockBalances', 'stockMovements', 'materials']) {
      clean({ text: JSON.stringify(await all(collection)) }, collection);
    }
    clean({ text: JSON.stringify(app.logged) }, 'server log');
  });

  it.each(WITH)('%s gets it in the stock value report', async (role) => {
    const report = await send('GET', '/reports/finance/stock-value', users[role]);
    expect(report.status, report.text).toBe(200);
    expect(report.data).toEqual({
      totalValue: '63960851.71',
      rows: [
        {
          warehouse: { warehouseId: central.id, code: central.code, name: 'Central' },
          material: { materialId: cement.id, code: cement.code, name: 'Cement', unit: 'BAG', decimals: 0 },
          quantity: '7',
          averageCost: COST,
          value: '63960851.71',
        },
      ],
    });
  });

  it('gives a project manager without a project nothing', async () => {
    const lone = await app.addUser(admin, { email: 'lone@example.test', roles: ['PJ'] });
    expect((await send('GET', '/reports/finance/stock-value', lone)).data).toEqual({ rows: [], totalValue: '0.00' });
  });

  it('a second role with the permission gives it; losing it takes it away', async () => {
    const both = await app.addUser(admin, { email: 'both@example.test', roles: ['SK', 'FM'], warehouseIds: [north.id] });
    expect((await send('GET', '/reports/finance/stock-value', both)).data.rows).toHaveLength(1);
    expect((await send('GET', '/reports/finance/stock-value', users.SK)).status).toBe(403);
  });
});

// F046: the permission and the scope are checked again before a saved answer is given.
describe('a repeat after something changed', () => {
  const oid = (id) => new mongoose.Types.ObjectId(id);
  let saved; // the user records, put back after each test
  beforeEach(async () => {
    saved = await db('users').find().toArray();
  });
  afterEach(async () => {
    for (const user of saved) await db('users').replaceOne({ _id: user._id }, user);
  });
  // Changed in the database, so that the session stays and only the new check can refuse.
  const change = (who, set) => db('users').updateOne({ _id: oid(who.id) }, { $set: set });

  // Each posting: who does it, how to send it again, and what must stay untouched.
  const POSTINGS = [
    [
      'opening stock',
      async () => {
        const key = newKey();
        const send = ({ as = users.WM, body = opening() } = {}) => open(body, { as, key });
        return { who: users.WM, send, first: await send(), other: () => send({ body: opening({ quantity: '7' }) }) };
      },
    ],
    [
      'a reversal',
      async () => {
        await open(opening());
        const [movement] = await all('stockMovements');
        const key = newKey();
        const send = ({ as = users.WM2, reason } = {}) => reverse(String(movement._id), { as, key, reason });
        return { who: users.WM2, send, first: await send(), other: () => send({ reason: 'Another reason' }) };
      },
    ],
  ];
  const state = async () =>
    JSON.stringify([await all('stockMovements'), await all('costEntries'), await all('idempotencyKeys'), await written()]);
  const refused = async (answer, status, before) => {
    expect(answer.status, answer.text).toBe(status);
    expect(answer.data).toBeUndefined();
    expect(answer.text).not.toMatch(/onHand|quantity|KEY_REUSED/i);
    expect(await state()).toBe(before);
  };

  it.each(POSTINGS)('%s: the same answer and one effect while nothing changed', async (_name, post) => {
    const { send, first } = await post();
    expect(first.status).toBeLessThan(300);
    const before = await state();
    const again = await send();
    expect([again.status, again.data]).toEqual([first.status, first.data]);
    expect(await state()).toBe(before);
  });

  it.each(POSTINGS)('%s: refused without the role or the warehouse, given back with them', async (_name, post) => {
    const { who, send, first, other } = await post();
    const before = await state();

    await change(who, { roles: ['PO'] });
    await refused(await send(), 403, before);
    await refused(await other(), 403, before);
    await change(who, { roles: ['WM'], warehouseIds: [oid(north.id)] });
    await refused(await send(), 404, before);
    await refused(await other(), 404, before);
    // Two roles, and only the one that gave the permission is gone.
    await change(who, { roles: ['SK'], warehouseIds: [oid(central.id)] });
    await refused(await send(), 403, before);

    await change(who, { roles: ['WM', 'SK'] });
    const again = await send();
    expect([again.status, again.data]).toEqual([first.status, first.data]);
    expect(await state()).toBe(before);
  });

  it.each(POSTINGS)('%s: refused when the user is inactive or the session ended', async (_name, post) => {
    const { who, send } = await post();
    const before = await state();
    const sessions = await db('sessions').find({ userId: oid(who.id) }).toArray();
    await change(who, { active: false });
    await refused(await send(), 401, before);
    await change(who, { active: true });
    await db('sessions').deleteMany({ userId: oid(who.id) });
    await refused(await send(), 401, before);
    await db('sessions').insertMany(sessions);
  });

  it.each(POSTINGS)('%s: another user with the same key never gets the answer', async (_name, post) => {
    const { send, first } = await post();
    const answer = await send({ as: users.OTHER });
    expect(answer.status).toBeGreaterThanOrEqual(400);
    expect(answer.data).toBeUndefined();
    expect(answer.text).not.toContain(first.data.id);
  });

  it('an honest repeat gets the first answer although the records are now inactive', async () => {
    const key = newKey();
    const first = await open(opening(), { key });
    await db('materials').updateOne({ _id: oid(cement.id) }, { $set: { active: false } });
    await db('warehouses').updateOne({ _id: oid(central.id) }, { $set: { active: false } });
    const again = await open(opening(), { key });
    expect([again.status, again.data]).toEqual([201, first.data]);
    expect(await written()).toEqual(ONE);
  });
});

