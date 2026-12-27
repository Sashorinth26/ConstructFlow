// Material plans (M3.2) and site requests (M3.3), with the real services of every module
// they use. Needs Docker.
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { ADMIN, PASSWORD, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
const saved = []; // the users as made, to put back after a test changed one
let central;
let cement; // bags, 0 decimals
let sand; // 2 decimals
let mine; // project with one site
let other; // another project with one site
let site;
let otherSite;
const PHASE = 'a1'.repeat(12);
const NO_ID = 'f'.repeat(24);
const ROLES = ['AD', 'PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FO', 'FM', 'AU'];
const PLAN_READERS = ['SE', 'PJ', 'AU'];
const REQUEST_READERS = ['PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FM', 'AU'];

const send = (method, path, as, body, headers) => app.call(method, path, { as, body, headers });
const must = async (status, method, path, as, body, headers) => {
  const answer = await send(method, path, as, body, headers);
  if (answer.status !== status) throw new Error(`${method} ${path}: ${answer.text}`);
  return answer.data;
};
const db = (name) => app.connection.db.collection(name);
const oid = (id) => new mongoose.Types.ObjectId(id);
const one = (name, id) => db(name).findOne({ _id: oid(id) });
let keys = 0;
const newKey = () => `site-key-${(keys += 1)}-abcdef`;

const planLine = (material = cement, quantity = '500', more = {}) => ({
  phaseId: PHASE, materialId: material.id, quantity, wasteLimit: '5', ...more,
});
const plan = (lines = [planLine()], as = users.SE, siteId = site) =>
  send('POST', '/material-plans', as, { siteId, lines });
const version = async (collection, id) => (await one(collection, id))?.version ?? 1;
const planAct = async (record, action, as, body = {}) =>
  send('POST', `/material-plans/${record.id}/${action}`, as, { version: await version('materialPlans', record.id), ...body });
const approvedPlan = async (lines, siteId = site, as = users.SE, approver = users.PJ) => {
  const made = await must(201, 'POST', '/material-plans', as, { siteId, lines: lines ?? [planLine()] });
  expect((await planAct(made, 'submit', as)).status).toBe(200);
  const answer = await planAct(made, 'approve', approver);
  expect(answer.status).toBe(200);
  return answer.data;
};

const body = (from, quantity = '200', more = {}) => ({
  materialPlanId: from.id,
  warehouseId: central.id,
  priority: 'NORMAL',
  requiredDate: '2027-01-15',
  lines: [{ planLineId: from.lines[0].id, quantity }],
  ...more,
});
const act = async (record, action, as, more = {}, key = newKey()) =>
  send(
    'POST',
    `/site-requests/${record.id}/${action}`,
    as,
    { version: await version('siteRequests', record.id), ...more },
    ['approve', 'close'].includes(action) ? { 'idempotency-key': key } : undefined,
  );
const request = async (from, quantity) => must(201, 'POST', '/site-requests', users.SE, body(from, quantity));
const submitted = async (from, quantity) => {
  const made = await request(from, quantity);
  expect((await act(made, 'submit', users.SE)).status).toBe(200);
  return made;
};
const approved = async (from, quantity) => {
  const made = await submitted(from, quantity);
  const answer = await act(made, 'approve', users.PJ);
  expect(answer.status, answer.text).toBe(200);
  return made;
};

const stock = async (material = cement) => {
  const found = await db('stockBalances').findOne({ warehouseId: oid(central.id), materialId: oid(material.id) });
  return { onHand: found?.onHandQuantity ?? 0, reserved: found?.reservedQuantity ?? 0 };
};
const taken = async (from) => (await one('materialPlans', from.id)).lines[0].requestedQuantity;
const openStock = (material, quantity, unitCost = '1900.00') =>
  must(201, 'POST', '/opening-stock', users.WM, { warehouseId: central.id, materialId: material.id, quantity, unitCost }, {
    'idempotency-key': newKey(),
  });
const budget = async (amount, project = mine) => {
  const made = await must(201, 'POST', '/budgets', users.FO, {
    projectId: project.id,
    categories: [{ category: 'CEMENT_CONCRETE', amount }],
  });
  await must(200, 'POST', `/budgets/${made.id}/submit`, users.FO, { version: await version('budgets', made.id) });
  await must(200, 'POST', `/budgets/${made.id}/approve`, users.FM, { version: await version('budgets', made.id) });
  return made;
};
const audits = (action) => app.audits().countDocuments({ action, result: 'SUCCESS' });

beforeAll(async () => {
  app = await startAuthApp();
  await app.reset();
  admin = await app.addFirstAdmin();
  central = await must(201, 'POST', '/warehouses', admin, { name: 'Central', address: 'Harbour Road' });
  const north = await must(201, 'POST', '/warehouses', admin, { name: 'North', address: 'Hill Street' });
  const project = (name) =>
    must(201, 'POST', '/projects', admin, {
      name, clientName: 'C', location: 'L', startDate: '2026-12-01', site: { name: `${name} site`, address: 'X' },
    });
  mine = await project('Harbour Heights');
  other = await project('Lake View');
  const siteOf = async (made) => String((await db('sites').findOne({ projectId: oid(made.id) }))._id);
  site = await siteOf(mine);
  otherSite = await siteOf(other);
  await db('sites').updateMany({}, { $set: { phases: [{ _id: oid(PHASE), name: 'Foundation', status: 'ACTIVE', progress: 0 }] } });

  const places = {
    PJ: { projectIds: [mine.id] },
    SE: { siteIds: [site] },
    SK: { warehouseIds: [central.id] },
    WM: { warehouseIds: [central.id] },
  };
  const add = async (key, roles, where) => {
    users[key] = await app.addUser(admin, { email: `${key.toLowerCase()}@example.test`, roles, ...where });
  };
  for (const role of ROLES.filter((r) => r !== 'AD')) await add(role, [role], places[role]);
  await add('PJ2', ['PJ'], places.PJ);
  await add('WM2', ['WM'], places.WM);
  await add('PJ_OTHER', ['PJ'], { projectIds: [other.id] });
  await add('SE_OTHER', ['SE'], { siteIds: [otherSite] });
  await add('WM_OTHER', ['WM'], { warehouseIds: [north.id] });
  await add('BOTH', ['SE', 'PJ'], { siteIds: [site], projectIds: [mine.id] });
  users.AD = await app.login(ADMIN.email, ADMIN.password);
  saved.push(...(await db('users').find().toArray()));
}, 300_000);
afterAll(() => app.stop());

beforeEach(async () => {
  const clear = ['materials', 'stockBalances', 'stockMovements', 'costEntries', 'materialCostBalances', 'idempotencyKeys',
    'auditLogs', 'budgets', 'materialPlans', 'siteRequests', 'reservations'];
  for (const name of clear) await db(name).deleteMany({});
  await db('projects').updateMany({}, { $set: { status: 'ACTIVE' } });
  await db('sites').updateMany({}, { $set: { status: 'ACTIVE' } });
  const material = (name, unit, category, decimals) => must(201, 'POST', '/materials', users.WM, { name, category, unit, decimals });
  cement = await material('Cement', 'BAG', 'CEMENT_CONCRETE', 0);
  sand = await material('Sand', 'M3', 'AGGREGATES', 2);
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const user of saved) await db('users').replaceOne({ _id: user._id }, user);
});

