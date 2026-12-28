// Purchase requisitions (M1.2), with the real services of every module they use: who may
// do what, what is claimed from a site request's shortage, and that it is given back once.
// Needs Docker.
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { ADMIN, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
const saved = []; // the users as made, to put back after a test changed one
let central;
let north;
let cement; // bags, 0 decimals
let sand; // 2 decimals
let mine; // project with one site
let other;
let site;
const PHASE = 'a1'.repeat(12);

const send = (method, path, as, body, headers) => app.call(method, path, { as, body, headers });
const must = async (status, method, path, as, body, headers) => {
  const answer = await send(method, path, as, body, headers);
  if (answer.status !== status) throw new Error(`${method} ${path}: ${answer.text}`);
  return answer.data;
};
const db = (name) => app.connection.db.collection(name);
const oid = (id) => new mongoose.Types.ObjectId(id);
const one = (name, id) => db(name).findOne({ _id: oid(id) });
const version = async (collection, id) => (await one(collection, id))?.version ?? 1;
let keys = 0;
const newKey = () => `buy-key-${(keys += 1)}-abcdef`;
const audits = (action) => app.audits().countDocuments({ action, result: 'SUCCESS' });

const openStock = (material, quantity) =>
  must(201, 'POST', '/opening-stock', users.WM, { warehouseId: central.id, materialId: material.id, quantity, unitCost: '1900.00' }, {
    'idempotency-key': newKey(),
  });

// An approved site request: a plan, a budget and the request itself, through the real routes.
const siteRequest = async (lines = [[cement, '200']]) => {
  const plan = await must(201, 'POST', '/material-plans', users.SE, {
    siteId: site,
    lines: lines.map(([material]) => ({ phaseId: PHASE, materialId: material.id, quantity: '500', wasteLimit: '5' })),
  });
  const planStep = async (action, as) =>
    must(200, 'POST', `/material-plans/${plan.id}/${action}`, as, { version: await version('materialPlans', plan.id) });
  await planStep('submit', users.SE);
  await planStep('approve', users.PJ);
  const made = await must(201, 'POST', '/site-requests', users.SE, {
    materialPlanId: plan.id,
    warehouseId: central.id,
    priority: 'NORMAL',
    requiredDate: '2027-01-15',
    lines: lines.map(([, quantity], index) => ({ planLineId: plan.lines[index].id, quantity })),
  });
  await requestStep(made, 'submit', users.SE);
  return made;
};
const requestStep = async (record, action, as, more = {}) =>
  must(200, 'POST', `/site-requests/${record.id}/${action}`, as, { version: await version('siteRequests', record.id), ...more }, {
    'idempotency-key': newKey(),
  });
const budget = async (project = mine) => {
  const made = await must(201, 'POST', '/budgets', users.FO, {
    projectId: project.id,
    categories: [
      { category: 'CEMENT_CONCRETE', amount: '5000000' },
      { category: 'AGGREGATES', amount: '5000000' },
    ],
  });
  await must(200, 'POST', `/budgets/${made.id}/submit`, users.FO, { version: await version('budgets', made.id) });
  await must(200, 'POST', `/budgets/${made.id}/approve`, users.FM, { version: await version('budgets', made.id) });
};
// 200 asked and `stock` reserved: the rest is short.
const shortRequest = async (lines, stock = [[cement, '80']]) => {
  for (const [material, quantity] of stock) await openStock(material, quantity);
  await budget();
  const made = await siteRequest(lines);
  await requestStep(made, 'approve', users.PJ);
  return must(200, 'GET', `/site-requests/${made.id}`, users.PJ);
};

const lineOf = async (request, index = 0) => (await one('siteRequests', request.id)).lines[index];
const bought = async (request, index) => (await lineOf(request, index)).requisitionedQuantity;
const claimed = async (made) => (await one('requisitions', made.id)).lines.map((line) => line.claimedQuantity);

const siteBody = (request, quantity = '120', more = {}) => ({
  sourceType: 'SITE_REQUEST',
  siteRequestId: request.id,
  requiredDate: '2027-01-20',
  lines: [{ siteRequestLineId: request.lines[0].id, quantity }],
  ...more,
});
const refillBody = (warehouse = central, quantity = '50', more = {}) => ({
  sourceType: 'REPLENISHMENT',
  warehouseId: warehouse.id,
  requiredDate: '2027-01-20',
  lines: [{ materialId: cement.id, quantity }],
  ...more,
});
const create = (body, as = users.PO) => must(201, 'POST', '/requisitions', as, body);
const WHO = { submit: 'PO', approve: 'PM', reject: 'PM', cancel: 'PM' };
const act = async (record, action, as = users[WHO[action]], more = {}, key = newKey()) =>
  send(
    'POST',
    `/requisitions/${record.id}/${action}`,
    as,
    {
      version: await version('requisitions', record.id),
      ...(['reject', 'cancel'].includes(action) ? { reason: 'Why' } : {}),
      ...more,
    },
    action === 'approve' ? undefined : { 'idempotency-key': key },
  );
const done = async (record, action, as, more) => {
  const answer = await act(record, action, as, more);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};

beforeAll(async () => {
  app = await startAuthApp();
  await app.reset();
  admin = await app.addFirstAdmin();
  central = await must(201, 'POST', '/warehouses', admin, { name: 'Central', address: 'Harbour Road' });
  north = await must(201, 'POST', '/warehouses', admin, { name: 'North', address: 'Hill Street' });
  const project = (name) =>
    must(201, 'POST', '/projects', admin, {
      name, clientName: 'C', location: 'L', startDate: '2026-12-01', site: { name: `${name} site`, address: 'X' },
    });
  mine = await project('Harbour Heights');
  other = await project('Lake View');
  const siteOf = async (made) => String((await db('sites').findOne({ projectId: oid(made.id) }))._id);
  site = await siteOf(mine);
  const otherSite = await siteOf(other);
  await db('sites').updateMany({}, { $set: { phases: [{ _id: oid(PHASE), name: 'Foundation', status: 'ACTIVE', progress: 0 }] } });

  const add = async (key, roles, where) => {
    users[key] = await app.addUser(admin, { email: `${key.toLowerCase()}@example.test`, roles, ...where });
  };
  await add('PO', ['PO']);
  await add('PM', ['PM']);
  await add('BOTH', ['PO', 'PM']);
  await add('FO', ['FO']);
  await add('FM', ['FM']);
  await add('AU', ['AU']);
  await add('SE', ['SE'], { siteIds: [site] });
  await add('SK', ['SK'], { warehouseIds: [central.id] });
  await add('WM', ['WM'], { warehouseIds: [central.id] });
  await add('WM_NORTH', ['WM'], { warehouseIds: [north.id] });
  await add('PJ', ['PJ'], { projectIds: [mine.id] });
  await add('PJ_OTHER', ['PJ'], { projectIds: [other.id] });
  // Two roles with different places: each counts only for itself.
  await add('WM_PJ', ['WM', 'PJ'], { warehouseIds: [north.id], projectIds: [mine.id] });
  await add('SE_PJ', ['SE', 'PJ'], { siteIds: [otherSite], projectIds: [mine.id] });
  users.AD = await app.login(ADMIN.email, ADMIN.password);
  saved.push(...(await db('users').find().toArray()));
}, 300_000);
afterAll(() => app.stop());

beforeEach(async () => {
  const clear = ['materials', 'stockBalances', 'stockMovements', 'costEntries', 'materialCostBalances', 'idempotencyKeys',
    'auditLogs', 'budgets', 'materialPlans', 'siteRequests', 'reservations', 'requisitions'];
  for (const name of clear) await db(name).deleteMany({});
  await db('projects').updateMany({}, { $set: { status: 'ACTIVE' } });
  await db('sites').updateMany({}, { $set: { status: 'ACTIVE' } });
  await db('warehouses').updateMany({}, { $set: { active: true } });
  const material = (name, unit, category, decimals) => must(201, 'POST', '/materials', users.WM, { name, category, unit, decimals });
  cement = await material('Cement', 'BAG', 'CEMENT_CONCRETE', 0);
  sand = await material('Sand', 'M3', 'AGGREGATES', 2);
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const user of saved) await db('users').replaceOne({ _id: user._id }, user);
});

