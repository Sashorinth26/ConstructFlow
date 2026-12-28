// Supplier quotations and their comparison (M1.4), with the real services of every module
// they use: who may do what, the server's own prices and ranking, one selection for a line,
// and that two changes at the same moment cannot both pass. Needs Docker.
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
let third;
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
    'idempotencyKeys', 'auditLogs', 'budgets', 'materialPlans', 'siteRequests', 'reservations', 'requisitions', 'rfqs',
    'quotations'];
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
  third = await supplier('Third Traders', 'CEMENT_CONCRETE');
});
afterEach(() => vi.restoreAllMocks());

// ---- quotations ----
// An approved refill of 120 bags of cement (the example of D08).
const cementOnly = async () =>
  approve(
    await must(201, 'POST', '/requisitions', users.PO, {
      sourceType: 'REPLENISHMENT', warehouseId: central.id, requiredDate: LATER, lines: [{ materialId: cement.id, quantity: '120' }],
    }),
  );
const sentRfq = async (requisition, suppliers = [lanka, steel, third]) =>
  done(await create(requisition, { supplierIds: suppliers.map((supplier) => supplier.id) }), 'send');
const offer = (rfq, supplier, more = {}) => {
  const { price = '1920', discount = '0', ...rest } = more;
  return {
    rfqId: rfq.id,
    supplierId: supplier.id,
    validUntil: LATER,
    deliveryDays: 3,
    deliveryCharge: '0',
    lines: rfq.lines.map((line) => ({ rfqLineId: line.id, unitPrice: price, discount })),
    ...rest,
  };
};
const quote = (rfq, supplier, more, as = users.PO) => send('POST', '/quotations', as, offer(rfq, supplier, more));
const draft = (rfq, supplier, more) => must(201, 'POST', '/quotations', users.PO, offer(rfq, supplier, more));
const move = async (quotation, action, as = users.PO, more = {}) =>
  send('POST', `/quotations/${quotation.id}/${action}`, as, {
    version: await version('quotations', quotation.id),
    ...(action === 'withdraw' ? { reason: 'Supplier changed it' } : {}),
    ...more,
  });
const moved = async (quotation, action, as, more) => {
  const answer = await move(quotation, action, as, more);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};
const recorded = async (rfq, supplier, more) => moved(await draft(rfq, supplier, more), 'record');
const rate = (supplier, rating) => set('suppliers', supplier.id, { ratingHundredths: rating, ratingCount: 1 });
const compare = (rfq, as = users.PO) => must(200, 'GET', `/rfqs/${rfq.id}/comparison`, as);
const status = async (collection, record) => (await one(collection, record.id)).status;
const selectedCount = () => db('quotations').countDocuments({ status: 'SELECTED' });
// The three offers of the example: 98.7, 84.7 and 78.9.
const example = async (rfq) => {
  await rate(lanka, 450);
  await rate(steel, 400);
  await rate(third, 480);
  return {
    a: await recorded(rfq, lanka, { price: '1950', deliveryDays: 5 }),
    b: await recorded(rfq, steel, { price: '1900', deliveryDays: 7 }),
    c: await recorded(rfq, third, { price: '1920', deliveryDays: 3 }),
  };
};