describe('material plans', () => {
  it('goes from draft to approved, and locks the units of its materials', async () => {
    const made = await must(201, 'POST', '/material-plans', users.SE, {
      siteId: site,
      lines: [planLine(), planLine(sand, '12.50', { wasteLimit: '0' })],
    });
    expect(made).toMatchObject({
      number: expect.stringMatching(/^MP-20\d\d-\d{4}$/),
      status: 'DRAFT',
      lines: [
        { quantity: '500', requested: '0', free: '500', wasteLimit: '5', phaseName: 'Foundation' },
        { quantity: '12.50', wasteLimit: '0' },
      ],
    });
    expect((await planAct(made, 'submit', users.SE)).data.status).toBe('SUBMITTED');
    expect((await planAct(made, 'approve', users.PJ)).data.status).toBe('APPROVED');
    expect((await one('materials', cement.id)).useCount).toBeGreaterThan(0);
    expect(await audits('materialPlan.approve')).toBe(1);
  });

  it('keeps every submitted copy, and never deletes a plan that was submitted', async () => {
    const made = (await plan()).data;
    await planAct(made, 'submit', users.SE);
    expect((await planAct(made, 'reject', users.PJ, { reason: ' ' })).status).toBe(422);
    const back = await planAct(made, 'reject', users.PJ, { reason: 'Too little' });
    expect(back.data).toMatchObject({ status: 'DRAFT', returned: { reason: 'Too little' } });
    await must(200, 'PATCH', `/material-plans/${made.id}`, users.SE, {
      version: await version('materialPlans', made.id),
      lines: [planLine(cement, '600')],
    });
    await planAct(made, 'submit', users.SE);
    const copies = await app.audits().find({ action: 'materialPlan.submit' }).sort({ time: 1 }).toArray();
    expect(copies.map((entry) => entry.submittedContent.lines[0].quantity)).toEqual(['500', '600']);
    await planAct(made, 'reject', users.PJ, { reason: 'Again' });
    const removed = await send('DELETE', `/material-plans/${made.id}`, users.SE, {
      version: await version('materialPlans', made.id),
    });
    expect(removed.error.code).toBe('WRONG_STATUS');
    expect((await planAct(made, 'cancel', users.SE, { reason: 'Not needed' })).data.status).toBe('CANCELLED');
    expect((await planAct(made, 'submit', users.SE)).error.code).toBe('WRONG_STATUS');
  });

  it('deletes a draft that was never submitted', async () => {
    const made = (await plan()).data;
    await must(200, 'DELETE', `/material-plans/${made.id}`, users.SE, { version: 1 });
    expect(await db('materialPlans').countDocuments()).toBe(0);
    expect(await audits('materialPlan.delete')).toBe(1);
  });

  it('takes 1 to 20 lines, each material once', async () => {
    const many = [];
    for (let index = 0; index < 21; index += 1) {
      many.push(await must(201, 'POST', '/materials', users.WM, { name: `Item ${index}`, category: 'STEEL', unit: 'KG', decimals: 3 }));
    }
    const lines = many.map((material) => planLine(material, '1'));
    expect((await plan([])).status).toBe(422);
    expect((await plan(lines)).status).toBe(422);
    expect((await plan(lines.slice(0, 20))).status).toBe(201);
    expect((await plan(lines.slice(0, 1))).status).toBe(201);
    const twice = await plan([planLine(), planLine()]);
    expect(twice.error.fieldErrors[0].field).toBe('lines.1.materialId');
  });

  it.each([
    ['no quantity', { quantity: '' }],
    ['a zero quantity', { quantity: '0' }],
    ['a negative quantity', { quantity: '-1' }],
    ['words', { quantity: 'many' }],
    ['a number instead of text', { quantity: 5 }],
    ['too many decimals for bags', { quantity: '1.5' }],
    ['no waste limit', { wasteLimit: undefined }],
    ['a waste limit over 100', { wasteLimit: '100.01' }],
    ['a waste limit with 3 decimals', { wasteLimit: '1.005' }],
    ['a phase of another site', { phaseId: NO_ID }],
    ['a field the client may not send', { requestedQuantity: 0 }],
  ])('refuses %s, and saves nothing', async (_case, change) => {
    const answer = await plan([planLine(cement, '10', change)]);
    expect(answer.status).toBe(422);
    expect(await db('materialPlans').countDocuments()).toBe(0);
  });

  it('refuses a status or a number from the client', async () => {
    for (const more of [{ status: 'APPROVED' }, { number: 'MP-1' }, { projectId: other.id }]) {
      const answer = await send('POST', '/material-plans', users.SE, { siteId: site, lines: [planLine()], ...more });
      expect(answer.status).toBe(422);
    }
  });

  it('is approved by another person only', async () => {
    const made = await must(201, 'POST', '/material-plans', users.BOTH, { siteId: site, lines: [planLine()] });
    await planAct(made, 'submit', users.SE);
    expect((await planAct(made, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON');
    expect((await planAct(made, 'approve', users.PJ)).status).toBe(200);
  });

  it('needs the version that the person saw', async () => {
    const made = (await plan()).data;
    await planAct(made, 'submit', users.SE);
    const path = `/material-plans/${made.id}/approve`;
    expect((await send('POST', path, users.PJ, {})).status).toBe(422);
    expect((await send('POST', path, users.PJ, { version: 1 })).error.code).toBe('OLD_VERSION');
    expect((await planAct(made, 'approve', users.PJ)).status).toBe(200);
    expect((await planAct(made, 'approve', users.PJ)).error.code).toBe('WRONG_STATUS');
    expect(await audits('materialPlan.approve')).toBe(1);
  });

  it('may be made and approved for a planned project, not for one on hold (D119, D62)', async () => {
    await db('projects').updateOne({ _id: oid(mine.id) }, { $set: { status: 'PLANNED' } });
    const made = await approvedPlan();
    expect((await send('POST', '/site-requests', users.SE, body(made))).error.code).toBe('WRONG_STATUS');
    await db('projects').updateOne({ _id: oid(mine.id) }, { $set: { status: 'ON_HOLD' } });
    expect((await plan()).error.code).toBe('WRONG_STATUS');
  });

  it('blocks submit and approve for an inactive material, but not reject and cancel', async () => {
    const made = (await plan()).data;
    await planAct(made, 'submit', users.SE);
    await db('materials').updateOne({ _id: oid(cement.id) }, { $set: { active: false } });
    expect((await planAct(made, 'approve', users.PJ)).error.code).toBe('WRONG_STATUS');
    expect((await planAct(made, 'reject', users.PJ, { reason: 'Old material' })).status).toBe(200);
    expect((await planAct(made, 'submit', users.SE)).error.code).toBe('WRONG_STATUS');
    expect((await planAct(made, 'cancel', users.SE, { reason: 'Old material' })).status).toBe(200);
  });

  it('lets each role read, prepare and approve only as design/03 says, inside its own places', async () => {
    const made = (await plan()).data;
    await planAct(made, 'submit', users.SE);
    for (const role of ROLES) {
      const reads = PLAN_READERS.includes(role);
      expect((await send('GET', '/material-plans', users[role])).status, role).toBe(reads ? 200 : 403);
      expect((await send('GET', `/material-plans/${made.id}`, users[role])).status, role).toBe(reads ? 200 : 403);
      if (role !== 'SE') expect((await plan([planLine()], users[role])).status, role).toBe(403);
      if (role !== 'PJ') expect((await planAct(made, 'approve', users[role])).status, role).toBe(403);
    }
    for (const user of [users.SE_OTHER, users.PJ_OTHER]) {
      expect((await send('GET', `/material-plans/${made.id}`, user)).status).toBe(404);
      expect((await send('GET', '/material-plans', user)).data).toEqual([]);
    }
    expect((await plan([planLine()], users.SE_OTHER)).status).toBe(404);
    expect((await planAct(made, 'approve', users.PJ_OTHER)).status).toBe(404);
    expect((await send('GET', `/material-plans/${NO_ID}`, users.SE)).status).toBe(404);
    expect((await send('GET', '/material-plans', undefined)).status).toBe(401);
  });
});

describe('site requests', () => {
  let from;
  beforeEach(async () => {
    from = await approvedPlan();
  });

  describe('the approved example: 200 bags asked, 80 in stock', () => {
    beforeEach(async () => {
      await openStock(cement, '80');
      await budget('1000000');
    });

    it('reserves 80, saves 120 as short and records the commitment', async () => {
      const made = await submitted(from);
      expect(await taken(from)).toBe(200_000);
      expect(await stock()).toEqual({ onHand: 80_000, reserved: 0 });
      const answer = await act(made, 'approve', users.PJ);
      expect(answer.data).toEqual({ id: made.id, status: 'APPROVED', version: 3 });
      expect(await stock()).toEqual({ onHand: 80_000, reserved: 80_000 });
      const read = await must(200, 'GET', `/site-requests/${made.id}`, users.PJ);
      expect(read.lines[0]).toMatchObject({ quantity: '200', reserved: '80', shortage: '120', planFree: '300' });
      expect(read.lines[0].expectedPrice).toBe('1900.00');
      expect(read.expectedValue).toBe('380000.00');
      const list = await must(200, 'GET', '/budgets', users.FM);
      expect(list[0].position).toEqual({ committed: '380000.00', used: '380000.00', available: '620000.00' });
      expect(await db('reservations').countDocuments({ quantity: 80_000 })).toBe(1);
      const levels = await app.services.stockRecords.getAvailable(central.id, cement.id);
      expect(levels).toEqual({ onHandQuantity: 80_000, reservedQuantity: 80_000, availableQuantity: 0 });
    });

    it('releases what is held once when the request is closed', async () => {
      const made = await approved(from);
      const key = newKey();
      const closedAt = await version('siteRequests', made.id);
      const close = () =>
        send('POST', `/site-requests/${made.id}/close`, users.PJ, { version: closedAt, reason: 'Stopped' }, {
          'idempotency-key': key,
        });
      expect((await close()).data.status).toBe('CLOSED');
      expect((await close()).data.status).toBe('CLOSED');
      expect((await act(made, 'close', users.PJ, { reason: 'Again' })).error.code).toBe('WRONG_STATUS');
      expect(await stock()).toEqual({ onHand: 80_000, reserved: 0 });
      expect(await taken(from)).toBe(0);
      const line = (await one('siteRequests', made.id)).lines[0];
      expect(line).toMatchObject({ reservedQuantity: 0, planHeldQuantity: 0, closedQuantity: 200_000 });
      const [list] = await must(200, 'GET', '/budgets', users.FM);
      expect(list.position).toEqual({ committed: '0.00', used: '0.00', available: '1000000.00' });
      expect(await audits('siteRequest.close')).toBe(1);
    });

    it('does not let opening stock be reversed while it is reserved', async () => {
      await approved(from);
      const movement = await db('stockMovements').findOne({ type: 'OPENING' });
      const answer = await send('POST', `/opening-stock/${movement._id}/reverse`, users.WM2, { reason: 'x' }, {
        'idempotency-key': newKey(),
      });
      expect(answer.error.code).toBe('HAS_DEPENDENT_RECORDS');
    });

    it('gives prices and values to nobody without the permission, at any address', async () => {
      const made = await submitted(from);
      const approve = await act(made, 'approve', users.PJ);
      expect(approve.text).not.toMatch(/1900|380000|price|cents/i);
      for (const role of ['PO', 'PM', 'SK', 'WM', 'SE']) {
        for (const path of ['/site-requests', `/site-requests/${made.id}`]) {
          const answer = await send('GET', path, users[role]);
          expect(answer.status, role).toBe(200);
          expect(answer.text, `${role} ${path}`).not.toMatch(/1900|380000|620000|expected|price|budget|cents/i);
        }
      }
      // A procurement manager reads budgets, but not what is made of prices (D103).
      const budgets = await send('GET', '/budgets', users.PM);
      expect(budgets.data[0].position).toBeNull();
      expect(budgets.text).not.toMatch(/380000|620000/);
      for (const action of ['siteRequest.submit', 'siteRequest.approve']) {
        const entry = await app.audits().findOne({ action });
        expect(JSON.stringify(entry)).not.toMatch(/1900|380000|price|cents/i);
      }
      // "action" is the field that holds the address (F079).
      const key = await db('idempotencyKeys').findOne({ action: /\/approve$/ });
      expect(key?.savedAnswer).toContain(made.id);
      expect(key.savedAnswer).not.toMatch(/1900|380000|price|value|cents/i);
    });

    it('leaves nothing saved anywhere when the last step fails', async () => {
      const made = await submitted(from);
      const write = AuditService.prototype.write;
      vi.spyOn(AuditService.prototype, 'write').mockImplementation(function (entry, session) {
        if (entry.action === 'siteRequest.approve') throw new Error('the audit log is down');
        return write.call(this, entry, session);
      });
      const before = await Promise.all(['stockBalances', 'budgets', 'materialPlans'].map((n) => db(n).findOne()));
      const key = newKey();
      expect((await act(made, 'approve', users.PJ, {}, key)).status).toBe(500);
      expect(await one('siteRequests', made.id)).toMatchObject({ status: 'SUBMITTED', version: 2 });
      expect(await db('reservations').countDocuments()).toBe(0);
      expect(await db('idempotencyKeys').countDocuments()).toBe(1); // only the opening stock
      expect(await Promise.all(['stockBalances', 'budgets', 'materialPlans'].map((n) => db(n).findOne()))).toEqual(before);
      vi.restoreAllMocks();
      expect((await act(made, 'approve', users.PJ, {}, key)).status).toBe(200);
    });
  });

  it('refuses approval without an approved budget, and then nothing is held (D64)', async () => {
    await openStock(cement, '80');
    const made = await submitted(from);
    const answer = await act(made, 'approve', users.PJ);
    expect(answer.error).toMatchObject({ code: 'WRONG_STATUS', message: expect.stringMatching(/budget/) });
    expect(await stock()).toEqual({ onHand: 80_000, reserved: 0 });
    expect((await must(200, 'GET', `/site-requests/${made.id}`, users.PJ)).budget).toEqual({
      approved: false,
      available: null,
    });
  });

  it('refuses more than the budget has left, up to the exact cent', async () => {
    await openStock(cement, '80');
    await budget('379999.99');
    const made = await submitted(from);
    const answer = await act(made, 'approve', users.PJ);
    expect(answer.error).toMatchObject({ code: 'BUDGET_EXCEEDED', message: expect.stringMatching(/0\.01/) });
    expect(await stock()).toEqual({ onHand: 80_000, reserved: 0 });
    await db('budgets').updateOne({}, { $set: { totalCents: 38_000_000 } });
    expect((await act(made, 'approve', users.PJ)).status).toBe(200);
  });

  it('asks for an estimated price only for a material never bought (D54)', async () => {
    await budget('1000000');
    const made = await submitted(from);
    const line = (await one('siteRequests', made.id)).lines[0];
    const estimate = [{ lineId: String(line._id), price: '2000.00' }];
    const missing = await act(made, 'approve', users.PJ);
    expect(missing.error.fieldErrors[0].field).toBe('lines.0.estimate');
    expect((await act(made, 'approve', users.PJ, { estimates: [{ lineId: NO_ID, price: '1' }] })).status).toBe(422);
    expect((await act(made, 'approve', users.PJ, { estimates: [{ ...estimate[0], price: '0' }] })).status).toBe(422);
    expect((await act(made, 'approve', users.PJ, { estimates: estimate })).status).toBe(200);
    expect((await one('siteRequests', made.id)).lines[0].expectedUnitPriceCents).toBe(200_000);
    // With stock there is a price, and a typed one is refused.
    await openStock(cement, '10');
    const next = await submitted(from, '10');
    const again = (await one('siteRequests', next.id)).lines[0];
    const answer = await act(next, 'approve', users.PJ, { estimates: [{ lineId: String(again._id), price: '1' }] });
    expect(answer.status).toBe(422);
  });

  it('never takes more than the plan has left, and gives it back once (D117, D120)', async () => {
    const first = await request(from, '300');
    const second = await request(from, '300');
    expect(await taken(from)).toBe(0);
    expect((await send('POST', '/site-requests', users.SE, body(from, '501'))).error.fieldErrors[0].field).toBe(
      'lines.0.quantity',
    );
    await act(first, 'submit', users.SE);
    const refused = await act(second, 'submit', users.SE);
    expect(refused.error).toMatchObject({ code: 'EXCEEDS_REQUEST', message: expect.stringMatching(/Cement.*200/) });
    await act(first, 'reject', users.PJ, { reason: 'Wait' });
    expect(await taken(from)).toBe(0);
    await act(first, 'cancel', users.SE, { reason: 'Not needed' });
    expect(await taken(from)).toBe(0);
    expect((await act(second, 'submit', users.SE)).status).toBe(200);
    await act(second, 'cancel', users.SE, { reason: 'Not needed' });
    expect(await taken(from)).toBe(0);
  });

  it('keeps both submitted copies and never deletes a submitted request', async () => {
    const made = await submitted(from);
    await act(made, 'reject', users.PJ, { reason: 'Fewer' });
    await must(200, 'PATCH', `/site-requests/${made.id}`, users.SE, {
      version: await version('siteRequests', made.id),
      lines: [{ planLineId: from.lines[0].id, quantity: '150' }],
      priority: 'URGENT',
    });
    expect((await one('siteRequests', made.id)).warehouseId.toString()).toBe(central.id);
    await act(made, 'submit', users.SE);
    const copies = await app.audits().find({ action: 'siteRequest.submit' }).sort({ time: 1 }).toArray();
    expect(copies.map((entry) => entry.submittedContent.lines[0].quantity)).toEqual(['200', '150']);
    await act(made, 'reject', users.PJ, { reason: 'No' });
    const removed = await send('DELETE', `/site-requests/${made.id}`, users.SE, {
      version: await version('siteRequests', made.id),
    });
    expect(removed.error.code).toBe('WRONG_STATUS');
    const draft = await request(from, '1');
    await must(200, 'DELETE', `/site-requests/${draft.id}`, users.SE, { version: 1 });
  });

  it('takes 1 to 20 lines from an approved plan, and refuses bad input', async () => {
    const draft = (await plan()).data;
    expect((await send('POST', '/site-requests', users.SE, body(draft))).error.code).toBe('WRONG_STATUS');
    const line = { planLineId: from.lines[0].id, quantity: '1' };
    for (const [bad, status] of [
      [{ lines: [] }, 422],
      [{ lines: Array.from({ length: 21 }, () => line) }, 422],
      [{ lines: [line, line] }, 422],
      [{ lines: [{ ...line, quantity: '0' }] }, 422],
      [{ lines: [{ ...line, quantity: '1.5' }] }, 422],
      [{ lines: [{ ...line, planLineId: NO_ID }] }, 422],
      [{ lines: [{ ...line, reservedQuantity: 5 }] }, 422],
      [{ priority: 'LOW' }, 422],
      [{ requiredDate: '15/01/2027' }, 422],
      [{ status: 'APPROVED' }, 422],
      [{ siteId: otherSite }, 422],
      [{ materialPlanId: NO_ID }, 404],
    ]) {
      const answer = await send('POST', '/site-requests', users.SE, body(from, '1', bad));
      expect(answer.status, JSON.stringify(bad)).toBe(status);
    }
    expect(await db('siteRequests').countDocuments()).toBe(0);
  });

  it('takes 20 lines', async () => {
    const lines = [];
    for (let index = 0; index < 20; index += 1) {
      const material = await must(201, 'POST', '/materials', users.WM, { name: `Item ${index}`, category: 'STEEL', unit: 'KG', decimals: 3 });
      lines.push(planLine(material, '5'));
    }
    const big = await approvedPlan(lines);
    const made = await send('POST', '/site-requests', users.SE, body(big, '1', {
      lines: big.lines.map((line) => ({ planLineId: line.id, quantity: '2.5' })),
    }));
    expect(made.status).toBe(201);
    expect(made.data.lines).toHaveLength(20);
  });

  it('blocks new work on hold or for inactive records, but not reject, cancel and close (D61, D62)', async () => {
    await openStock(cement, '80');
    await budget('1000000');
    const open = await approved(from, '50');
    const waiting = await submitted(from, '10');
    const draft = await request(from, '10');
    const blocks = [
      ['projects', mine.id, { status: 'ON_HOLD' }, { status: 'ACTIVE' }],
      ['warehouses', central.id, { active: false }, { active: true }],
      ['materials', cement.id, { active: false }, { active: true }],
    ];
    for (const [collection, id, off, on] of blocks) {
      await db(collection).updateOne({ _id: oid(id) }, { $set: off });
      expect((await act(draft, 'submit', users.SE)).error.code, collection).toBe('WRONG_STATUS');
      expect((await act(waiting, 'approve', users.PJ)).error.code, collection).toBe('WRONG_STATUS');
      await db(collection).updateOne({ _id: oid(id) }, { $set: on });
    }
    await db('projects').updateOne({ _id: oid(mine.id) }, { $set: { status: 'ON_HOLD' } });
    expect((await act(waiting, 'reject', users.PJ, { reason: 'On hold' })).status).toBe(200);
    expect((await act(draft, 'cancel', users.SE, { reason: 'On hold' })).status).toBe(200);
    expect((await act(open, 'close', users.PJ, { reason: 'On hold' })).status).toBe(200);
  });

  it('is approved by another person only', async () => {
    await budget('1000000');
    await openStock(cement, '80');
    const made = await must(201, 'POST', '/site-requests', users.BOTH, body(from, '5'));
    await act(made, 'submit', users.SE);
    expect((await act(made, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON');
  });

  it('lets each role use each address only as design/03 says, inside its own places', async () => {
    await budget('1000000');
    await openStock(cement, '80');
    const made = await submitted(from);
    for (const role of ROLES) {
      const reads = REQUEST_READERS.includes(role);
      expect((await send('GET', '/site-requests', users[role])).status, role).toBe(reads ? 200 : 403);
      expect((await send('GET', `/site-requests/${made.id}`, users[role])).status, role).toBe(reads ? 200 : 403);
      if (role !== 'SE') {
        expect((await send('POST', '/site-requests', users[role], body(from, '1'))).status, role).toBe(403);
        for (const action of ['submit', 'cancel']) {
          const answer = await act(made, action, users[role], action === 'cancel' ? { reason: 'x' } : {});
          expect(answer.status, `${role} ${action}`).toBe(403);
        }
      }
      if (role !== 'PJ') {
        for (const action of ['approve', 'reject', 'close']) {
          const answer = await act(made, action, users[role], action === 'approve' ? {} : { reason: 'x' });
          expect(answer.status, `${role} ${action}`).toBe(403);
        }
      }
    }
    for (const user of [users.SE_OTHER, users.PJ_OTHER, users.WM_OTHER]) {
      expect((await send('GET', `/site-requests/${made.id}`, user)).status).toBe(404);
      expect((await send('GET', '/site-requests', user)).data).toEqual([]);
    }
    expect((await act(made, 'approve', users.PJ_OTHER)).status).toBe(404);
    expect((await act(made, 'reject', users.PJ_OTHER, { reason: 'x' })).status).toBe(404);
    expect((await send('POST', '/site-requests', users.SE_OTHER, body(from, '1'))).status).toBe(404);
  });

  // The address checks the place too (crudRoutes); the action must not depend on that.
  it('is not given by the action itself to a user of another place', async () => {
    const made = await request(from, '1');
    const actor = (roles, places) => ({ id: users.PJ.id, roles, actingRoles: roles, ...places });
    const read = (who) => app.services.siteRequestActions.get(who, made.id);
    await expect(read(actor(['PJ'], { projectIds: [other.id] }))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await read(actor(['PJ'], { projectIds: [mine.id] }))).id).toBe(made.id);
  });

  it('needs the version and, to approve or close, the key', async () => {
    await budget('1000000');
    await openStock(cement, '80');
    const made = await submitted(from);
    const path = `/site-requests/${made.id}/approve`;
    expect((await send('POST', path, users.PJ, { version: 2 })).status).toBe(422);
    const headers = () => ({ 'idempotency-key': newKey() });
    expect((await send('POST', path, users.PJ, {}, headers())).status).toBe(422);
    expect((await send('POST', path, users.PJ, { version: 1 }, headers())).error.code).toBe('OLD_VERSION');
    expect(await stock()).toEqual({ onHand: 80_000, reserved: 0 });
  });

  describe('two people at the same moment', () => {
    it('cannot both reserve the last stock', async () => {
      await openStock(cement, '80');
      await budget('1000000');
      const first = await submitted(from, '80');
      const second = await submitted(from, '80');
      const answers = await Promise.all([act(first, 'approve', users.PJ), act(second, 'approve', users.PJ2)]);
      expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
      expect(await stock()).toEqual({ onHand: 80_000, reserved: 80_000 });
      const held = (await db('siteRequests').find().toArray()).map((r) => r.lines[0].reservedQuantity);
      expect(held.sort((a, b) => a - b)).toEqual([0, 80_000]);
    });

    it('cannot both use the last of the budget', async () => {
      await openStock(cement, '80');
      await budget('380000');
      const first = await submitted(from);
      const second = await submitted(from);
      const answers = await Promise.all([act(first, 'approve', users.PJ), act(second, 'approve', users.PJ2)]);
      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
      expect(answers.find((answer) => answer.status === 409).error.code).toBe('BUDGET_EXCEEDED');
      expect(await db('siteRequests').countDocuments({ status: 'APPROVED' })).toBe(1);
    });

    it('cannot both take the last of the plan', async () => {
      const first = await request(from, '300');
      const second = await request(from, '300');
      const answers = await Promise.all([act(first, 'submit', users.SE), act(second, 'submit', users.BOTH)]);
      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
      expect(await taken(from)).toBe(300_000);
    });

    it('approve and cancel: one of them happens, and what is held fits it', async () => {
      await openStock(cement, '80');
      await budget('1000000');
      const made = await submitted(from);
      const answers = await Promise.all([
        act(made, 'approve', users.PJ),
        act(made, 'cancel', users.SE, { reason: 'x' }),
      ]);
      expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
      const { status } = await one('siteRequests', made.id);
      expect(await stock()).toEqual({ onHand: 80_000, reserved: status === 'APPROVED' ? 80_000 : 0 });
      expect(await taken(from)).toBe(status === 'APPROVED' ? 200_000 : 0);
    });

    it('the same approval sent twice at once reserves once', async () => {
      await openStock(cement, '80');
      await budget('1000000');
      const made = await submitted(from);
      const key = newKey();
      const sent = { version: 2 };
      const approve = () =>
        send('POST', `/site-requests/${made.id}/approve`, users.PJ, sent, { 'idempotency-key': key });
      const answers = await Promise.all([approve(), approve()]);
      expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
      expect(await stock()).toEqual({ onHand: 80_000, reserved: 80_000 });
      expect(await audits('siteRequest.approve')).toBe(1);
    });
  });

  describe('closing the site (F059)', () => {
    const closeSite = () => send('POST', `/sites/${site}/close`, users.PJ, { reason: 'Finished' });

    it('is refused while a request is a draft, submitted or approved', async () => {
      await openStock(cement, '80');
      await budget('1000000');
      const made = await request(from);
      expect((await closeSite()).error.code).toBe('HAS_DEPENDENT_RECORDS');
      await act(made, 'submit', users.SE);
      expect((await closeSite()).error.code).toBe('HAS_DEPENDENT_RECORDS');
      await act(made, 'approve', users.PJ);
      const refused = await closeSite();
      expect(refused.error.message).toMatch(/SR-20\d\d-\d{4}/);
      await act(made, 'close', users.PJ, { reason: 'Site ends' });
      expect((await closeSite()).status).toBe(200);
      expect((await send('POST', '/site-requests', users.SE, body(from, '1'))).error.code).toBe('WRONG_STATUS');
    });

    it('does not count a cancelled request', async () => {
      const made = await submitted(from);
      await act(made, 'cancel', users.SE, { reason: 'x' });
      expect((await closeSite()).status).toBe(200);
    });

    it('and a submit at the same moment never both happen', async () => {
      // Repeated, because either of the two may come first.
      for (let round = 0; round < 5; round += 1) {
        await db('sites').updateMany({}, { $set: { status: 'ACTIVE' } });
        await db('siteRequests').deleteMany({});
        await db('materialPlans').updateMany({}, { $set: { 'lines.0.requestedQuantity': 0 } });
        const made = await request(from, '1');
        // Only the submit is new: the draft is set aside while the site is checked.
        await db('siteRequests').updateOne({ _id: oid(made.id) }, { $set: { status: 'CANCELLED' } });
        const other = await request(from, '1');
        await db('siteRequests').updateOne({ _id: oid(other.id) }, { $set: { status: 'CANCELLED' } });
        const create = () => send('POST', '/site-requests', users.SE, body(from, '1'));
        const [created, closed] = await Promise.all([create(), closeSite()]);
        const open = await db('siteRequests').countDocuments({ status: { $ne: 'CANCELLED' } });
        const status = (await one('sites', site)).status;
        expect(status === 'CLOSED' && open > 0, `${created.status} ${closed.status}`).toBe(false);
      }
    });
  });

  // F046, D115: a saved answer is given only to somebody who still has access.
  describe.each([
    ['approve', async () => submitted(from), {}, 'APPROVED'],
    ['close', async () => approved(from), { reason: 'Stopped' }, 'CLOSED'],
  ])('a repeated %s after something changed', (action, make, more, done) => {
    let made;
    let repeat;
    const change = (user, set) => db('users').updateOne({ _id: oid(user.id) }, { $set: set });
    const count = () => audits(`siteRequest.${action}`);

    beforeEach(async () => {
      await openStock(cement, '80');
      await budget('1000000');
      made = await make();
      const key = newKey();
      const sent = { version: await version('siteRequests', made.id), ...more };
      repeat = (as = users.PJ, data = sent) =>
        send('POST', `/site-requests/${made.id}/${action}`, as, data, { 'idempotency-key': key });
      expect((await repeat()).data.status).toBe(done);
    });

    it('gives the first answer again when nothing changed, with one effect', async () => {
      const before = await stock();
      const again = await repeat();
      expect(again.data).toMatchObject({ id: made.id, status: done });
      expect(await stock()).toEqual(before);
      expect(await count()).toBe(1);
    });

    it.each([
      ['the role is removed', { roles: ['SE'], siteIds: [] }, 403],
      ['the project is taken away', { projectIds: [] }, 404],
      ['the user is deactivated', { active: false }, 401],
    ])('refuses when %s, and shows nothing saved', async (_case, set, status) => {
      const stored = await db('idempotencyKeys').find().toArray();
      const user = await one('users', users.PJ.id);
      await change(users.PJ, set);
      const answer = await repeat();
      expect(answer.status).toBe(status);
      expect(answer.text).not.toContain(made.id);
      // Other data with the same key reveals nothing either.
      const different = await repeat(users.PJ, { version: 99, ...more });
      expect(different.status).toBe(status);
      expect(await db('idempotencyKeys').find().toArray()).toEqual(stored);
      expect(await count()).toBe(1);
      await db('users').replaceOne({ _id: user._id }, user);
      // A deactivated user's session is gone, so they log in again.
      if (status === 401) users.PJ = { ...(await app.login('pj@example.test', PASSWORD)), id: users.PJ.id };
      expect((await repeat()).data.status).toBe(done);
      expect(await count()).toBe(1);
    });

    it('refuses after the session ended', async () => {
      await db('sessions').deleteMany({ userId: oid(users.PJ.id) });
      const answer = await repeat();
      expect(answer.status).toBe(401);
      expect(answer.text).not.toContain(made.id);
      users.PJ = { ...(await app.login('pj@example.test', PASSWORD)), id: users.PJ.id };
      expect((await repeat()).data.status).toBe(done);
      expect(await count()).toBe(1);
    });

    it('never gives one user another user\'s answer', async () => {
      const answer = await repeat(users.PJ2);
      expect(answer.status).toBe(409);
      expect(answer.text).not.toContain(made.id);
      expect(await count()).toBe(1);
    });
  });

  // F078: the role that gives the permission must itself cover the project of the record.
  describe('figures follow the role that gives them, not the user', () => {
    // Every price, value and budget figure of project A below. None is one of project B.
    const OF_A = /1900\.00|380000|620000|1000000/;
    const two = {};
    let a; // a request of 200 bags on project A (mine)
    let b; // a request of 10 bags on project B (other)
    let budgetA;
    let budgetB;

    beforeAll(async () => {
      const add = async (key, roles, where) => {
        two[key] = await app.addUser(admin, { email: `${key}@example.test`, roles, ...where });
        saved.push(await one('users', two[key].id));
      };
      // Site engineer on A, project manager only on B.
      await add('sepj', ['SE', 'PJ'], { siteIds: [site], projectIds: [other.id] });
      // Procurement manager (reads budgets, no costs), project manager only on B.
      await add('pmpj', ['PM', 'PJ'], { projectIds: [other.id] });
    }, 120_000);

    beforeEach(async () => {
      await openStock(cement, '80');
      budgetA = await budget('1000000');
      budgetB = await budget('500000', other);
      const fromB = await approvedPlan(undefined, otherSite, users.SE_OTHER, users.PJ_OTHER);
      a = await submitted(from);
      b = await must(201, 'POST', '/site-requests', users.SE_OTHER, body(fromB, '10'));
      expect((await act(b, 'submit', users.SE_OTHER)).status).toBe(200);
    });

    const read = (path, as) => must(200, 'GET', path, as);
    const noFigures = (request, who) => {
      expect(request, who).not.toHaveProperty('expectedValue');
      expect(request, who).not.toHaveProperty('budget');
      for (const line of request.lines) expect(line, who).not.toHaveProperty('expectedPrice');
      expect(JSON.stringify(request), who).not.toMatch(OF_A);
    };

    const toStatus = {
      SUBMITTED: async () => {},
      APPROVED: async () => {
        expect((await act(a, 'approve', users.PJ)).status).toBe(200);
        expect((await act(b, 'approve', users.PJ_OTHER)).status).toBe(200);
      },
      CLOSED: async () => {
        await toStatus.APPROVED();
        expect((await act(a, 'close', users.PJ, { reason: 'x' })).status).toBe(200);
        expect((await act(b, 'close', users.PJ_OTHER, { reason: 'x' })).status).toBe(200);
      },
    };

    describe.each(Object.keys(toStatus))('a request that is %s', (status) => {
      beforeEach(() => toStatus[status]());

      it.each(['sepj', 'pmpj'])('gives %s no figure of project A, in details or list', async (who) => {
        const details = await read(`/site-requests/${a.id}`, two[who]);
        expect(details.status).toBe(status);
        noFigures(details, who);
        const list = await read('/site-requests', two[who]);
        noFigures(list.find((entry) => entry.id === a.id), who);
        const budgets = await read('/budgets', two[who]);
        expect(JSON.stringify(budgets.filter((entry) => entry.id === budgetA.id))).not.toMatch(
          /"(committed|used|available)"/,
        );
      });

      it.each(['sepj', 'pmpj'])('still gives %s the figures of project B', async (who) => {
        const details = await read(`/site-requests/${b.id}`, two[who]);
        expect(details.lines[0].expectedPrice).toBe('1900.00');
        expect(details.expectedValue).toBe('19000.00');
        if (status === 'SUBMITTED') expect(details.budget).toEqual({ approved: true, available: '500000.00' });
        const list = await read('/budgets', two[who]);
        expect(list.find((entry) => entry.id === budgetB.id).position).not.toBeNull();
        expect((await read(`/budgets/${budgetB.id}`, two[who])).position).not.toBeNull();
      });

      it('keeps what design/03 gives PJ, FM, AU and FO, and gives PM alone no position', async () => {
        for (const role of ['PJ', 'FM', 'AU']) {
          const details = await read(`/site-requests/${a.id}`, users[role]);
          expect(details.lines[0].expectedPrice, role).toBe('1900.00');
          expect(details.expectedValue, role).toBe('380000.00');
          if (status === 'SUBMITTED') {
            expect(details.budget, role).toEqual({ approved: true, available: '1000000.00' });
          }
        }
        for (const role of ['PJ', 'FO', 'FM', 'AU']) {
          const list = await read('/budgets', users[role]);
          expect(list.find((entry) => entry.id === budgetA.id).position, role).not.toBeNull();
          expect((await read(`/budgets/${budgetA.id}`, users[role])).position, role).not.toBeNull();
        }
        noFigures(await read(`/site-requests/${a.id}`, users.PM), 'PM');
        expect((await read(`/budgets/${budgetA.id}`, users.PM)).position).toBeNull();
        expect((await read('/budgets', users.PM)).map((entry) => entry.position)).toEqual([null, null]);
      });
    });

    it('gives PM with PJ elsewhere the budget of A without its position, and SE with PJ elsewhere nothing', async () => {
      expect((await read(`/budgets/${budgetA.id}`, two.pmpj)).position).toBeNull();
      expect((await send('GET', `/budgets/${budgetA.id}`, two.sepj)).status).toBe(404);
      expect((await read('/budgets', two.sepj)).map((entry) => entry.id)).toEqual([budgetB.id]);
    });

    it('puts no figure into the answer of any step on a request', async () => {
      const clean = (answer, step) => {
        expect(answer.status, `${step}: ${answer.text}`).toBeLessThan(300);
        expect(answer.text, step).not.toMatch(/1900\.00|380000|620000|1000000|expected|budget/i);
      };
      clean(await act(a, 'reject', users.PJ, { reason: 'Fewer' }), 'reject');
      clean(
        await send('PATCH', `/site-requests/${a.id}`, two.sepj, {
          version: await version('siteRequests', a.id),
          lines: [{ planLineId: from.lines[0].id, quantity: '200' }],
        }),
        'edit',
      );
      clean(await act(a, 'submit', two.sepj), 'submit');
      clean(await act(a, 'approve', users.PJ), 'approve');
      clean(await act(a, 'close', users.PJ, { reason: 'x' }), 'close');
      const made = await send('POST', '/site-requests', two.sepj, body(from, '1'));
      clean(made, 'create');
      clean(await act(made.data, 'cancel', two.sepj, { reason: 'x' }), 'cancel');
      const draft = await request(from, '1');
      clean(await send('DELETE', `/site-requests/${draft.id}`, two.sepj, { version: 1 }), 'delete');
    });

    it('puts a position into the answer of a budget step only once it is approved', async () => {
      await db('budgets').deleteMany({});
      const post = async (path, as, data) => {
        const answer = await send('POST', path, as, data);
        expect(answer.status, answer.text).toBeLessThan(300);
        return answer.data;
      };
      const step = async (made, action, as, more = {}) =>
        post(`/budgets/${made.id}/${action}`, as, { version: await version('budgets', made.id), ...more });
      const made = await post('/budgets', users.FO, {
        projectId: mine.id,
        categories: [{ category: 'STEEL', amount: '1000000' }],
      });
      expect(made.position).toBeNull();
      const edited = await must(200, 'PATCH', `/budgets/${made.id}`, users.FO, {
        version: 1,
        categories: [{ category: 'STEEL', amount: '900000' }],
      });
      expect(edited.position).toBeNull();
      expect((await step(made, 'submit', users.FO)).position).toBeNull();
      expect((await step(made, 'reject', users.FM, { reason: 'x' })).position).toBeNull();
      await step(made, 'submit', users.FO);
      expect((await step(made, 'approve', users.FM)).position).toMatchObject({ available: '900000.00' });
      const next = await post('/budgets', users.FO, {
        projectId: other.id,
        categories: [{ category: 'STEEL', amount: '5' }],
      });
      expect((await step(next, 'cancel', users.FO, { reason: 'x' })).position).toBeNull();
    });
  });

  it('records each step in the history of the request', async () => {
    await openStock(cement, '80');
    await budget('1000000');
    const made = await approved(from);
    const read = await must(200, 'GET', `/site-requests/${made.id}`, users.SE);
    expect(read.history.map((entry) => entry.action)).toEqual(['approve', 'submit', 'create']);
  });
});