describe('the approved example: 200 asked, 80 reserved, 120 requisitioned', () => {
  let request;
  beforeEach(async () => (request = await shortRequest()));

  it('claims on submit, keeps the claim on approval, and orders nothing', async () => {
    expect(request.lines[0]).toMatchObject({ reserved: '80', shortage: '120' });
    const made = await create(siteBody(request));
    expect(made).toMatchObject({
      number: expect.stringMatching(/^REQ-20\d\d-\d{4}$/),
      status: 'DRAFT',
      sourceType: 'SITE_REQUEST',
      requestNumber: request.number,
      // The server takes the supply warehouse and the project of the request.
      warehouseId: central.id,
      projectId: mine.id,
      lines: [{ materialId: cement.id, quantity: '120', claimed: '0', shortage: '120' }],
    });
    expect(await bought(request)).toBe(0);

    expect((await done(made, 'submit')).status).toBe('SUBMITTED');
    expect(await bought(request)).toBe(120_000);
    expect(await claimed(made)).toEqual([120_000]);
    expect((await must(200, 'GET', `/site-requests/${request.id}`, users.PJ)).lines[0].shortage).toBe('0');

    expect((await done(made, 'approve')).status).toBe('APPROVED');
    const after = await one('requisitions', made.id);
    expect(after.lines[0]).toMatchObject({ claimedQuantity: 120_000, orderedQuantity: 0 });
    expect(await audits('requisition.approve')).toBe(1);
  });

  it('refuses more than the open shortage, at the line and again at submit', async () => {
    const over = await send('POST', '/requisitions', users.PO, siteBody(request, '121'));
    expect(over.error.fieldErrors).toEqual([expect.objectContaining({ field: 'lines.0.quantity', message: 'Only 120 is still short.' })]);
    const first = await create(siteBody(request, '100'));
    const second = await create(siteBody(request, '21'));
    await done(first, 'submit');
    const answer = await act(second, 'submit');
    expect(answer.error).toMatchObject({ code: 'EXCEEDS_REQUEST', message: 'Cement: only 20 is still short.' });
    expect(await bought(request)).toBe(100_000);
    expect(await claimed(second)).toEqual([0]);
  });

  it('gives the claim back once on reject, takes it again, and gives it back on cancel', async () => {
    const made = await create(siteBody(request));
    await done(made, 'submit');
    const sent = { version: await version('requisitions', made.id), reason: 'Too much' };
    const key = newKey();
    const reject = () => send('POST', `/requisitions/${made.id}/reject`, users.PM, sent, { 'idempotency-key': key });
    expect((await reject()).data.status).toBe('DRAFT');
    expect((await reject()).data.status).toBe('DRAFT');
    expect(await bought(request)).toBe(0);
    expect(await claimed(made)).toEqual([0]);
    expect(await audits('requisition.reject')).toBe(1);

    await done(made, 'submit');
    expect(await bought(request)).toBe(120_000);
    await done(made, 'approve');
    expect((await done(made, 'cancel')).status).toBe('CANCELLED');
    expect(await bought(request)).toBe(0);
    expect((await act(made, 'cancel')).error.code).toBe('WRONG_STATUS');
    const copies = await app.audits().find({ action: 'requisition.submit' }).toArray();
    expect(copies).toHaveLength(2);
    expect(copies[0].submittedContent.lines).toEqual([{ material: expect.any(String), quantity: '120' }]);
  });

  it('lets a draft be cancelled and releases nothing', async () => {
    const holder = await create(siteBody(request, '70'));
    await done(holder, 'submit');
    const draft = await create(siteBody(request, '50'));
    await done(draft, 'cancel');
    expect(await bought(request)).toBe(70_000);
  });

  it('allows the shortage although free stock arrived later, and shows that stock', async () => {
    await db('stockBalances').updateOne({ materialId: oid(cement.id) }, { $inc: { onHandQuantity: 200_000 } });
    const made = await create(siteBody(request));
    await done(made, 'submit');
    for (const who of ['PO', 'PM', 'WM']) {
      const view = await must(200, 'GET', `/requisitions/${made.id}`, users[who]);
      expect(view.lines[0].available, who).toBe('200');
    }
    for (const who of ['PJ', 'SK', 'FM', 'AU', 'WM_PJ']) {
      const view = await must(200, 'GET', `/requisitions/${made.id}`, users[who]);
      expect(view.lines[0], who).not.toHaveProperty('available');
    }
  });

  it('shows no price and no budget figure, and never checks the budget', async () => {
    const made = await create(siteBody(request));
    await done(made, 'submit');
    await db('budgets').deleteMany({});
    await done(made, 'approve');
    const answers = [
      await send('GET', `/requisitions/${made.id}`, users.PM),
      await send('GET', '/requisitions', users.FM),
    ];
    for (const answer of answers) expect(answer.text).not.toMatch(/price|budget|cents|amount|1900/i);
  });

  it('refuses a warehouse sent by the client, on a new one and on an edit', async () => {
    const answer = await send('POST', '/requisitions', users.PO, siteBody(request, '120', { warehouseId: north.id }));
    expect(answer.status).toBe(422);
    expect(await db('requisitions').countDocuments()).toBe(0);
    const made = await create(siteBody(request));
    const edit = await send('PATCH', `/requisitions/${made.id}`, users.PO, { version: 1, warehouseId: north.id });
    expect(edit.error.fieldErrors[0].field).toBe('warehouseId');
    expect(String((await one('requisitions', made.id)).warehouseId)).toBe(central.id);
  });

  it('takes only lines of its own request, each material once', async () => {
    const second = await siteRequest([[cement, '10']]);
    await requestStep(second, 'approve', users.PJ);
    const foreign = (await must(200, 'GET', `/site-requests/${second.id}`, users.PJ)).lines[0].id;
    const mixed = await send('POST', '/requisitions', users.PO, {
      ...siteBody(request),
      lines: [{ siteRequestLineId: request.lines[0].id, quantity: '1' }, { siteRequestLineId: foreign, quantity: '1' }],
    });
    expect(mixed.error.fieldErrors[0].field).toBe('lines.1.siteRequestLineId');
    const twice = await send('POST', '/requisitions', users.PO, {
      ...siteBody(request),
      lines: [
        { siteRequestLineId: request.lines[0].id, quantity: '1' },
        { siteRequestLineId: request.lines[0].id, quantity: '1' },
      ],
    });
    expect(twice.error.fieldErrors[0].field).toBe('lines.1.materialId');
    const material = await send('POST', '/requisitions', users.PO, {
      ...siteBody(request),
      lines: [{ siteRequestLineId: request.lines[0].id, materialId: sand.id, quantity: '1' }],
    });
    expect(material.error.fieldErrors[0].field).toBe('lines.0.materialId');
    for (const lines of [[], Array(21).fill({ siteRequestLineId: request.lines[0].id, quantity: '1' })]) {
      expect((await send('POST', '/requisitions', users.PO, { ...siteBody(request), lines })).status).toBe(422);
    }
    for (const quantity of ['0', '-1', '1.5', 'x']) {
      expect((await send('POST', '/requisitions', users.PO, siteBody(request, quantity))).status, quantity).toBe(422);
    }
  });

  it('refuses a status, a claim or a number from the client', async () => {
    for (const more of [{ status: 'APPROVED' }, { number: 'REQ-1' }, { projectId: other.id }]) {
      expect((await send('POST', '/requisitions', users.PO, siteBody(request, '1', more))).status).toBe(422);
    }
    const line = { siteRequestLineId: request.lines[0].id, quantity: '1', claimedQuantity: '1' };
    expect((await send('POST', '/requisitions', users.PO, { ...siteBody(request), lines: [line] })).status).toBe(422);
  });

  it('buys only for an approved request', async () => {
    const waiting = await siteRequest([[cement, '10']]);
    const view = await must(200, 'GET', `/site-requests/${waiting.id}`, users.PJ);
    const answer = await send('POST', '/requisitions', users.PO, siteBody(view, '1'));
    expect(answer.error.code).toBe('WRONG_STATUS');
  });

  describe('closing the site request', () => {
    it('ends the claims of its requisitions, once, and only its own (F076)', async () => {
      const submitted = await create(siteBody(request, '70'));
      await done(submitted, 'submit');
      const approved = await create(siteBody(request, '30'));
      await done(approved, 'submit');
      await done(approved, 'approve');
      const draft = await create(siteBody(request, '20'));
      const refill = await create(refillBody());
      await done(refill, 'submit');

      await requestStep(request, 'close', users.PJ, { reason: 'Stopped' });
      expect(await bought(request)).toBe(0);
      expect(await claimed(submitted)).toEqual([0]);
      expect(await claimed(approved)).toEqual([0]);
      expect((await one('requisitions', approved.id)).status).toBe('APPROVED');
      expect((await one('requisitions', draft.id)).lines[0].allocationEnded).toBe(true);
      expect((await one('requisitions', refill.id)).lines[0].allocationEnded).toBe(false);
      expect((await must(200, 'GET', `/requisitions/${submitted.id}`, users.PM)).requestClosed).toBe(true);

      // It cannot be approved, submitted or edited; returning and cancelling release nothing.
      expect((await act(submitted, 'approve')).error.code).toBe('WRONG_STATUS');
      expect((await act(draft, 'submit')).error.code).toBe('WRONG_STATUS');
      const edit = await send('PATCH', `/requisitions/${draft.id}`, users.PO, {
        version: await version('requisitions', draft.id),
        requiredDate: '2027-02-01',
      });
      expect(edit.error.code).toBe('WRONG_STATUS');
      expect((await done(submitted, 'reject')).status).toBe('DRAFT');
      expect((await done(approved, 'cancel')).status).toBe('CANCELLED');
      expect(await bought(request)).toBe(0);
      // A draft that was never submitted can also be cancelled or deleted (D126).
      await must(200, 'DELETE', `/requisitions/${draft.id}`, users.PO, { version: await version('requisitions', draft.id) });
      expect(await one('requisitions', draft.id)).toBeNull();
    });

    it('keeps the claims when closing fails at the last step', async () => {
      const made = await create(siteBody(request));
      await done(made, 'submit');
      const write = AuditService.prototype.write;
      vi.spyOn(AuditService.prototype, 'write').mockImplementation(function (entry, session) {
        if (entry.action === 'siteRequest.close') throw new Error('the audit log is down');
        return write.call(this, entry, session);
      });
      const answer = await send('POST', `/site-requests/${request.id}/close`, users.PJ, {
        version: await version('siteRequests', request.id), reason: 'Stopped',
      }, { 'idempotency-key': newKey() });
      expect(answer.status).toBe(500);
      expect(await claimed(made)).toEqual([120_000]);
      expect(await bought(request)).toBe(120_000);
    });
  });

  it.each(['submit', 'reject', 'cancel'])('leaves nothing saved when the last step of %s fails', async (action) => {
    const made = await create(siteBody(request));
    if (action !== 'submit') await done(made, 'submit');
    if (action === 'cancel') await done(made, 'approve');
    const before = [await one('requisitions', made.id), await one('siteRequests', request.id)];
    const write = AuditService.prototype.write;
    vi.spyOn(AuditService.prototype, 'write').mockImplementation(function (entry, session) {
      if (entry.action === `requisition.${action}`) throw new Error('the audit log is down');
      return write.call(this, entry, session);
    });
    const key = newKey();
    expect((await act(made, action, undefined, {}, key)).status).toBe(500);
    expect([await one('requisitions', made.id), await one('siteRequests', request.id)]).toEqual(before);
    vi.restoreAllMocks();
    expect((await act(made, action, undefined, {}, key)).status).toBe(200);
  });

  describe('two people at the same moment', () => {
    it('never claims more than the open shortage', async () => {
      const first = await create(siteBody(request, '70'));
      const second = await create(siteBody(request, '70'), users.WM);
      const answers = await Promise.all([act(first, 'submit'), act(second, 'submit', users.WM)]);
      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
      expect(answers.find((answer) => answer.status === 409).error.code).toBe('EXCEEDS_REQUEST');
      expect(await bought(request)).toBe(70_000);
    });

    it('approves once', async () => {
      const made = await create(siteBody(request));
      await done(made, 'submit');
      const answers = await Promise.all([act(made, 'approve'), act(made, 'approve', users.BOTH)]);
      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
      expect(await audits('requisition.approve')).toBe(1);
    });

    it('releases once when it is returned while the request is closed', async () => {
      const made = await create(siteBody(request));
      await done(made, 'submit');
      const close = async () =>
        send('POST', `/site-requests/${request.id}/close`, users.PJ, {
          version: await version('siteRequests', request.id), reason: 'Stopped',
        }, { 'idempotency-key': newKey() });
      const [returned, closed] = await Promise.all([act(made, 'reject'), close()]);
      expect([200, 409]).toContain(returned.status);
      expect([200, 409]).toContain(closed.status);
      expect(await bought(request)).toBe((await claimed(made))[0]);
    });

    it('counts a repeated submit once', async () => {
      const made = await create(siteBody(request));
      const sent = { version: 1 };
      const key = newKey();
      const submit = () => send('POST', `/requisitions/${made.id}/submit`, users.PO, sent, { 'idempotency-key': key });
      const answers = await Promise.all([submit(), submit()]);
      expect(answers.map((answer) => answer.status).filter((status) => status === 200).length).toBeGreaterThan(0);
      expect((await submit()).data).toMatchObject({ status: 'SUBMITTED' });
      expect(await bought(request)).toBe(120_000);
      expect(await audits('requisition.submit')).toBe(1);
    });
  });
});

