// Requests for quotation (M1.3), with the real services of every module they use: who may
// do what, one open request for each requisition line, and that a cancellation, a closing
// site request and two officers cannot pass each other. Needs Docker.
import { businessDay } from '@constructflow/shared/src/dates.js';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { MaterialRecords } from '../../src/modules/inventory/index.js';
import { SupplierRecords } from '../../src/modules/procurement/index.js';
import { ADMIN, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
let central;
let mine;
let site;
let cement;
let sand;
let lanka; // suppliers
let steel;
const PHASE = 'a1'.repeat(12);
const YESTERDAY = new Date('2020-01-01');
const today = () => businessDay();
const LATER = '2030-01-31';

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
const newKey = () => `rfq-key-${(keys += 1)}-abcdef`;
const audits = (action) => app.audits().countDocuments({ action, result: 'SUCCESS' });
const set = (collection, id, values) => db(collection).updateOne({ _id: oid(id) }, { $set: values });

// ---- requisitions, through the real routes ----
const keyed = async (collection, path, record, action, as, more = {}) =>
  send('POST', `${path}/${record.id}/${action}`, as, { version: await version(collection, record.id), ...more }, {
    'idempotency-key': newKey(),
  });
const requisitionStep = (record, action, as, more) => keyed('requisitions', '/requisitions', record, action, as, more);
const step = async (...given) => {
  const answer = await keyed(...given);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};
const approve = async (requisition) => {
  await step('requisitions', '/requisitions', requisition, 'submit', users.PO);
  await step('requisitions', '/requisitions', requisition, 'approve', users.PM);
  return must(200, 'GET', `/requisitions/${requisition.id}`, users.PM);
};
// An approved refill of cement and sand: no project.
const refill = async () =>
  approve(
    await must(201, 'POST', '/requisitions', users.PO, {
      sourceType: 'REPLENISHMENT',
      warehouseId: central.id,
      requiredDate: LATER,
      lines: [
        { materialId: cement.id, quantity: '50' },
        { materialId: sand.id, quantity: '2.50' },
      ],
    }),
  );

// An approved requisition for an approved site request with nothing in stock.
const siteRequisition = async () => {
  const budget = await must(201, 'POST', '/budgets', users.FO, {
    projectId: mine.id,
    categories: [{ category: 'CEMENT_CONCRETE', amount: '5000000' }],
  });
  await step('budgets', '/budgets', budget, 'submit', users.FO);
  await step('budgets', '/budgets', budget, 'approve', users.FM);
  const plan = await must(201, 'POST', '/material-plans', users.SE, {
    siteId: site,
    lines: [{ phaseId: PHASE, materialId: cement.id, quantity: '500', wasteLimit: '5' }],
  });
  await step('materialPlans', '/material-plans', plan, 'submit', users.SE);
  await step('materialPlans', '/material-plans', plan, 'approve', users.PJ);
  const request = await must(201, 'POST', '/site-requests', users.SE, {
    materialPlanId: plan.id,
    warehouseId: central.id,
    priority: 'NORMAL',
    requiredDate: LATER,
    lines: [{ planLineId: plan.lines[0].id, quantity: '100' }],
  });
  await step('siteRequests', '/site-requests', request, 'submit', users.SE);
  // Nothing was ever bought, so the approver estimates the price (D54).
  await step('siteRequests', '/site-requests', request, 'approve', users.PJ, {
    estimates: [{ lineId: request.lines[0].id, price: '1900.00' }],
  });
  const view = await must(200, 'GET', `/site-requests/${request.id}`, users.PJ);
  const requisition = await approve(
    await must(201, 'POST', '/requisitions', users.PO, {
      sourceType: 'SITE_REQUEST',
      siteRequestId: request.id,
      requiredDate: LATER,
      lines: [{ siteRequestLineId: view.lines[0].id, quantity: '100' }],
    }),
  );
  return { request, requisition };
};
const closeRequest = async (request) =>
  send('POST', `/site-requests/${request.id}/close`, users.PJ, { version: await version('siteRequests', request.id), reason: 'Stopped' }, {
    'idempotency-key': newKey(),
  });

// ---- requests for quotation ----
const body = (requisition, more = {}) => ({
  requisitionId: requisition.id,
  supplierIds: [lanka.id],
  dueDate: LATER,
  lineIds: requisition.lines.map((line) => line.id),
  ...more,
});
const post = (requisition, more, as = users.PO) => send('POST', '/rfqs', as, body(requisition, more));
const create = (requisition, more) => must(201, 'POST', '/rfqs', users.PO, body(requisition, more));
const act = async (rfq, action, as = users.PO, more = {}) =>
  send('POST', `/rfqs/${rfq.id}/${action}`, as, {
    version: await version('rfqs', rfq.id),
    ...(action === 'send' ? {} : { reason: 'Why' }),
    ...more,
  });
const done = async (rfq, action) => {
  const answer = await act(rfq, action);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};
const edit = async (rfq, changes, as = users.PO) =>
  send('PATCH', `/rfqs/${rfq.id}`, as, { version: await version('rfqs', rfq.id), ...changes });
const weights = async (rfq, values, as = users.PM) =>
  send('PUT', `/rfqs/${rfq.id}/weights`, as, {
    version: await version('rfqs', rfq.id),
    price: 40,
    delivery: 40,
    quality: 20,
    ...values,
  });
// Runs `other` once, in the middle of an open transaction of the first action.
const during = (prototype, method, when, other) => {
  const real = prototype[method];
  const result = {};
  let ran = false;
  vi.spyOn(prototype, method).mockImplementation(async function (...given) {
    const value = await real.apply(this, given);
    if (!ran && when(...given)) {
      ran = true;
      result.answer = await other();
    }
    return value;
  });
  return result;
};
const openRfqs = () => db('rfqs').countDocuments({ status: { $in: ['DRAFT', 'SENT'] } });

beforeAll(async () => {
  app = await startAuthApp();
  await app.reset();
  admin = await app.addFirstAdmin();
  central = await must(201, 'POST', '/warehouses', admin, { name: 'Central', address: 'Harbour Road' });
  mine = await must(201, 'POST', '/projects', admin, {
    name: 'Harbour Heights', clientName: 'C', location: 'L', startDate: '2026-12-01', site: { name: 'Tower', address: 'X' },
  });
  site = String((await db('sites').findOne({ projectId: oid(mine.id) }))._id);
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
  await add('PJ', ['PJ'], { projectIds: [mine.id] });
  users.AD = await app.login(ADMIN.email, ADMIN.password);
}, 300_000);
afterAll(() => app.stop());

beforeEach(async () => {
  const clear = ['materials', 'suppliers', 'stockBalances', 'stockMovements', 'costEntries', 'materialCostBalances',
    'idempotencyKeys', 'auditLogs', 'budgets', 'materialPlans', 'siteRequests', 'reservations', 'requisitions', 'rfqs'];
  for (const name of clear) await db(name).deleteMany({});
  await db('projects').updateMany({}, { $set: { status: 'ACTIVE' } });
  await db('warehouses').updateMany({}, { $set: { active: true } });
  const material = (name, unit, category, decimals) => must(201, 'POST', '/materials', users.WM, { name, category, unit, decimals });
  cement = await material('Cement', 'BAG', 'CEMENT_CONCRETE', 0);
  sand = await material('Sand', 'M3', 'AGGREGATES', 2);
  const supplier = (name, category) =>
    must(201, 'POST', '/suppliers', users.PO, { name, contactName: 'A', phone: '011 234 5678', categories: [category] });
  lanka = await supplier('Lanka Cement', 'CEMENT_CONCRETE');
  steel = await supplier('City Steel', 'STEEL');
});
afterEach(() => vi.restoreAllMocks());

describe('a new request for quotation', () => {
  let requisition;
  beforeEach(async () => (requisition = await refill()));

  it('copies the chosen lines with their full quantity, with weights 50/30/20 and no cost', async () => {
    // A supplier of another category may be invited (D132).
    const made = await create(requisition, { supplierIds: [lanka.id, steel.id], dueDate: today() });
    expect(made).toMatchObject({
      number: expect.stringMatching(/^RFQ-20\d\d-\d{4}$/),
      status: 'DRAFT',
      requisitionNumber: requisition.number,
      warehouseName: 'Central',
      dueDate: today(),
      weights: { price: 50, delivery: 30, quality: 20 },
      weightsLocked: false,
      suppliers: [{ name: 'Lanka Cement' }, { name: 'City Steel' }],
      lines: [{ quantity: '50' }, { quantity: '2.50' }],
    });
    expect(JSON.stringify(made)).not.toMatch(/price"?:\s*"|cents|budget|cost|expected/i);
    // Nothing is claimed or released.
    const stored = await one('requisitions', requisition.id);
    expect(stored.lines.map((line) => [line.claimedQuantity, line.orderedQuantity])).toEqual([[0, 0], [0, 0]]);
    expect(stored.version).toBe(requisition.version);
    expect(await audits('rfq.create')).toBe(1);
  });

  it('refuses a status, a quantity, weights or a number from the client', async () => {
    for (const more of [{ status: 'SENT' }, { number: 'RFQ-1' }, { weights: { price: 100 } }, { lines: [{ quantity: '1' }] }]) {
      expect((await post(requisition, more)).status, JSON.stringify(more)).toBe(422);
    }
    expect(await db('rfqs').countDocuments()).toBe(0);
  });

  it('needs at least one supplier and line, each once, active and of this requisition', async () => {
    const line = requisition.lines[0].id;
    for (const [more, status] of [
      [{ supplierIds: [] }, 422],
      [{ supplierIds: [lanka.id, lanka.id] }, 422],
      [{ lineIds: [] }, 422],
      [{ lineIds: [line, line] }, 422],
      [{ lineIds: [lanka.id] }, 422],
      [{ supplierIds: [requisition.id] }, 404],
    ]) {
      expect((await post(requisition, more)).status, JSON.stringify(more)).toBe(status);
    }
    await set('suppliers', steel.id, { active: false });
    expect((await post(requisition, { supplierIds: [lanka.id, steel.id] })).error.code).toBe('WRONG_STATUS');
  });

  it('refuses a due date before today in Sri Lanka, also when it is changed (D131)', async () => {
    const past = await post(requisition, { dueDate: '2020-01-01' });
    expect(past.error.fieldErrors).toEqual([{ field: 'dueDate', message: 'The due date is today or later.' }]);
    const made = await create(requisition);
    expect((await edit(made, { dueDate: '2020-01-01' })).status).toBe(422);
    // A draft whose date has passed can be edited, but not sent.
    await set('rfqs', made.id, { dueDate: YESTERDAY });
    const kept = await edit(made, { dueDate: '2020-01-01', supplierIds: [steel.id] });
    expect(kept.status, kept.text).toBe(200);
    expect((await act(made, 'send')).status).toBe(422);
    expect((await edit(made, { dueDate: today() })).status).toBe(200);
    expect((await act(made, 'send')).status).toBe(200);
  });

  it('asks only for an approved requisition', async () => {
    const draft = await must(201, 'POST', '/requisitions', users.PO, {
      sourceType: 'REPLENISHMENT', warehouseId: central.id, requiredDate: LATER, lines: [{ materialId: cement.id, quantity: '1' }],
    });
    const view = await must(200, 'GET', `/requisitions/${draft.id}`, users.PO);
    expect((await post(view)).error.code).toBe('WRONG_STATUS');
    await step('requisitions', '/requisitions', requisition, 'cancel', users.PM, { reason: 'No' });
    expect((await post(requisition)).error.code).toBe('WRONG_STATUS');
  });
});

describe('a line is in one open request for quotation (D127)', () => {
  let requisition;
  let first;
  let second;
  beforeEach(async () => {
    requisition = await refill();
    [first, second] = requisition.lines.map((line) => line.id);
  });

  it('refuses a second one, names the first, and allows it after close, cancel or delete', async () => {
    let made = await create(requisition, { lineIds: [first] });
    const other = await create(requisition, { lineIds: [second] });
    const again = await post(requisition, { lineIds: [first] });
    expect(again.error).toMatchObject({ code: 'HAS_DEPENDENT_RECORDS', message: `Cement is already in ${made.number}.` });
    // Also by editing a draft.
    expect((await edit(other, { lineIds: [first, second] })).error.code).toBe('HAS_DEPENDENT_RECORDS');
    await done(made, 'send');
    expect((await post(requisition, { lineIds: [first] })).status).toBe(409);
    await done(made, 'close');
    made = await create(requisition, { lineIds: [first] });
    await done(made, 'cancel');
    made = await create(requisition, { lineIds: [first] });
    await must(200, 'DELETE', `/rfqs/${made.id}`, users.PO, { version: 1 });
    await create(requisition, { lineIds: [first] });
    expect(await openRfqs()).toBe(2);
  });

  it('lets only one of two officers win at the same moment', async () => {
    const answers = await Promise.all([post(requisition), post(requisition, {}, users.BOTH)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    expect(await openRfqs()).toBe(1);
  });

  it('makes the second wait while the first is being saved', async () => {
    const other = during(SupplierRecords.prototype, 'requireActive', () => true, () => post(requisition, {}, users.BOTH));
    expect((await post(requisition)).status).toBe(201);
    expect(other.answer.status, other.answer.text).toBe(409);
    expect(await openRfqs()).toBe(1);
  });

  it('is also kept by the database itself', async () => {
    const made = await create(requisition);
    const stored = await one('rfqs', made.id);
    await expect(db('rfqs').insertOne({ ...stored, _id: oid('b'.repeat(24)), number: 'RFQ-X' })).rejects.toThrow(/duplicate key/);
  });
});

describe('cancelling the requisition (D128)', () => {
  let requisition;
  beforeEach(async () => (requisition = await refill()));

  it('is refused while one is open, names it, and works once it is cancelled', async () => {
    const made = await create(requisition);
    for (const status of ['DRAFT', 'SENT']) {
      const answer = await requisitionStep(requisition, 'cancel', users.PM, { reason: 'No' });
      expect(answer.error.code, status).toBe('HAS_DEPENDENT_RECORDS');
      expect(answer.error.message).toContain(made.number);
      if (status === 'DRAFT') await done(made, 'send');
    }
    await done(made, 'cancel');
    expect((await requisitionStep(requisition, 'cancel', users.PM, { reason: 'No' })).status).toBe(200);
  });

  it('cannot happen while a request for quotation is being created', async () => {
    const other = during(SupplierRecords.prototype, 'requireActive', () => true, () =>
      requisitionStep(requisition, 'cancel', users.PM, { reason: 'No' }));
    expect((await post(requisition)).status).toBe(201);
    expect(other.answer.status, other.answer.text).toBe(409);
    expect((await one('requisitions', requisition.id)).status).toBe('APPROVED');
  });

  it('cannot be passed by a new request while it is being cancelled', async () => {
    const other = during(AuditService.prototype, 'write', (entry) => entry.action === 'requisition.cancel', () => post(requisition));
    expect((await requisitionStep(requisition, 'cancel', users.PM, { reason: 'No' })).status).toBe(200);
    expect(other.answer.status, other.answer.text).toBe(409);
    expect(await openRfqs()).toBe(0);
  });
});

describe('closing the site request (D58)', () => {
  let request;
  let requisition;
  beforeEach(async () => ({ request, requisition } = await siteRequisition()));

  it('blocks a new one and sending, but not closing or cancelling', async () => {
    const made = await create(requisition);
    expect(made.projectName).toBe('Harbour Heights');
    expect((await closeRequest(request)).status).toBe(200);
    expect((await act(made, 'send')).error).toMatchObject({ code: 'WRONG_STATUS', message: 'The site request is closed.' });
    expect((await done(made, 'cancel')).status).toBe('CANCELLED');
    expect((await post(requisition)).error.code).toBe('WRONG_STATUS');
  });

  it('keeps a request being sent waiting while the site request closes', async () => {
    const made = await create(requisition);
    const other = during(AuditService.prototype, 'write', (entry) => entry.action === 'siteRequest.close', () => act(made, 'send'));
    expect((await closeRequest(request)).status).toBe(200);
    expect(other.answer.status, other.answer.text).toBe(409);
    expect((await one('rfqs', made.id)).status).toBe('DRAFT');
  });

  it('cannot close in the middle of sending', async () => {
    const made = await create(requisition);
    const other = during(MaterialRecords.prototype, 'requireActive', () => true, () => closeRequest(request));
    expect((await act(made, 'send')).status).toBe(200);
    expect(other.answer.status, other.answer.text).toBe(409);
    expect((await one('siteRequests', request.id)).status).toBe('APPROVED');
  });

  it('does not send for a project on hold', async () => {
    const made = await create(requisition);
    await set('projects', mine.id, { status: 'ON_HOLD' });
    expect((await act(made, 'send')).error.code).toBe('WRONG_STATUS');
    expect((await edit(made, { supplierIds: [steel.id] })).status).toBe(200);
    expect((await done(made, 'cancel')).status).toBe('CANCELLED');
  });
});

describe('the steps', () => {
  let requisition;
  let made;
  beforeEach(async () => {
    requisition = await refill();
    made = await create(requisition);
  });

  it('are draft, sent, closed, each once, with the version and a history', async () => {
    expect((await act(made, 'close')).error.code).toBe('WRONG_STATUS');
    const sent = await done(made, 'send');
    expect(sent).toMatchObject({ status: 'SENT', version: 2 });
    expect((await act(made, 'send')).error.code).toBe('WRONG_STATUS');
    expect(await audits('rfq.send')).toBe(1);
    expect((await edit(made, { dueDate: LATER })).error.code).toBe('WRONG_STATUS');
    expect((await send('DELETE', `/rfqs/${made.id}`, users.PO, { version: 2 })).error.code).toBe('WRONG_STATUS');
    expect((await act(made, 'close', users.PO, { reason: ' ' })).status).toBe(422);
    expect((await done(made, 'close')).status).toBe('CLOSED');
    expect((await act(made, 'cancel')).error.code).toBe('WRONG_STATUS');
    expect((await send('DELETE', `/rfqs/${made.id}`, users.PO, { version: 3 })).error.code).toBe('WRONG_STATUS');
    const view = await must(200, 'GET', `/rfqs/${made.id}`, users.PO);
    expect(view.history.map((entry) => entry.action)).toEqual(['close', 'send', 'create']);
  });

  it('refuse an old or missing version and change nothing', async () => {
    await edit(made, { supplierIds: [steel.id] });
    for (const [method, path, more] of [
      ['POST', `/rfqs/${made.id}/send`, {}],
      ['POST', `/rfqs/${made.id}/cancel`, { reason: 'Why' }],
      ['PATCH', `/rfqs/${made.id}`, { supplierIds: [lanka.id] }],
      ['DELETE', `/rfqs/${made.id}`, {}],
    ]) {
      expect((await send(method, path, users.PO, { version: 1, ...more })).error.code, `${method} ${path}`).toBe('OLD_VERSION');
      expect((await send(method, path, users.PO, more)).status).toBe(422);
    }
    const old = await send('PUT', `/rfqs/${made.id}/weights`, users.PM, { version: 1, price: 40, delivery: 40, quality: 20 });
    expect(old.error.code).toBe('OLD_VERSION');
    expect((await one('rfqs', made.id)).status).toBe('DRAFT');
    await done(made, 'send');
    expect((await send('POST', `/rfqs/${made.id}/close`, users.PO, { version: 2, reason: 'Why' })).error.code).toBe('OLD_VERSION');
  });

  it('send once when two press at the same moment', async () => {
    const answers = await Promise.all([act(made, 'send'), act(made, 'send', users.BOTH)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect(await audits('rfq.send')).toBe(1);
  });

  it('send nothing for an inactive warehouse, material or supplier; close and cancel stay possible', async () => {
    for (const [collection, id] of [['warehouses', central.id], ['materials', cement.id], ['suppliers', lanka.id]]) {
      await set(collection, id, { active: false });
      expect((await act(made, 'send')).error.code, collection).toBe('WRONG_STATUS');
      // Editing a draft is still possible, and an invited supplier may stay.
      expect((await edit(made, { supplierIds: [lanka.id, steel.id] })).status, collection).toBe(200);
      await set(collection, id, { active: true });
    }
    await done(made, 'send');
    for (const [collection, id] of [['warehouses', central.id], ['materials', cement.id], ['suppliers', lanka.id]]) {
      await set(collection, id, { active: false });
    }
    expect((await done(made, 'close')).status).toBe('CLOSED');
  });

  it('delete only a draft', async () => {
    await must(200, 'DELETE', `/rfqs/${made.id}`, users.PO, { version: 1 });
    expect(await db('rfqs').countDocuments()).toBe(0);
    expect(await audits('rfq.delete')).toBe(1);
  });

  it('are listed by status and requisition', async () => {
    await done(made, 'send');
    const list = async (query) => (await must(200, 'GET', `/rfqs?${query}`, users.AU)).map((rfq) => rfq.number);
    expect(await list('status=SENT')).toEqual([made.number]);
    expect(await list('status=DRAFT')).toEqual([]);
    expect(await list(`requisitionId=${requisition.id}`)).toEqual([made.number]);
    expect(await list(`requisitionId=${'c'.repeat(24)}`)).toEqual([]);
  });

  it.each([
    ['rfq.send', () => act(made, 'send')],
    ['rfq.update', () => edit(made, { supplierIds: [steel.id] })],
    ['rfq.delete', () => send('DELETE', `/rfqs/${made.id}`, users.PO, { version: 1 })],
    ['rfq.setWeights', () => weights(made)],
  ])('save nothing when the last part of %s fails', async (action, request) => {
    const before = await one('rfqs', made.id);
    const write = AuditService.prototype.write;
    vi.spyOn(AuditService.prototype, 'write').mockImplementation(function (entry, session) {
      if (entry.action === action) throw new Error('The last step failed.');
      return write.call(this, entry, session);
    });
    expect((await request()).status).toBe(500);
    expect(await one('rfqs', made.id)).toEqual(before);
    expect(await audits(action)).toBe(0);
  });

  it('create nothing when the last part fails', async () => {
    await done(made, 'cancel');
    const lock = (await one('requisitions', requisition.id)).rfqLock;
    vi.spyOn(AuditService.prototype, 'write').mockRejectedValue(new Error('The last step failed.'));
    expect((await post(requisition)).status).toBe(500);
    expect(await db('rfqs').countDocuments()).toBe(1);
    expect((await one('requisitions', requisition.id)).rfqLock).toBe(lock);
  });
});

describe('the weights (D25)', () => {
  let made;
  beforeEach(async () => (made = await create(await refill())));

  it('are changed only by a procurement manager, to whole numbers that total 100', async () => {
    expect((await weights(made, {}, users.PO)).status).toBe(403);
    for (const wrong of [{ price: 50 }, { price: 39 }, { price: 40.5, delivery: 39.5 }, { price: -10, delivery: 90 }]) {
      expect((await weights(made, wrong)).status, JSON.stringify(wrong)).toBe(422);
    }
    const answer = await weights(made);
    expect(answer.data).toMatchObject({ weights: { price: 40, delivery: 40, quality: 20 }, version: 2 });
    const entry = await app.audits().findOne({ action: 'rfq.setWeights', result: 'SUCCESS' });
    expect(entry.changes).toMatchObject({
      before: { weights: { price: 50, delivery: 30, quality: 20 } },
      after: { weights: { price: 40, delivery: 40, quality: 20 } },
    });
    await done(made, 'send');
    expect((await weights(made, { price: 60, delivery: 20 })).status).toBe(200);
  });

  it('are fixed once a quotation is recorded, and on a cancelled one', async () => {
    // Quotations (M1.4) are not built; this is the field they will set.
    await set('rfqs', made.id, { weightsLockedAt: new Date() });
    expect((await weights(made)).error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect((await must(200, 'GET', `/rfqs/${made.id}`, users.PM)).weightsLocked).toBe(true);
    await db('rfqs').updateOne({ _id: oid(made.id) }, { $unset: { weightsLockedAt: '' } });
    await done(made, 'cancel');
    expect((await weights(made)).error.code).toBe('WRONG_STATUS');
  });
});

describe('who may see and do what (design/03)', () => {
  let requisition;
  let made;
  beforeEach(async () => {
    requisition = await refill();
    made = await create(requisition, { lineIds: [requisition.lines[0].id] });
  });

  it.each([
    ['PO', true, true, false],
    ['PM', true, false, true],
    ['BOTH', true, true, true],
    ['AU', true, false, false],
    ['FO', false, false, false],
    ['FM', false, false, false],
    ['SK', false, false, false],
    ['WM', false, false, false],
    ['SE', false, false, false],
    ['PJ', false, false, false],
    ['AD', false, false, false],
  ])('%s: read %s, manage %s, weights %s', async (who, read, manage, setWeights) => {
    const user = users[who];
    expect((await send('GET', '/rfqs', user)).status).toBe(read ? 200 : 403);
    expect((await send('GET', `/rfqs/${made.id}`, user)).status).toBe(read ? 200 : 403);
    expect((await post(requisition, { lineIds: [requisition.lines[1].id] }, user)).status).toBe(manage ? 201 : 403);
    expect((await weights(made, {}, user)).status).toBe(setWeights ? 200 : 403);
    expect((await edit(made, { dueDate: LATER }, user)).status).toBe(manage ? 200 : 403);
    expect((await act(made, 'send', user)).status).toBe(manage ? 200 : 403);
    expect((await act(made, 'close', user)).status).toBe(manage ? 200 : 403);
  });
});