describe('entering a quotation', () => {
  let requisition;
  let rfq;
  beforeEach(async () => {
    requisition = await refill();
    rfq = await sentRfq(requisition);
  });

  it('copies materials and quantities, and calculates net prices and totals in cents', async () => {
    const lines = [
      { rfqLineId: rfq.lines[0].id, unitPrice: '1000', discount: '10' },
      { rfqLineId: rfq.lines[1].id, unitPrice: '200.01', discount: '12.5' },
    ];
    const made = await draft(rfq, lanka, { lines, deliveryCharge: '1500', supplierReference: 'LC/77' });
    expect(made).toMatchObject({
      number: expect.stringMatching(/^QT-20\d\d-\d{4}$/),
      status: 'DRAFT',
      supplierReference: 'LC/77',
      rating: null,
      lines: [
        { quantity: '50', unitPrice: '1000.00', discount: '10.00', netUnitPrice: '900.00', lineTotal: '45000.00' },
        // 200.01 less 12.5% is 175.00875, so 175.01; times 2.50 is 437.525, so 437.53.
        { quantity: '2.50', netUnitPrice: '175.01', lineTotal: '437.53' },
      ],
      linesTotal: '45437.53',
      deliveryCharge: '1500.00',
      total: '46937.53',
    });
    expect((await one('quotations', made.id)).totalCents).toBe(4_693_753);
  });

  it('refuses totals, net prices, quantities, ratings, scores and statuses from the client', async () => {
    const good = offer(rfq, lanka);
    for (const more of [
      { total: '1' }, { status: 'RECORDED' }, { rating: 5 }, { ratingSnapshot: 5 }, { score: 100 }, { number: 'QT-1' },
      { lines: good.lines.map((line) => ({ ...line, netUnitPrice: '1' })) },
      { lines: good.lines.map((line) => ({ ...line, quantity: '1' })) },
    ]) {
      expect((await send('POST', '/quotations', users.PO, { ...good, ...more })).status, JSON.stringify(more)).toBe(422);
    }
    expect(await db('quotations').countDocuments()).toBe(0);
  });

  it('refuses values outside the limits (D140)', async () => {
    for (const more of [
      { price: '0' }, { price: '-1' }, { price: '1.005' }, { discount: '100' }, { discount: '-1' }, { discount: 'ten' },
      { deliveryDays: 0 }, { deliveryDays: 366 }, { deliveryDays: 1.5 }, { deliveryCharge: '-1' },
      // Nothing is left of one cent after half is taken off and rounded down.
      { price: '0.01', discount: '99' },
    ]) {
      expect((await quote(rfq, lanka, more)).status, JSON.stringify(more)).toBe(422);
    }
    expect((await quote(rfq, lanka, { price: '0.01', discount: '50', deliveryDays: 365 })).status).toBe(201);
    expect((await quote(rfq, steel, { discount: '99.99', deliveryDays: 1 })).status).toBe(201);
  });

  it('needs a price for every line of the request, each once', async () => {
    const [first, second] = offer(rfq, lanka).lines;
    for (const lines of [[first], [first, first], [first, { ...second, rfqLineId: lanka.id }], [first, second, first]]) {
      expect((await quote(rfq, lanka, { lines })).error.code).toBe('INVALID_INPUT');
    }
    expect((await quote(rfq, lanka, { lines: [first] })).error.message).toBe('Give a price for every line of the request, each once.');
  });

  it('takes only an invited, active supplier', async () => {
    const other = await must(201, 'POST', '/suppliers', users.PO, {
      name: 'Not Invited', contactName: 'A', phone: '011 234 5678', categories: ['STEEL'],
    });
    expect((await quote(rfq, other)).error.message).toBe('This supplier was not invited.');
    await set('suppliers', steel.id, { active: false });
    expect((await quote(rfq, steel)).error.code).toBe('WRONG_STATUS');
    // Also when the supplier becomes inactive after the draft was made.
    const made = await draft(rfq, lanka);
    await set('suppliers', lanka.id, { active: false });
    expect((await move(made, 'record')).error.code).toBe('WRONG_STATUS');
  });

  it('refuses an expired offer and takes one that is valid until today', async () => {
    expect((await quote(rfq, lanka, { validUntil: '2020-01-01' })).error.fieldErrors[0].field).toBe('validUntil');
    const made = await draft(rfq, lanka, { validUntil: today() });
    await set('quotations', made.id, { validUntil: YESTERDAY });
    expect((await move(made, 'record')).error.fieldErrors[0].field).toBe('validUntil');
    await set('quotations', made.id, { validUntil: new Date(today()) });
    const kept = await moved(made, 'record');
    expect(kept).toMatchObject({ status: 'RECORDED', expired: false });
    expect((await compare(rfq)).offers[0].scoring.rank).toBe(1);
  });

  it('is entered only while the request is SENT (D137)', async () => {
    const made = await draft(rfq, lanka);
    for (const action of ['close', 'cancel']) {
      await set('rfqs', rfq.id, { status: action === 'close' ? 'CLOSED' : 'CANCELLED' });
      expect((await quote(rfq, steel)).error.code).toBe('WRONG_STATUS');
      expect((await move(made, 'record')).error.code).toBe('WRONG_STATUS');
      expect((await send('PATCH', `/quotations/${made.id}`, users.PO, { version: 1, deliveryDays: 9 })).error.code).toBe('WRONG_STATUS');
    }
    await set('rfqs', rfq.id, { status: 'DRAFT' });
    expect((await quote(rfq, steel)).error.code).toBe('WRONG_STATUS');
  });

  it('is accepted after the due date and marked late', async () => {
    const onTime = await recorded(rfq, lanka);
    await set('rfqs', rfq.id, { dueDate: YESTERDAY });
    const late = await recorded(rfq, steel);
    expect([onTime.late, late.late]).toEqual([false, true]);
  });

  it('edits a draft, keeping what was not sent, and refuses an old version', async () => {
    const made = await draft(rfq, lanka, { price: '100', deliveryCharge: '50' });
    const edited = await must(200, 'PATCH', `/quotations/${made.id}`, users.PO, { version: 1, deliveryCharge: '75' });
    expect(edited).toMatchObject({ version: 2, deliveryDays: 3, deliveryCharge: '75.00', total: '5325.00' });
    expect(edited.lines[0].unitPrice).toBe('100.00');
    for (const [method, path, body] of [
      ['PATCH', '', { version: 1, deliveryDays: 9 }],
      ['DELETE', '', { version: 1 }],
      ['POST', '/record', { version: 1 }],
    ]) {
      expect((await send(method, `/quotations/${made.id}${path}`, users.PO, body)).error.code, method).toBe('OLD_VERSION');
    }
    expect((await send('POST', `/quotations/${made.id}/record`, users.PO, {})).status).toBe(422);
    await must(200, 'DELETE', `/quotations/${made.id}`, users.PO, { version: 2 });
    expect(await db('quotations').countDocuments()).toBe(0);
  });

  it('keeps one quotation for each supplier; a recorded one is withdrawn with a reason first', async () => {
    const made = await recorded(rfq, lanka);
    expect((await quote(rfq, lanka)).error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect((await send('PATCH', `/quotations/${made.id}`, users.PO, { version: 2, deliveryDays: 9 })).error.code).toBe('WRONG_STATUS');
    expect((await send('DELETE', `/quotations/${made.id}`, users.PO, { version: 2 })).error.code).toBe('WRONG_STATUS');
    expect((await move(made, 'withdraw', users.PO, { reason: ' ' })).status).toBe(422);
    const withdrawn = await moved(made, 'withdraw');
    expect(withdrawn.withdrawal.reason).toBe('Supplier changed it');
    expect((await quote(rfq, lanka)).status).toBe(201);
    // The database itself refuses a second one.
    const stored = await db('quotations').findOne({ status: 'DRAFT' });
    await expect(db('quotations').insertOne({ ...stored, _id: oid('b'.repeat(24)), number: 'QT-X' })).rejects.toThrow(/duplicate key/);
  });

  it('records once, however often it is clicked', async () => {
    const made = await draft(rfq, lanka);
    const answers = await Promise.all([move(made, 'record'), move(made, 'record')]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect((await move(made, 'record')).error.code).toBe('WRONG_STATUS');
    expect(await audits('quotation.record')).toBe(1);
  });

  it('locks the weights with the first recorded quotation, and withdrawing keeps them locked', async () => {
    const made = await draft(rfq, lanka);
    expect((await weights(rfq, {})).status).toBe(200);
    await moved(made, 'record');
    expect((await weights(rfq, {})).error.code).toBe('HAS_DEPENDENT_RECORDS');
    await moved(made, 'withdraw');
    expect((await weights(rfq, {})).error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect(await must(200, 'GET', `/rfqs/${rfq.id}`, users.PM)).toMatchObject({ weightsLocked: true, quotationsReceived: 0 });
  });

  it('keeps the rating of the day of recording; a supplier without one is "New" and counts 3.0', async () => {
    await rate(lanka, 500);
    const rated = await recorded(rfq, lanka);
    const fresh = await recorded(rfq, steel);
    await rate(lanka, 100);
    await rate(steel, 500);
    const [first, second] = (await compare(rfq)).offers;
    expect([first.id, first.rating, first.scoring.quality]).toEqual([rated.id, 5, 20]);
    expect([second.id, second.rating, second.scoring.quality]).toEqual([fresh.id, null, 12]);
  });
});

describe('the comparison', () => {
  let rfq;
  beforeEach(async () => (rfq = await sentRfq(await cementOnly())));
  const scores = (data) => data.offers.map((found) => [found.id, found.scoring?.rank, found.scoring?.score.toFixed(1)]);

  it('gives 98.7 / 84.7 / 78.9 with the default weights (D08)', async () => {
    const { a, b, c } = await example(rfq);
    const data = await compare(rfq);
    expect(scores(data)).toEqual([[c.id, 1, '98.7'], [a.id, 2, '84.7'], [b.id, 3, '78.9']]);
    expect(data.weights).toEqual({ price: 50, delivery: 30, quality: 20 });
    expect(data.lines).toMatchObject([{ quantity: '120' }]);
    expect(data.offers[0].total).toBe('230400.00');
  });

  it('uses the weights of the request', async () => {
    expect((await weights(rfq, { price: 100, delivery: 0, quality: 0 })).status).toBe(200);
    const { a, b, c } = await example(rfq);
    expect((await compare(rfq)).offers.map((found) => found.id)).toEqual([b.id, c.id, a.id]);
  });

  it('scores the full total, with the discount and the delivery charge', async () => {
    const dear = await recorded(rfq, lanka, { price: '2000', discount: '10', deliveryCharge: '0' });
    const cheapUnit = await recorded(rfq, steel, { price: '1700', deliveryCharge: '20000' });
    const data = await compare(rfq);
    expect(data.offers.map((found) => [found.id, found.total, found.scoring.price.toFixed(2)])).toEqual([
      [dear.id, '216000.00', '50.00'],
      [cheapUnit.id, '224000.00', '48.21'],
    ]);
  });

  it('breaks a tie between equal offers by the supplier', async () => {
    const later = await recorded(rfq, steel);
    const earlier = await recorded(rfq, lanka);
    // Supplier IDs rise in the order the suppliers were added: Lanka before City Steel.
    expect((await compare(rfq)).offers.map((found) => found.id)).toEqual([earlier.id, later.id]);
  });

  it('ranks a single offer first', async () => {
    await recorded(rfq, lanka);
    expect((await compare(rfq)).offers.map((found) => [found.scoring.rank, found.scoring.price, found.scoring.delivery])).toEqual([[1, 50, 30]]);
  });

  it('does not rank an expired, withdrawn or draft offer', async () => {
    const expired = await recorded(rfq, lanka, { price: '1' });
    const good = await recorded(rfq, steel);
    const gone = await recorded(rfq, third);
    await moved(gone, 'withdraw');
    await draft(rfq, third);
    await set('quotations', expired.id, { validUntil: YESTERDAY });
    const data = await compare(rfq);
    expect(data.offers.map((found) => [found.id, found.expired, found.scoring?.rank ?? null])).toEqual([
      [good.id, false, 1],
      [expired.id, true, null],
    ]);
  });
});

describe('selecting', () => {
  let requisition;
  let rfq;
  let offers;
  beforeEach(async () => {
    requisition = await cementOnly();
    rfq = await sentRfq(requisition);
    offers = await example(rfq);
  });

  it('saves score, rank and person, closes the request and ends the other offers (D138)', async () => {
    const chosen = await moved(offers.c, 'select');
    expect(chosen).toMatchObject({
      status: 'SELECTED',
      rfqStatus: 'CLOSED',
      selection: { rank: 1, compared: 3, by: 'User po', reason: '' },
    });
    expect(chosen.selection.score.toFixed(1)).toBe('98.7');
    expect([await status('quotations', offers.a), await status('quotations', offers.b)]).toEqual(['NOT_SELECTED', 'NOT_SELECTED']);
    expect(await status('rfqs', rfq)).toBe('CLOSED');
    expect([await audits('quotation.select'), await audits('quotation.notSelected'), await audits('rfq.close')]).toEqual([1, 2, 1]);
  });

  it('needs a reason for an offer that is not ranked first', async () => {
    const refused = await move(offers.a, 'select');
    expect(refused.error.fieldErrors[0].field).toBe('reason');
    expect((await move(offers.a, 'select', users.PO, { reason: '  ' })).status).toBe(422);
    expect(await selectedCount()).toBe(0);
    const chosen = await moved(offers.a, 'select', users.PO, { reason: 'Better quality last year' });
    expect(chosen.selection).toMatchObject({ rank: 2, reason: 'Better quality last year' });
  });

  it('calculates the ranking again at that moment', async () => {
    // The person saw c first. Then its delivery became slower than b's price advantage.
    await set('quotations', offers.c.id, { deliveryDays: 300 });
    expect((await move(offers.c, 'select')).error.fieldErrors[0].field).toBe('reason');
  });

  it('keeps the saved score and rank after every offer has expired', async () => {
    await moved(offers.a, 'select', users.PO, { reason: 'Known supplier' });
    await db('quotations').updateMany({}, { $set: { validUntil: YESTERDAY } });
    const data = await compare(rfq);
    expect(data.selectedId).toBe(offers.a.id);
    expect(data.offers[0]).toMatchObject({ id: offers.a.id, expired: true, scoring: { rank: 2 } });
    expect(data.offers[0].scoring.score.toFixed(1)).toBe('84.7');
    expect(data.offers.slice(1).map((found) => found.scoring)).toEqual([null, null]);
  });

  it('is also possible from a CLOSED request, and never from a cancelled one', async () => {
    await set('rfqs', rfq.id, { status: 'CANCELLED' });
    expect((await move(offers.c, 'select')).error.code).toBe('WRONG_STATUS');
    await set('rfqs', rfq.id, { status: 'SENT' });
    await done(rfq, 'close');
    expect((await moved(offers.c, 'select')).rfqStatus).toBe('CLOSED');
  });

  it('refuses an expired or withdrawn offer and an inactive supplier', async () => {
    await set('quotations', offers.c.id, { validUntil: YESTERDAY });
    expect((await move(offers.c, 'select')).error.message).toBe('This quotation has expired.');
    await moved(offers.b, 'withdraw');
    expect((await move(offers.b, 'select', users.PO, { reason: 'r' })).error.code).toBe('WRONG_STATUS');
    await set('suppliers', lanka.id, { active: false });
    expect((await move(offers.a, 'select', users.PO, { reason: 'r' })).error.code).toBe('WRONG_STATUS');
    expect(await selectedCount()).toBe(0);
  });

  it('refuses an old version and a second click', async () => {
    expect((await send('POST', `/quotations/${offers.c.id}/select`, users.PO, { version: 1 })).error.code).toBe('OLD_VERSION');
    expect((await send('POST', `/quotations/${offers.c.id}/select`, users.PO, {})).status).toBe(422);
    await moved(offers.c, 'select');
    expect((await move(offers.c, 'select')).error.code).toBe('WRONG_STATUS');
    expect(await audits('quotation.select')).toBe(1);
  });

  it('never asks for the line again (D138)', async () => {
    await moved(offers.c, 'select');
    const again = await post(requisition);
    expect(again.error).toMatchObject({
      code: 'HAS_DEPENDENT_RECORDS',
      message: `Cement already has a selected quotation, ${offers.c.number}.`,
    });
    // There is no undo (D139): no route leads out of SELECTED.
    for (const action of ['withdraw', 'record', 'select']) {
      expect((await move(offers.c, action)).error.code, action).toBe('WRONG_STATUS');
    }
  });

  it('refuses while a line is in another open request, or already has a selection', async () => {
    await done(rfq, 'close');
    const other = await create(requisition, { supplierIds: [lanka.id] });
    expect((await move(offers.c, 'select')).error.message).toBe(`A line is also in ${other.number}. Close or cancel that first.`);
    await done(other, 'send');
    const second = await recorded(other, lanka);
    await done(other, 'close');
    await moved(offers.c, 'select');
    expect((await move(second, 'select')).error.message).toBe(`A line already has a selected quotation, ${offers.c.number}.`);
    // And by the database itself.
    await expect(db('quotations').updateOne({ _id: oid(second.id) }, { $set: { status: 'SELECTED' } })).rejects.toThrow(/duplicate key/);
  });

  it('lets the procurement manager cancel the requisition afterwards (D139)', async () => {
    await moved(offers.c, 'select');
    await step('requisitions', '/requisitions', requisition, 'cancel', users.PM, { reason: 'Not needed' });
    const view = await must(200, 'GET', `/quotations/${offers.c.id}`, users.FM);
    expect(view).toMatchObject({ status: 'SELECTED', requisitionCancelled: true });
  });

  it('is new work: refused for an inactive warehouse or material', async () => {
    await set('warehouses', central.id, { active: false });
    expect((await move(offers.c, 'select')).error.code).toBe('WRONG_STATUS');
    await set('warehouses', central.id, { active: true });
    await set('materials', cement.id, { active: false });
    expect((await move(offers.c, 'select')).error.code).toBe('WRONG_STATUS');
    await set('materials', cement.id, { active: true });
    await set('requisitions', requisition.id, { status: 'SUBMITTED' });
    expect((await move(offers.c, 'select')).error.code).toBe('WRONG_STATUS');
    expect(await selectedCount()).toBe(0);
  });

  it('undoes everything when the last step fails', async () => {
    const real = AuditService.prototype.write;
    vi.spyOn(AuditService.prototype, 'write').mockImplementation(async function (entry, session) {
      if (entry.action === 'rfq.close') throw new Error('broken');
      return real.call(this, entry, session);
    });
    expect((await move(offers.c, 'select')).status).toBe(500);
    for (const found of Object.values(offers)) expect(await status('quotations', found)).toBe('RECORDED');
    expect(await status('rfqs', rfq)).toBe('SENT');
    expect([await audits('quotation.select'), await audits('quotation.notSelected')]).toEqual([0, 0]);
  });
});

describe('selecting for a site request', () => {
  let request;
  let requisition;
  let rfq;
  let made;
  beforeEach(async () => {
    ({ request, requisition } = await siteRequisition());
    rfq = await sentRfq(requisition, [lanka]);
    made = await recorded(rfq, lanka);
  });

  it('is refused for a project on hold', async () => {
    await set('projects', mine.id, { status: 'ON_HOLD' });
    expect((await move(made, 'select')).error.code).toBe('WRONG_STATUS');
    await set('projects', mine.id, { status: 'ACTIVE' });
    await moved(made, 'select');
  });

  it('is refused for a closed site request', async () => {
    expect((await closeRequest(request)).status).toBe(200);
    expect((await move(made, 'select')).error.message).toBe('The site request is closed.');
  });

  it('cannot pass the closing of the site request at the same moment', async () => {
    const other = during(SupplierRecords.prototype, 'requireActive', () => true, () => closeRequest(request));
    const first = await move(made, 'select');
    // Never both: a selection for a request that was closed in the middle of it.
    expect([first.status, other.answer.status].sort(), `${first.text} ${other.answer.text}`).toEqual([200, 409]);
  });
});

describe('the same moment', () => {
  let requisition;
  let rfq;
  beforeEach(async () => {
    requisition = await cementOnly();
    rfq = await sentRfq(requisition);
  });
  const inTheMiddle = (other) => during(SupplierRecords.prototype, 'requireActive', () => true, other);

  it('two selections of one request: one wins', async () => {
    const offers = await example(rfq);
    const answers = await Promise.all([move(offers.c, 'select'), move(offers.a, 'select', users.BOTH, { reason: 'r' })]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect(await selectedCount()).toBe(1);
  });

  it('two selections of the same lines in two closed requests: one wins', async () => {
    const first = await recorded(rfq, lanka);
    await done(rfq, 'close');
    const other = await done(await create(requisition), 'send');
    const second = await recorded(other, lanka);
    await done(other, 'close');
    const both = inTheMiddle(() => move(second, 'select', users.BOTH));
    const answer = await move(first, 'select');
    expect([answer.status, both.answer.status].sort(), `${answer.text} ${both.answer.text}`).toEqual([200, 409]);
    expect(await selectedCount()).toBe(1);
  });

  it('two quotations of one supplier: one is made', async () => {
    const answers = await Promise.all([quote(rfq, lanka), quote(rfq, lanka, {}, users.BOTH)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    expect(await db('quotations').countDocuments()).toBe(1);
  });

  it('recording against changing the weights', async () => {
    const made = await draft(rfq, lanka);
    const other = inTheMiddle(() => weights(rfq, {}));
    await moved(made, 'record');
    expect(other.answer.status, other.answer.text).toBe(409);
    expect((await one('rfqs', rfq.id)).weights).toEqual({ price: 50, delivery: 30, quality: 20 });
  });

  it.each(['close', 'cancel'])('recording against %s of the request', async (action) => {
    await recorded(rfq, lanka); // the weights are locked already
    const made = await draft(rfq, steel);
    const other = inTheMiddle(() => act(rfq, action));
    const first = await move(made, 'record');
    expect([first.status, other.answer.status].sort(), `${first.text} ${other.answer.text}`).toEqual([200, 409]);
  });

  it('selecting against cancelling the request', async () => {
    const made = await recorded(rfq, lanka);
    const other = inTheMiddle(() => act(rfq, 'cancel'));
    const first = await move(made, 'select');
    expect([first.status, other.answer.status].sort(), `${first.text} ${other.answer.text}`).toEqual([200, 409]);
    expect(await status('rfqs', rfq)).toBe('CLOSED');
  });

  it('selecting against closing the request', async () => {
    const made = await recorded(rfq, lanka);
    const other = inTheMiddle(() => act(rfq, 'close'));
    await moved(made, 'select');
    expect(other.answer.status, other.answer.text).toBe(409);
    expect(await audits('rfq.close')).toBe(1);
  });

  it('selecting against cancelling the requisition', async () => {
    const made = await recorded(rfq, lanka);
    await done(rfq, 'close');
    const other = inTheMiddle(() => requisitionStep(requisition, 'cancel', users.PM, { reason: 'No' }));
    const first = await move(made, 'select');
    expect([first.status, other.answer.status].sort(), `${first.text} ${other.answer.text}`).toEqual([200, 409]);
  });

  it('selecting against a new request for the same line', async () => {
    const made = await recorded(rfq, lanka);
    await done(rfq, 'close');
    const other = inTheMiddle(() => post(requisition, {}, users.BOTH));
    const first = await move(made, 'select');
    expect(first.status, first.text).toBe(200);
    expect(other.answer.status, other.answer.text).toBe(409);
    expect(await openRfqs()).toBe(0);
  });

  it('withdrawing against selecting another offer', async () => {
    const offers = await example(rfq);
    // Withdrawing c would make a the first; the selection of a has no reason.
    const answers = await Promise.all([move(offers.a, 'select'), move(offers.c, 'withdraw')]);
    const stored = await one('quotations', offers.a.id);
    if (answers[0].status === 200) expect(stored.selection.compared).toBe(2);
    expect(answers[1].status === 200).toBe((await status('quotations', offers.c)) === 'WITHDRAWN');
  });
});

describe('who may do what', () => {
  let rfq;
  let made;
  beforeEach(async () => {
    rfq = await sentRfq(await cementOnly());
    made = await draft(rfq, lanka);
  });
  const READ = ['PO', 'PM', 'FM', 'AU'];
  const EVERY = ['PO', 'PM', 'FM', 'AU', 'SK', 'WM', 'SE', 'PJ', 'FO', 'AD'];

  it('reads with procurement.quotation.read only, and writes as the officer only', async () => {
    for (const role of EVERY) {
      for (const path of ['/quotations', `/quotations/${made.id}`, `/rfqs/${rfq.id}/comparison`]) {
        expect((await send('GET', path, users[role])).status, `${role} ${path}`).toBe(READ.includes(role) ? 200 : 403);
      }
      if (role === 'PO') continue;
      for (const [method, path, body] of [
        ['POST', '/quotations', offer(rfq, steel)],
        ['PATCH', `/quotations/${made.id}`, { version: 1, deliveryDays: 2 }],
        ['DELETE', `/quotations/${made.id}`, { version: 1 }],
        ['POST', `/quotations/${made.id}/record`, { version: 1 }],
        ['POST', `/quotations/${made.id}/withdraw`, { version: 1, reason: 'r' }],
        ['POST', `/quotations/${made.id}/select`, { version: 1 }],
      ]) {
        expect((await send(method, path, users[role], body)).status, `${role} ${method} ${path}`).toBe(403);
      }
    }
    expect((await send('GET', `/quotations/${made.id}`)).status).toBe(401);
  });

  it('lets the finance manager read quotations without access to requests (no new permission)', async () => {
    expect((await send('GET', '/rfqs', users.FM)).status).toBe(403);
    expect((await send('GET', `/rfqs/${rfq.id}`, users.FM)).status).toBe(403);
    const found = await must(200, 'GET', '/quotations', users.FM);
    expect(found).toMatchObject([{ id: made.id, rfqNumber: rfq.number }]);
  });

  it('puts no price in any answer about a request', async () => {
    await moved(made, 'record');
    for (const path of ['/rfqs', `/rfqs/${rfq.id}`]) {
      const answer = await send('GET', path, users.PO);
      expect(answer.text).not.toMatch(/price"?:\s*"|cents|total"?:\s*"|netUnit|1920/i);
    }
  });

  it('shows quotation prices in the audit log only to who may read quotations', async () => {
    await moved(made, 'record');
    await must(200, 'POST', `/quotations/${made.id}/select`, users.PO, { version: 2, reason: 'Price 1920 is fine' });
    const log = (as) => send('GET', '/audit-logs?recordType=quotation&pageSize=100', as);
    const admins = await log(users.AD);
    expect(admins.status, admins.text).toBe(200);
    expect(admins.data.map((entry) => entry.action)).toEqual(
      expect.arrayContaining(['quotation.create', 'quotation.record', 'quotation.select']),
    );
    expect(admins.text).not.toMatch(/1920|230400|unitPrice|deliveryCharge|netUnitPrice|"total":"/);
    const everything = await send('GET', '/audit-logs?pageSize=100', users.AD);
    expect(everything.text).not.toMatch(/1920\.00|230400/);
    expect((await log(users.AU)).text).toMatch(/1920\.00/);
  });

  it('gives a history without prices', async () => {
    const view = await must(200, 'GET', `/quotations/${made.id}`, users.PO);
    expect(view.history.map((entry) => entry.action)).toEqual(['create']);
    expect(JSON.stringify(view.history)).not.toMatch(/1920/);
  });
});

describe('a failure while recording', () => {
  it('leaves the draft and the weights as they were', async () => {
    const rfq = await sentRfq(await cementOnly());
    const made = await draft(rfq, lanka);
    const real = AuditService.prototype.write;
    vi.spyOn(AuditService.prototype, 'write').mockImplementation(async function (entry, session) {
      if (entry.action === 'quotation.record') throw new Error('broken');
      return real.call(this, entry, session);
    });
    expect((await move(made, 'record')).status).toBe(500);
    expect(await status('quotations', made)).toBe('DRAFT');
    expect((await one('rfqs', rfq.id)).weightsLockedAt).toBeUndefined();
  });
});