describe('rules of a requisition', () => {
  it('is a refill with no project, for one warehouse', async () => {
    const made = await create(refillBody(), users.WM);
    expect(made).toMatchObject({
      sourceType: 'REPLENISHMENT', siteRequestId: null, projectId: null, warehouseId: central.id,
      lines: [{ quantity: '50', shortage: null, siteRequestLineId: null }],
    });
    await done(made, 'submit', users.WM);
    await done(made, 'approve');
    expect((await one('materials', cement.id)).useCount).toBeGreaterThan(0);
    expect(await app.services.requisitionRecords.getUnorderedRefill(central.id, cement.id)).toEqual({ unorderedQuantity: 50_000 });
    for (const [body, field] of [
      [{ ...refillBody(), siteRequestId: central.id }, undefined],
      [{ ...refillBody(), lines: [{ materialId: cement.id, quantity: '1', siteRequestLineId: central.id }] }, undefined],
    ]) {
      expect((await send('POST', '/requisitions', users.PO, body)).status, field).toBe(422);
    }
  });

  it('may be edited while it is a draft, and every editor is remembered', async () => {
    const made = await create(refillBody());
    const after = await must(200, 'PATCH', `/requisitions/${made.id}`, users.WM, {
      version: 1,
      warehouseId: central.id,
      lines: [{ materialId: cement.id, quantity: '60' }],
    });
    expect(after).toMatchObject({ version: 2, requiredDate: '2027-01-20', lines: [{ quantity: '60' }] });
    // A warehouse of somebody else is not found.
    expect((await send('PATCH', `/requisitions/${made.id}`, users.WM, { version: 2, warehouseId: north.id })).status).toBe(404);
    await done(made, 'submit');
    expect((await send('PATCH', `/requisitions/${made.id}`, users.PO, { version: 3 })).error.code).toBe('WRONG_STATUS');
  });

  it('deletes only a draft that was never submitted', async () => {
    const made = await create(refillBody());
    const remove = async () =>
      send('DELETE', `/requisitions/${made.id}`, users.PO, { version: await version('requisitions', made.id) });
    await done(made, 'submit');
    await done(made, 'reject');
    expect((await remove()).error.code).toBe('WRONG_STATUS');
    const fresh = await create(refillBody());
    await must(200, 'DELETE', `/requisitions/${fresh.id}`, users.PO, { version: 1 });
    expect(await one('requisitions', fresh.id)).toBeNull();
    expect(await audits('requisition.delete')).toBe(1);
  });

  it('is not approved by who prepared, submitted or edited it', async () => {
    const own = await create(refillBody(), users.BOTH);
    await done(own, 'submit');
    expect((await act(own, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON');

    const sentByBoth = await create(refillBody());
    await done(sentByBoth, 'submit', users.BOTH);
    expect((await act(sentByBoth, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON');

    const edited = await create(refillBody());
    await must(200, 'PATCH', `/requisitions/${edited.id}`, users.BOTH, { version: 1, requiredDate: '2027-02-01' });
    await done(edited, 'submit');
    expect((await act(edited, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON');
    expect((await must(200, 'GET', `/requisitions/${edited.id}`, users.BOTH)).youWorkedOnIt).toBe(true);
    await done(edited, 'approve');
  });

  it('needs the version that the person saw, and a key where the step claims or releases', async () => {
    const made = await create(refillBody());
    for (const [method, path, as, body] of [
      ['PATCH', '', users.PO, { version: 9, requiredDate: '2027-02-01' }],
      ['DELETE', '', users.PO, { version: 9 }],
      ['POST', '/submit', users.PO, { version: 9 }],
      ['POST', '/cancel', users.PM, { version: 9, reason: 'Why' }],
    ]) {
      const answer = await send(method, `/requisitions/${made.id}${path}`, as, body, { 'idempotency-key': newKey() });
      expect(answer.error.code, `${method} ${path}`).toBe('OLD_VERSION');
    }
    await done(made, 'submit');
    for (const action of ['approve', 'reject']) {
      expect((await act(made, action, users.PM, { version: 1 })).error.code, action).toBe('OLD_VERSION');
    }
    for (const action of ['submit', 'reject', 'cancel']) {
      const answer = await send('POST', `/requisitions/${made.id}/${action}`, users[WHO[action]], {
        version: 2, ...(action === 'submit' ? {} : { reason: 'Why' }),
      });
      expect(answer.status, action).toBe(422);
    }
    expect((await act(made, 'reject', users.PM, { reason: ' ' })).status).toBe(422);
  });

  it('blocks submit and approve on hold or for inactive records, but not reject, cancel or a refill on hold', async () => {
    const request = await shortRequest();
    const draft = await create(siteBody(request, '20'));
    const waiting = await create(siteBody(request, '100'));
    await done(waiting, 'submit');
    for (const [collection, id, off, on] of [
      ['projects', mine.id, { status: 'ON_HOLD' }, { status: 'ACTIVE' }],
      ['warehouses', central.id, { active: false }, { active: true }],
      ['materials', cement.id, { active: false }, { active: true }],
    ]) {
      await db(collection).updateOne({ _id: oid(id) }, { $set: off });
      expect((await act(draft, 'submit')).error.code, collection).toBe('WRONG_STATUS');
      expect((await act(waiting, 'approve')).error.code, collection).toBe('WRONG_STATUS');
      // Editing a draft is always possible.
      await must(200, 'PATCH', `/requisitions/${draft.id}`, users.PO, {
        version: await version('requisitions', draft.id),
        lines: [{ siteRequestLineId: request.lines[0].id, quantity: '20' }],
      });
      await db(collection).updateOne({ _id: oid(id) }, { $set: on });
    }
    await db('projects').updateOne({ _id: oid(mine.id) }, { $set: { status: 'ON_HOLD' } });
    const refill = await create(refillBody());
    await done(refill, 'submit');
    await done(refill, 'approve');
    await done(waiting, 'reject');
    await done(draft, 'cancel');
    expect(await bought(request)).toBe(0);
  });

  it('keeps an unchanged inactive warehouse and material of a draft; a new one must be active (D61)', async () => {
    const draft = await create(refillBody());
    const edit = async (body) =>
      send('PATCH', `/requisitions/${draft.id}`, users.PO, { version: await version('requisitions', draft.id), ...body });
    const lines = (material) => [{ materialId: material.id, quantity: '7' }];
    await db('warehouses').updateOne({ _id: oid(central.id) }, { $set: { active: false } });
    await db('materials').updateOne({ _id: oid(cement.id) }, { $set: { active: false } });

    // The form sends the warehouse and the lines, changed or not.
    const kept = await edit({ warehouseId: central.id, requiredDate: '2027-02-01', lines: lines(cement) });
    expect(kept.status, kept.text).toBe(200);
    expect((await act(draft, 'submit')).error.code).toBe('WRONG_STATUS');

    // A newly chosen one must be active.
    await db('materials').updateOne({ _id: oid(sand.id) }, { $set: { active: false } });
    expect((await edit({ lines: lines(sand) })).error.code).toBe('WRONG_STATUS');
    await db('warehouses').updateOne({ _id: oid(north.id) }, { $set: { active: false } });
    expect((await edit({ warehouseId: north.id })).error.code).toBe('WRONG_STATUS');
  });

  it('refuses a new refill for an inactive warehouse or material, but an old draft can be edited', async () => {
    const draft = await create(refillBody());
    await db('materials').updateOne({ _id: oid(cement.id) }, { $set: { active: false } });
    expect((await send('POST', '/requisitions', users.PO, refillBody())).error.code).toBe('WRONG_STATUS');
    await must(200, 'PATCH', `/requisitions/${draft.id}`, users.PO, { version: 1, lines: [{ materialId: cement.id, quantity: '5' }] });
    await db('materials').updateOne({ _id: oid(cement.id) }, { $set: { active: true } });
    await db('warehouses').updateOne({ _id: oid(central.id) }, { $set: { active: false } });
    expect((await send('POST', '/requisitions', users.PO, refillBody())).error.code).toBe('WRONG_STATUS');
  });
});

describe('who may see and do what (design/03)', () => {
  let request;
  let ofMine; // SUBMITTED, for the site request
  let refill; // SUBMITTED, central
  let refillNorth;
  beforeEach(async () => {
    request = await shortRequest();
    ofMine = await create(siteBody(request));
    refill = await create(refillBody());
    refillNorth = await create(refillBody(north));
    for (const made of [ofMine, refill, refillNorth]) await done(made, 'submit');
  });

  it.each([
    ['PO', ['ofMine', 'refill', 'refillNorth'], true, false],
    ['PM', ['ofMine', 'refill', 'refillNorth'], false, true],
    ['FM', ['ofMine', 'refill', 'refillNorth'], false, false],
    ['AU', ['ofMine', 'refill', 'refillNorth'], false, false],
    ['SK', ['ofMine', 'refill'], false, false],
    ['WM', ['ofMine', 'refill'], true, false],
    ['WM_NORTH', ['refillNorth'], true, false],
    // Only a project manager sees no refill (D125).
    ['PJ', ['ofMine'], false, false],
    ['PJ_OTHER', [], false, false],
    ['WM_PJ', ['ofMine', 'refillNorth'], true, false],
    ['SE_PJ', ['ofMine'], false, false],
    ['SE', null, false, false],
    ['FO', null, false, false],
    ['AD', null, false, false],
  ])('%s', async (who, sees, prepares, approves) => {
    const all = { ofMine, refill, refillNorth };
    const list = await send('GET', '/requisitions', users[who]);
    if (sees === null) expect(list.status).toBe(403);
    else expect(list.data.map((item) => item.id).sort()).toEqual(sees.map((name) => all[name].id).sort());
    for (const [name, record] of Object.entries(all)) {
      const answer = await send('GET', `/requisitions/${record.id}`, users[who]);
      expect(answer.status, name).toBe(sees === null ? 403 : sees.includes(name) ? 200 : 404);
    }
    const made = await send('POST', '/requisitions', users[who], refillBody(who === 'WM_NORTH' || who === 'WM_PJ' ? north : central));
    expect(made.status).toBe(prepares ? 201 : 403);
    const approval = await act(refill, 'approve', users[who]);
    expect(approval.status).toBe(approves ? 200 : 403);
  });

  it('does not let a warehouse manager prepare or edit for another warehouse', async () => {
    for (const who of ['WM_NORTH', 'WM_PJ']) {
      for (const body of [siteBody(request, '1'), refillBody()]) {
        expect((await send('POST', '/requisitions', users[who], body)).status, who).toBe(404);
      }
    }
    // WM_PJ reads it as project manager, and may not change it as warehouse manager.
    await done(ofMine, 'reject');
    const edit = await send('PATCH', `/requisitions/${ofMine.id}`, users.WM_PJ, {
      version: await version('requisitions', ofMine.id),
      requiredDate: '2027-02-01',
    });
    expect(edit.status).toBe(404);
    expect((await act(ofMine, 'submit', users.WM_PJ)).status).toBe(404);
    const view = await must(200, 'GET', `/requisitions/${ofMine.id}`, users.WM_PJ);
    expect(view.lines[0]).not.toHaveProperty('available');
  });
});

// D115: a saved answer is given only to somebody who still has access.
describe.each([
  ['submit', 'WM', 'SUBMITTED'],
  ['reject', 'PM', 'DRAFT'],
  ['cancel', 'PM', 'CANCELLED'],
])('a repeated %s after access was removed', (action, who, status) => {
  let made;
  let repeat;
  beforeEach(async () => {
    made = await create(refillBody());
    if (action !== 'submit') await done(made, 'submit');
    if (action === 'cancel') await done(made, 'approve');
    const key = newKey();
    const sent = { version: await version('requisitions', made.id), ...(action === 'submit' ? {} : { reason: 'Why' }) };
    repeat = () => send('POST', `/requisitions/${made.id}/${action}`, users[who], sent, { 'idempotency-key': key });
    expect((await repeat()).data.status).toBe(status);
  });

  it('gives the first answer again, with one effect', async () => {
    expect((await repeat()).data).toMatchObject({ id: made.id, status });
    expect(await audits(`requisition.${action}`)).toBe(1);
  });

  it('refuses without the role, and shows nothing saved', async () => {
    await db('users').updateOne({ _id: oid(users[who].id) }, { $set: { roles: ['FO'], warehouseIds: [] } });
    const answer = await repeat();
    expect(answer.status).toBe(403);
    expect(answer.text).not.toContain(made.id);
  });
});

it('refuses a repeated submit after the warehouse was taken away (D115)', async () => {
  const made = await create(refillBody());
  const key = newKey();
  const submit = () =>
    send('POST', `/requisitions/${made.id}/submit`, users.WM, { version: 1 }, { 'idempotency-key': key });
  expect((await submit()).data.status).toBe('SUBMITTED');
  await db('users').updateOne({ _id: oid(users.WM.id) }, { $set: { warehouseIds: [] } });
  const answer = await submit();
  expect(answer.status).toBe(404);
  expect(answer.text).not.toContain(made.id);
  expect(await audits('requisition.submit')).toBe(1);
});
