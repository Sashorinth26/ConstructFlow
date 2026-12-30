// Goods receipts (M2.3), with the real services of every module they use: draft, post and
// reverse; stock, cost, order, site request and budget; dates and delivery notes; roles,
// warehouse and hidden prices; rollback; and two changes at the same moment. Needs Docker.
import { businessDay } from '@constructflow/shared/src/dates.js';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { CostingService } from '../../src/modules/finance/index.js';
import { StockRecords } from '../../src/modules/inventory/index.js';
import { OrderRecords } from '../../src/modules/procurement/index.js';
import { RequestRecords } from '../../src/modules/site/index.js';
import { ADMIN, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
let central;
let remote;
let mine;
let other;
let site;
let cement;
let sand;
let lanka;
const PHASE = 'a1'.repeat(12);
const LATER = '2030-01-31';
const yesterday = () => businessDay(new Date(Date.now() - 24 * 60 * 60 * 1000));
// LKR 1,900 from the opening stock, LKR 1,920 quoted, LKR 1,500 delivery.
const CHARGE = 150_000;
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


// ---- the records before an order ----
const keyed = async (collection, path, record, action, as, more = {}, key = newKey()) =>
  send('POST', `${path}/${record.id}/${action}`, as, { version: await version(collection, record.id), ...more }, {
    'idempotency-key': key,
  });
const step = async (...given) => {
  const answer = await keyed(...given);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};
const approveRequisition = async (made) => {
  await step('requisitions', '/requisitions', made, 'submit', users.PO);
  await step('requisitions', '/requisitions', made, 'approve', users.PM);
  return must(200, 'GET', `/requisitions/${made.id}`, users.PM);
};
// A selected quotation for every line of an approved requisition: LKR 1,920 for each unit.
const selected = async (requisition, more = {}) => {
  const rfq = await must(201, 'POST', '/rfqs', users.PO, {
    requisitionId: requisition.id,
    supplierIds: [lanka.id],
    dueDate: LATER,
    lineIds: requisition.lines.map((line) => line.id),
  });
  await must(200, 'POST', `/rfqs/${rfq.id}/send`, users.PO, { version: await version('rfqs', rfq.id) });
  const quotation = await must(201, 'POST', '/quotations', users.PO, {
    rfqId: rfq.id,
    supplierId: lanka.id,
    validUntil: LATER,
    deliveryDays: 3,
    deliveryCharge: '1500',
    lines: rfq.lines.map((line) => ({ rfqLineId: line.id, unitPrice: '1920', discount: '0' })),
    ...more,
  });
  await step('quotations', '/quotations', quotation, 'record', users.PO);
  await step('quotations', '/quotations', quotation, 'select', users.PO);
  return quotation;
};
// Cement and sand for the warehouse: no project, no budget.
const refill = async () => {
  const requisition = await approveRequisition(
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
  return { requisition, quotation: await selected(requisition) };
};

let plan;
const approvedSiteRequest = async (quantity) => {
  const request = await must(201, 'POST', '/site-requests', users.SE, {
    materialPlanId: plan.id,
    warehouseId: central.id,
    priority: 'NORMAL',
    requiredDate: LATER,
    lines: [{ planLineId: plan.lines[0].id, quantity }],
  });
  await step('siteRequests', '/site-requests', request, 'submit', users.SE);
  await step('siteRequests', '/site-requests', request, 'approve', users.PJ);
  return must(200, 'GET', `/site-requests/${request.id}`, users.PJ);
};
// IC3: 200 bags requested, the 80 in stock reserved, the other 120 quoted and selected.
const siteOrderable = async (quantity = '200') => {
  const request = await approvedSiteRequest(quantity);
  const line = await requestLine(request);
  const requisition = await approveRequisition(
    await must(201, 'POST', '/requisitions', users.PO, {
      sourceType: 'SITE_REQUEST',
      siteRequestId: request.id,
      requiredDate: LATER,
      lines: [{ siteRequestLineId: request.lines[0].id, quantity: String((line.requestedQuantity - line.reservedQuantity) / 1000) }],
    }),
  );
  return { request, requisition, quotation: await selected(requisition) };
};
const requestLine = async (request) => (await one('siteRequests', request.id)).lines[0];
const requisitionDoc = (requisition) => one('requisitions', requisition.id);
const closeRequest = (request) => keyed('siteRequests', '/site-requests', request, 'close', users.PJ, { reason: 'Stopped' });

// ---- orders ----
const createOrder = (quotation, as = users.PO, more = {}) =>
  send('POST', '/purchase-orders', as, { quotationId: quotation.id, promisedDate: LATER, ...more });
const order = async (quotation) => {
  const answer = await createOrder(quotation);
  expect(answer.status, answer.text).toBe(201);
  return answer.data;
};
const move = async (made, action, as, more = {}, key = newKey()) => {
  const who = as ?? { submit: users.PO, approve: users.PM, reject: users.PM, issue: users.PO }[action] ?? users.PM;
  const reason = ['reject', 'cancel', 'close-short'].includes(action) ? { reason: 'Why' } : {};
  return keyed('purchaseOrders', '/purchase-orders', made, action, who, { ...reason, ...more }, key);
};
const moved = async (made, action, as, more) => {
  const answer = await move(made, action, as, more);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};
const approved = async (quotation) => {
  const made = await order(quotation);
  await moved(made, 'submit');
  await moved(made, 'approve');
  return made;
};
const issued = async (quotation) => {
  const made = await approved(quotation);
  await moved(made, 'issue');
  return made;
};
const closeShort = (made, lineIds, as, key) => move(made, 'close-short', as, { lineIds: lineIds ?? made.lines.map((l) => l.id) }, key);
const stored = (made) => one('purchaseOrders', made.id);
const status = async (made) => (await stored(made)).status;
const position = () => app.services.budgetRecords.getPosition(mine.id);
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
const statuses = (answers) => answers.map((answer) => answer.status).sort();
beforeAll(async () => {
  app = await startAuthApp();
  await app.reset();
  admin = await app.addFirstAdmin();
  central = await must(201, 'POST', '/warehouses', admin, { name: 'Central', address: 'Harbour Road' });
  const project = (name) =>
    must(201, 'POST', '/projects', admin, {
      name, clientName: 'C', location: 'L', startDate: '2026-12-01', site: { name: 'Tower', address: 'X' },
    });
  mine = await project('Harbour Heights');
  other = await project('Lake View');
  site = String((await db('sites').findOne({ projectId: oid(mine.id) }))._id);
  await db('sites').updateMany({}, { $set: { phases: [{ _id: oid(PHASE), name: 'Foundation', status: 'ACTIVE', progress: 0 }] } });

  const add = async (key, roles, where) => {
    users[key] = await app.addUser(admin, { email: `${key.toLowerCase()}@example.test`, roles, ...where });
  };
  await add('PO', ['PO']);
  await add('PM', ['PM']);
  await add('BOTH', ['PO', 'PM']);
  await add('PMFM', ['PM', 'FM']);
  await add('FO', ['FO']);
  await add('FM', ['FM']);
  await add('AU', ['AU']);
  await add('SE', ['SE'], { siteIds: [site] });
  await add('SK', ['SK'], { warehouseIds: [central.id] });
  await add('WM', ['WM'], { warehouseIds: [central.id] });
  await add('WM2', ['WM'], { warehouseIds: [central.id] });
  await add('SKWM', ['SK', 'WM'], { warehouseIds: [central.id] });
  remote = await must(201, 'POST', '/warehouses', admin, { name: 'Remote', address: 'Hill Road' });
  await add('SKR', ['SK'], { warehouseIds: [remote.id] });
  await add('WMR', ['WM'], { warehouseIds: [remote.id] });
  await add('PJ', ['PJ'], { projectIds: [mine.id] });
  await add('PJ2', ['PJ'], { projectIds: [other.id] });
  // Storekeeper here, project manager of ANOTHER project (D121).
  await add('MIX', ['SK', 'PJ'], { warehouseIds: [central.id], projectIds: [other.id] });
  users.AD = await app.login(ADMIN.email, ADMIN.password);
}, 300_000);
afterAll(() => app.stop());

beforeEach(async () => {
  const clear = ['materials', 'suppliers', 'stockBalances', 'stockMovements', 'costEntries', 'materialCostBalances',
    'idempotencyKeys', 'auditLogs', 'budgets', 'materialPlans', 'siteRequests', 'reservations', 'requisitions', 'rfqs',
    'quotations', 'purchaseOrders', 'goodsReceipts'];
  for (const name of clear) await db(name).deleteMany({});
  await db('projects').updateMany({}, { $set: { status: 'ACTIVE' } });
  await db('warehouses').updateMany({}, { $set: { active: true } });
  const material = (name, unit, category, decimals) => must(201, 'POST', '/materials', users.WM, { name, category, unit, decimals });
  cement = await material('Cement', 'BAG', 'CEMENT_CONCRETE', 0);
  sand = await material('Sand', 'M3', 'AGGREGATES', 2);
  lanka = await must(201, 'POST', '/suppliers', users.PO, {
    name: 'Lanka Cement', contactName: 'A', phone: '011 234 5678', categories: ['CEMENT_CONCRETE'],
  });

  // 80 bags in stock at LKR 1,900.
  const source = {
    sourceType: 'OPENING_STOCK', sourceId: new mongoose.Types.ObjectId(), sourceLineId: new mongoose.Types.ObjectId(),
    materialId: cement.id, quantity: 80_000,
  };
  await app.connection.transaction(async (session) => {
    await app.services.stockRecords.receive({ ...source, warehouseId: central.id, userId: admin.id }, session);
    await app.services.costing.record(
      {
        ...source, type: 'OPENING_STOCK', from: { type: 'OPENING', id: central.id },
        to: { type: 'WAREHOUSE', id: central.id }, unitCostCents: 190_000,
      },
      session,
    );
  });
  const budget = await must(201, 'POST', '/budgets', users.FO, {
    projectId: mine.id, categories: [{ category: 'CEMENT_CONCRETE', amount: '5000000' }],
  });
  await step('budgets', '/budgets', budget, 'submit', users.FO);
  await step('budgets', '/budgets', budget, 'approve', users.FM);
  plan = await must(201, 'POST', '/material-plans', users.SE, {
    siteId: site, lines: [{ phaseId: PHASE, materialId: cement.id, quantity: '1000', wasteLimit: '5' }],
  });
  await step('materialPlans', '/material-plans', plan, 'submit', users.SE);
  await step('materialPlans', '/material-plans', plan, 'approve', users.PJ);
});
afterEach(() => vi.restoreAllMocks());


// ---- receipts ----
const today = () => businessDay();
const tomorrow = () => businessDay(new Date(Date.now() + 24 * 60 * 60 * 1000));
let notes = 0;
// One line of a receipt. Without "delivered", it is what was accepted and rejected.
const typed = (line, accepted, rejected = '0', more = {}) => ({
  orderLineId: line.id,
  delivered: String((Math.round(Number(accepted) * 1000) + Math.round(Number(rejected) * 1000)) / 1000),
  accepted,
  rejected,
  ...(Number(rejected) > 0 ? { reason: 'Torn bags' } : {}),
  ...more,
});
const body = (order, lines, more = {}) => ({
  purchaseOrderId: order.id,
  deliveryNoteNumber: `DN-${(notes += 1)}`,
  receivedDate: today(),
  lines,
  ...more,
});
const create = (order, lines, more, as = users.SK) => send('POST', '/goods-receipts', as, body(order, lines, more));
const draft = async (order, lines, more, as) => {
  const answer = await create(order, lines, more, as);
  expect(answer.status, answer.text).toBe(201);
  return answer.data;
};
const decide = async (receipt, action, as, more = {}, key = newKey()) =>
  keyed('goodsReceipts', '/goods-receipts', receipt, action, as, more, key);
const post = (receipt, as = users.WM, key) => decide(receipt, 'post', as, {}, key);
const reverse = (receipt, as = users.WM2, key) => decide(receipt, 'reverse', as, { reason: 'Wrong count' }, key);
const done = async (answer) => {
  const given = await answer;
  expect(given.status, given.text).toBe(200);
  return given.data;
};
// Accepts a quantity of the first line, posted.
const receive = async (order, accepted, rejected) => {
  const receipt = await draft(order, [typed(order.lines[0], accepted, rejected)]);
  await done(post(receipt));
  return receipt;
};
const view = (receipt, as = users.SK) => must(200, 'GET', `/goods-receipts/${receipt.id}`, as);

// A request for 200 bags: 80 reserved from stock, 120 on an issued order.
const siteOrder = async () => {
  const made = await siteOrderable();
  return { ...made, order: await issued(made.quotation) };
};
const refillOrder = async () => {
  const made = await refill();
  return { ...made, order: await issued(made.quotation) };
};

const balance = async (material = cement, warehouse = central) => {
  const found = await db('stockBalances').findOne({ warehouseId: oid(warehouse.id), materialId: oid(material.id) });
  return { onHand: found?.onHandQuantity ?? 0, reserved: found?.reservedQuantity ?? 0 };
};
const worth = async (material = cement) => {
  const found = await db('materialCostBalances').findOne({ locationId: oid(central.id), materialId: oid(material.id) });
  return { quantity: found?.quantity ?? 0, value: found?.valueCents ?? 0 };
};
const orderLine = async (order, index = 0) => (await stored(order)).lines[index];
const claimed = async (requisition) => (await requisitionDoc(requisition)).lines[0].claimedQuantity;
const requestFigures = async (request) => {
  const line = await requestLine(request);
  return { reserved: line.reservedQuantity, buying: line.requisitionedQuantity };
};
const held = async (request) =>
  (await db('reservations').find({ siteRequestId: oid(request.id) }).toArray()).reduce((sum, r) => sum + r.quantity, 0);
const committed = async () => (await position()).committedCents;
// 80 bags at the expected price, 120 at the order price, and the delivery charge.
const ORDERED = 80 * 190_000 + 120 * 192_000 + CHARGE;

// Everything a receipt can change, to prove that a refusal changed nothing.
const everything = async () => {
  const names = ['stockBalances', 'stockMovements', 'reservations', 'costEntries', 'materialCostBalances',
    'purchaseOrders', 'requisitions', 'siteRequests', 'goodsReceipts'];
  const found = {};
  for (const name of names) {
    const records = await db(name).find({}).sort({ _id: 1 }).toArray();
    found[name] = records.map((record) => ({ ...record, updatedAt: undefined, createdAt: undefined }));
  }
  return JSON.stringify(found);
};
const refused = async (answer, status, code) => {
  const before = await everything();
  const given = await answer();
  expect([given.status, given.error?.code], given.text).toEqual([status, code]);
  expect(await everything()).toBe(before);
  return given;
};

describe('posting a goods receipt', () => {
  it('order 120, deliver 75, accept 70, reject 5: every module changes once', async () => {
    const { request, requisition, order } = await siteOrder();
    expect(await committed()).toBe(ORDERED);
    const receipt = await draft(order, [typed(order.lines[0], '70', '5')]);
    expect(receipt).toMatchObject({
      number: expect.stringMatching(/^GRN-20\d\d-\d{4}$/),
      status: 'DRAFT',
      orderNumber: order.number,
      supplier: { name: 'Lanka Cement' },
      lines: [{ delivered: '75', accepted: '70', rejected: '5', reason: 'Torn bags', reserved: null, outstanding: '120' }],
    });
    // A draft changes nothing.
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
    await done(post(receipt));

    expect(await balance()).toEqual({ onHand: 150_000, reserved: 150_000 });
    expect(await worth()).toEqual({ quantity: 150_000, value: 80 * 190_000 + 70 * 192_000 });
    expect(await stored(order)).toMatchObject({ status: 'PARTLY_RECEIVED', lines: [{ acceptedQuantity: 70_000 }] });
    // 50 still being bought, not 45: rejected bags lower nothing.
    expect(await claimed(requisition)).toBe(50_000);
    expect(await requestFigures(request)).toEqual({ reserved: 150_000, buying: 50_000 });
    expect(await held(request)).toBe(150_000);
    expect(await db('stockMovements').countDocuments({ type: 'GOODS_RECEIPT', sourceType: 'GRN', signedQuantity: 70_000 })).toBe(1);
    expect(await view(receipt)).toMatchObject({ status: 'POSTED', lines: [{ reserved: '70', outstanding: '50' }] });
    expect(await audits('goodsReceipt.post')).toBe(1);
    // Delivered goods are counted once, as before (F070).
    expect(await committed()).toBe(ORDERED);
  });

  it('receives the rest, and the value and the budget stay exact', async () => {
    const { request, requisition, order } = await siteOrder();
    await receive(order, '70', '5');
    await receive(order, '50');
    expect(await status(order)).toBe('RECEIVED');
    expect(await claimed(requisition)).toBe(0);
    expect(await requestFigures(request)).toEqual({ reserved: 200_000, buying: 0 });
    expect(await worth()).toEqual({ quantity: 200_000, value: 80 * 190_000 + 120 * 192_000 });
    expect(await committed()).toBe(ORDERED);
  });

  it('closes the rest short after a partial receipt: only the missing bags are short again', async () => {
    const { request, requisition, order } = await siteOrder();
    await receive(order, '70', '5');
    await done(closeShort(order));
    expect(await status(order)).toBe('CLOSED_SHORT');
    expect(await claimed(requisition)).toBe(0);
    expect(await requestFigures(request)).toEqual({ reserved: 150_000, buying: 0 });
    // 70 stay at the order price; 50 are short again at the expected price.
    expect(await committed()).toBe(80 * 190_000 + 70 * 192_000 + 50 * 190_000 + CHARGE);
  });

  it('uses the price of what was bought as the next expected price', async () => {
    const { order } = await siteOrder();
    expect((await app.services.costing.getExpectedPrice(cement.id)).unitPriceCents).toBe(190_000);
    const receipt = await receive(order, '70');
    expect((await app.services.costing.getExpectedPrice(cement.id)).unitPriceCents).toBe(192_000);
    await done(reverse(receipt));
    expect((await app.services.costing.getExpectedPrice(cement.id)).unitPriceCents).toBe(190_000);
  });

  it('saves a receipt where everything was rejected, and changes nothing else', async () => {
    const { order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '0', '75')]);
    const before = await everything();
    await done(post(receipt));
    const after = await view(receipt);
    expect(after).toMatchObject({ status: 'POSTED', lines: [{ accepted: '0', rejected: '75', reserved: '0' }] });
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
    expect(await status(order)).toBe('ISSUED');
    const parts = (text) => { const { goodsReceipts, purchaseOrders, ...rest } = JSON.parse(text); return { rest, lines: purchaseOrders[0].lines, goodsReceipts: goodsReceipts.length }; };
    expect(parts(await everything())).toEqual(parts(before));
    // It can be reversed, and the order can still be cancelled: nothing was accepted.
    await done(reverse(receipt));
    await moved(order, 'cancel');
  });

  it('gives free stock for a refill and for a closed site request', async () => {
    const { order } = await refillOrder();
    const first = await receive(order, '50');
    expect(await balance()).toEqual({ onHand: 130_000, reserved: 0 });
    expect((await view(first)).lines[0]).toMatchObject({ forSiteRequest: false, reserved: null });

    const site2 = await siteOrder();
    expect((await closeRequest(site2.request)).status).toBe(200);
    await receive(site2.order, '70');
    expect(await balance()).toEqual({ onHand: 200_000, reserved: 0 });
    expect(await requestFigures(site2.request)).toEqual({ reserved: 0, buying: 0 });
    expect(await held(site2.request)).toBe(0);
    // A closed request commits nothing: only the unbilled delivery charge is left.
    expect(await committed()).toBe(CHARGE);
  });

  it('works on hold and with an inactive material and warehouse', async () => {
    const { order } = await siteOrder();
    await db('projects').updateMany({}, { $set: { status: 'ON_HOLD' } });
    await db('materials').updateOne({ _id: oid(cement.id) }, { $set: { active: false } });
    await db('warehouses').updateOne({ _id: oid(central.id) }, { $set: { active: false } });
    const receipt = await receive(order, '70');
    expect(await balance()).toEqual({ onHand: 150_000, reserved: 150_000 });
    await done(reverse(receipt));
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
  });

  it('ends partial receipts at exactly the value of the order, also after a reversal', async () => {
    const requisition = await approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'REPLENISHMENT', warehouseId: central.id, requiredDate: LATER,
        lines: [{ materialId: sand.id, quantity: '1' }],
      }),
    );
    const quotation = await selected(requisition, {});
    await db('quotations').updateOne({ _id: oid(quotation.id) }, { $set: { 'lines.0.netUnitPriceCents': 10_001 } });
    const order = await issued(quotation);
    await receive(order, '0.33');
    const middle = await receive(order, '0.33');
    await done(reverse(middle));
    await receive(order, '0.33');
    await receive(order, '0.34');
    expect(await worth(sand)).toEqual({ quantity: 1000, value: 10_001 });
  });
});

describe('receipts that build on each other', () => {
  it('posts several lines at once, also one where everything was rejected, and reverses them', async () => {
    const { order } = await refillOrder();
    const [bags, m3] = order.lines;
    const receipt = await draft(order, [typed(bags, '50'), typed(m3, '0', '2.5')]);
    await done(post(receipt));
    expect(await balance()).toEqual({ onHand: 130_000, reserved: 0 });
    expect(await balance(sand)).toEqual({ onHand: 0, reserved: 0 });
    expect(await status(order)).toBe('PARTLY_RECEIVED');
    const second = await draft(order, [typed(m3, '2.5')]);
    await done(post(second));
    expect(await status(order)).toBe('RECEIVED');
    await done(reverse(receipt));
    expect(await stored(order)).toMatchObject({
      status: 'PARTLY_RECEIVED',
      lines: [{ acceptedQuantity: 0 }, { acceptedQuantity: 2500 }],
    });
  });

  it('reverses the first of two receipts and keeps the second exactly', async () => {
    const { request, requisition, order } = await siteOrder();
    const first = await receive(order, '70');
    await receive(order, '50');
    await done(reverse(first));
    expect(await balance()).toEqual({ onHand: 130_000, reserved: 130_000 });
    expect(await worth()).toEqual({ quantity: 130_000, value: 80 * 190_000 + 50 * 192_000 });
    expect(await claimed(requisition)).toBe(70_000);
    expect(await requestFigures(request)).toEqual({ reserved: 130_000, buying: 70_000 });
    expect(await committed()).toBe(ORDERED);
    await receive(order, '70');
    expect(await status(order)).toBe('RECEIVED');
    expect(await worth()).toEqual({ quantity: 200_000, value: 80 * 190_000 + 120 * 192_000 });
  });

  it('keeps the opening stock in place while a receipt counts on it', async () => {
    const { order } = await refillOrder();
    const receipt = await receive(order, '50');
    const opening = await db('stockMovements').findOne({ type: 'OPENING' });
    const reverseOpening = () =>
      send('POST', `/opening-stock/${opening._id}/reverse`, users.WM, { reason: 'Wrong' }, { 'idempotency-key': newKey() });
    // Posted by the administrator in this test's setup, so any manager may reverse it.
    await refused(reverseOpening, 409, 'HAS_DEPENDENT_RECORDS');
    await done(reverse(receipt));
    expect((await reverseOpening()).status).toBe(200);
    expect(await balance()).toEqual({ onHand: 0, reserved: 0 });
    expect(await worth()).toEqual({ quantity: 0, value: 0 });
  });
});

describe('what a draft accepts', () => {
  it('needs delivered to be accepted plus rejected, a reason, and lines of this order', async () => {
    const { order } = await siteOrder();
    const line = order.lines[0];
    const bad = async (lines, field) => {
      const answer = await refused(() => create(order, lines), 422, 'INVALID_INPUT');
      expect(answer.error.fieldErrors[0].field).toBe(field);
    };
    await bad([typed(line, '70', '5', { delivered: '80' })], 'lines.0.delivered');
    await bad([typed(line, '0')], 'lines.0.delivered');
    await bad([typed(line, '70', '5', { reason: '  ' })], 'lines.0.reason');
    await bad([typed(line, '10'), typed(line, '10')], 'lines.1.orderLineId');
    await bad([typed({ id: 'f'.repeat(24) }, '10')], 'lines.0.orderLineId');
    await bad([typed(line, '1.5')], 'lines.0.delivered');
  });

  it('never accepts more than is outstanding: the extra is recorded as rejected', async () => {
    const { order } = await siteOrder();
    await refused(() => create(order, [typed(order.lines[0], '121')]), 409, 'EXCEEDS_ORDER');
    const receipt = await draft(order, [typed(order.lines[0], '120', '10')]);
    // Another delivery is posted first: this draft now accepts too much.
    await receive(order, '50');
    await refused(() => post(receipt), 409, 'EXCEEDS_ORDER');
    expect((await view(receipt)).status).toBe('DRAFT');
  });

  it('needs an issued order that is still open', async () => {
    const { quotation } = await siteOrderable();
    const order = await approved(quotation);
    await refused(() => create(order, [typed(order.lines[0], '10')]), 409, 'WRONG_STATUS');
    await moved(order, 'issue');
    const all = await draft(order, [typed(order.lines[0], '0', '10')]);
    await moved(order, 'cancel');
    // Also a receipt that accepts nothing.
    await refused(() => post(all), 409, 'WRONG_STATUS');
  });

  it('checks the received date when created, changed and posted', async () => {
    const { order } = await siteOrder();
    const line = typed(order.lines[0], '10');
    await refused(() => create(order, [line], { receivedDate: tomorrow() }), 422, 'INVALID_INPUT');
    await refused(() => create(order, [line], { receivedDate: yesterday() }), 422, 'INVALID_INPUT');
    const receipt = await draft(order, [line]);
    for (const receivedDate of [tomorrow(), yesterday()]) {
      await refused(
        () => send('PATCH', `/goods-receipts/${receipt.id}`, users.SK, { version: 1, receivedDate }),
        422,
        'INVALID_INPUT',
      );
    }
    await set('goodsReceipts', receipt.id, { receivedDate: new Date(yesterday()) });
    await refused(() => post(receipt), 422, 'INVALID_INPUT');
    // The day the order was issued is allowed.
    await set('purchaseOrders', order.id, { issuedAt: new Date(`${yesterday()}T06:00:00Z`) });
    await done(post(receipt));
  });

  it('takes one delivery note once for an order, whatever its case and spaces', async () => {
    const first = await siteOrder();
    const second = await refillOrder();
    const note = { deliveryNoteNumber: 'DN 77 a' };
    const receipt = await draft(first.order, [typed(first.order.lines[0], '10')], note);
    const again = () => create(first.order, [typed(first.order.lines[0], '10')], { deliveryNoteNumber: '  dn   77 A ' });
    await refused(again, 409, 'DUPLICATE_NUMBER');
    await draft(second.order, [typed(second.order.lines[0], '10')], note);
    const other = await draft(first.order, [typed(first.order.lines[0], '10')]);
    await refused(
      () => send('PATCH', `/goods-receipts/${other.id}`, users.SK, { version: 1, deliveryNoteNumber: 'DN 77 A' }),
      409,
      'DUPLICATE_NUMBER',
    );
    // The database refuses it too.
    const copy = await one('goodsReceipts', receipt.id);
    await expect(db('goodsReceipts').insertOne({ ...copy, _id: new mongoose.Types.ObjectId(), number: 'GRN-X' })).rejects.toMatchObject({
      code: 11000,
    });
    // Still taken once posted, free once reversed.
    await done(post(receipt));
    await refused(again, 409, 'DUPLICATE_NUMBER');
    await done(reverse(receipt));
    expect((await again()).status).toBe(201);
  });

  it('can be changed and deleted while it is a draft, and never after', async () => {
    const { order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '10')]);
    const changed = await must(200, 'PATCH', `/goods-receipts/${receipt.id}`, users.SK, {
      version: 1, lines: [typed(order.lines[0], '20', '1')],
    });
    expect(changed).toMatchObject({ version: 2, lines: [{ accepted: '20', delivered: '21' }] });
    await refused(() => send('DELETE', `/goods-receipts/${receipt.id}`, users.SK, { version: 1 }), 409, 'OLD_VERSION');
    await refused(() => decide(receipt, 'post', users.WM, { version: 1 }), 409, 'OLD_VERSION');
    const other = await draft(order, [typed(order.lines[0], '10')]);
    await must(200, 'DELETE', `/goods-receipts/${other.id}`, users.SK, { version: 1 });
    await done(post(receipt));
    for (const action of [
      () => send('DELETE', `/goods-receipts/${receipt.id}`, users.SK, { version: 3 }),
      () => send('PATCH', `/goods-receipts/${receipt.id}`, users.SK, { version: 3, deliveryNoteNumber: 'X' }),
    ]) {
      await refused(action, 409, 'WRONG_STATUS');
    }
  });
});

describe('reversing a goods receipt', () => {
  it('gives back exactly what it posted, and the order can be cancelled and ordered again', async () => {
    const { request, requisition, quotation, order } = await siteOrder();
    const receipt = await receive(order, '70', '5');
    await done(reverse(receipt));
    expect(await view(receipt)).toMatchObject({ status: 'REVERSED' });
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
    expect(await worth()).toEqual({ quantity: 80_000, value: 80 * 190_000 });
    expect(await stored(order)).toMatchObject({ status: 'ISSUED', lines: [{ acceptedQuantity: 0, receivedForRequestQuantity: 0 }] });
    expect(await claimed(requisition)).toBe(120_000);
    expect(await requestFigures(request)).toEqual({ reserved: 80_000, buying: 120_000 });
    expect(await held(request)).toBe(80_000);
    expect(await committed()).toBe(ORDERED);
    const movements = await db('stockMovements').find({ sourceType: 'GRN' }).sort({ signedQuantity: -1 }).toArray();
    expect(movements.map((m) => [m.type, m.signedQuantity, m.active])).toEqual([
      ['GOODS_RECEIPT', 70_000, false],
      ['GOODS_RECEIPT_REVERSAL', -70_000, false],
    ]);
    expect(String(movements[1].reversesId)).toBe(String(movements[0]._id));
    await refused(() => reverse(receipt), 409, 'WRONG_STATUS');
    // Nothing is accepted any more.
    await moved(order, 'cancel');
    await issued(quotation);
    await refused(() => createOrder(quotation), 409, 'WRONG_STATUS');
  });

  it('after a close short leaves the bags short: they are bought again, never twice', async () => {
    const { request, requisition, quotation, order } = await siteOrder();
    const receipt = await receive(order, '70');
    await done(closeShort(order));
    await done(reverse(receipt));
    expect(await stored(order)).toMatchObject({
      status: 'CLOSED_SHORT',
      lines: [{ acceptedQuantity: 0, closedQuantity: 120_000 }],
    });
    expect(await claimed(requisition)).toBe(0);
    expect(await requestFigures(request)).toEqual({ reserved: 80_000, buying: 0 });
    expect(await committed()).toBe(200 * 190_000);
    // The old order takes nothing more and its quotation cannot be ordered again.
    await refused(() => create(order, [typed(order.lines[0], '10')]), 409, 'WRONG_STATUS');
    await refused(() => move(order, 'cancel'), 409, 'HAS_DEPENDENT_RECORDS');
    await refused(() => createOrder(quotation), 409, 'WRONG_STATUS');
    // The 120 bags are bought again, once.
    const again = await send('POST', '/requisitions', users.PO, {
      sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
      lines: [{ siteRequestLineId: request.lines[0].id, quantity: '121' }],
    });
    expect(again.status, again.text).toBe(422);
    const second = await approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
        lines: [{ siteRequestLineId: request.lines[0].id, quantity: '120' }],
      }),
    );
    const next = await issued(await selected(second));
    await receive(next, '120');
    expect(await requestFigures(request)).toEqual({ reserved: 200_000, buying: 0 });
    expect(await balance()).toEqual({ onHand: 200_000, reserved: 200_000 });
  });

  it('on an order with another line closed short reopens only its own line', async () => {
    const { order } = await refillOrder();
    const receipt = await receive(order, '50');
    await done(closeShort(order, [order.lines[1].id]));
    expect(await status(order)).toBe('CLOSED_SHORT');
    await done(reverse(receipt));
    expect(await stored(order)).toMatchObject({
      status: 'ISSUED',
      lines: [{ acceptedQuantity: 0, closedQuantity: 0 }, { closedQuantity: 2500 }],
    });
    // Still no cancel (D152); the reopened line can be received or closed.
    await refused(() => move(order, 'cancel'), 409, 'HAS_DEPENDENT_RECORDS');
    await receive(order, '50');
    expect(await status(order)).toBe('CLOSED_SHORT');
  });

  it('after the site request was closed takes free stock only', async () => {
    const { request, order } = await siteOrder();
    const receipt = await receive(order, '70');
    expect((await closeRequest(request)).status).toBe(200);
    expect(await balance()).toEqual({ onHand: 150_000, reserved: 0 });
    await done(reverse(receipt));
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 0 });
    expect(await requestFigures(request)).toEqual({ reserved: 0, buying: 0 });
    expect(await status(order)).toBe('ISSUED');
  });

  it('is refused once the goods are billed', async () => {
    const { order } = await siteOrder();
    const receipt = await receive(order, '70');
    const line = String((await orderLine(order))._id);
    await app.connection.transaction((session) => app.services.orderRecords.addBilled(line, 1000, session));
    await refused(() => reverse(receipt), 409, 'HAS_DEPENDENT_RECORDS');
  });

  it('is refused when the stock is held for somebody else', async () => {
    const { order } = await refillOrder();
    const receipt = await receive(order, '50');
    // A site request takes 100 of the 130 bags: only 30 of the 50 could be given back.
    await approvedSiteRequest('100');
    expect(await balance()).toEqual({ onHand: 130_000, reserved: 100_000 });
    await refused(() => reverse(receipt), 409, 'INSUFFICIENT_STOCK');
  });
});

describe('who may do what', () => {
  it('lets the storekeeper prepare, a manager post and another manager reverse', async () => {
    const { order } = await siteOrder();
    const lines = [typed(order.lines[0], '10')];
    for (const user of [users.WM, users.PO, users.PM, users.AD]) {
      await refused(() => create(order, lines, {}, user), 403, 'NOT_ALLOWED');
    }
    const receipt = await draft(order, lines);
    for (const user of [users.SK, users.PM, users.AD]) await refused(() => post(receipt, user), 403, 'NOT_ALLOWED');
    const own = await draft(order, lines, {}, users.SKWM);
    await refused(() => post(own, users.SKWM), 403, 'SAME_PERSON');
    await done(post(receipt));
    await refused(() => reverse(receipt, users.SK), 403, 'NOT_ALLOWED');
    await refused(() => reverse(receipt, users.WM), 403, 'SAME_PERSON');
    await refused(() => decide(receipt, 'reverse', users.WM2, { reason: ' ' }), 422, 'INVALID_INPUT');
    for (const user of [users.PO, users.FO, users.AU]) await view(receipt, user);
    for (const user of [users.SE, users.PJ, users.AD]) {
      await refused(() => send('GET', `/goods-receipts/${receipt.id}`, user), 403, 'NOT_ALLOWED');
    }
  });

  it('hides another warehouse completely, also for a saved answer', async () => {
    const { order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '10')]);
    await refused(() => create(order, [typed(order.lines[0], '10')], {}, users.SKR), 404, 'NOT_FOUND');
    await refused(() => send('GET', `/goods-receipts/${receipt.id}`, users.SKR), 404, 'NOT_FOUND');
    await refused(() => send('PATCH', `/goods-receipts/${receipt.id}`, users.SKR, { version: 1, deliveryNoteNumber: 'X' }), 404, 'NOT_FOUND');
    await refused(() => send('DELETE', `/goods-receipts/${receipt.id}`, users.SKR, { version: 1 }), 404, 'NOT_FOUND');
    await refused(() => post(receipt, users.WMR), 404, 'NOT_FOUND');
    expect(await must(200, 'GET', '/goods-receipts', users.SKR)).toEqual([]);
    expect(await must(200, 'GET', '/goods-receipts', users.SK)).toHaveLength(1);

    const version = 1;
    const key = newKey();
    const send1 = () => send('POST', `/goods-receipts/${receipt.id}/post`, users.WM, { version }, { 'idempotency-key': key });
    expect((await send1()).status).toBe(200);
    const where = { email: 'wm@example.test' };
    const { warehouseIds } = await db('users').findOne(where);
    // Put back also when this fails: the other tests use this user (F092).
    try {
      await db('users').updateOne(where, { $set: { warehouseIds: [oid(remote.id)] } });
      await refused(send1, 404, 'NOT_FOUND');
      await refused(() => reverse(receipt, users.WMR), 404, 'NOT_FOUND');
    } finally {
      await db('users').updateOne(where, { $set: { warehouseIds } });
    }
    await done(reverse(receipt));
  });

  it('shows the storekeeper and warehouse manager no price anywhere', async () => {
    const { order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70', '5')]);
    const key = newKey();
    await done(post(receipt, users.WM, key));
    await done(reverse(receipt));
    const seen = [];
    for (const user of [users.SK, users.WM]) {
      seen.push((await send('GET', `/goods-receipts/${receipt.id}`, user)).text);
      seen.push((await send('GET', '/goods-receipts', user)).text);
      seen.push((await send('GET', `/purchase-orders/${order.id}`, user)).text);
      seen.push((await send('GET', '/stock/movements', user)).text);
    }
    seen.push((await create(order, [typed(order.lines[0], '500')])).text);
    seen.push((await reverse(receipt)).text);
    const saved = await db('idempotencyKeys').find({ action: /goods-receipts/ }).toArray();
    expect(saved.length).toBeGreaterThan(0);
    seen.push(saved.map((entry) => entry.savedAnswer).join());
    const entries = await db('auditLogs').find({ recordType: 'goodsReceipt' }).toArray();
    expect(entries.length).toBeGreaterThan(2);
    seen.push(JSON.stringify(entries.map(({ changes, submittedContent, reason }) => ({ changes, submittedContent, reason }))));
    for (const text of seen) {
      // Field names of a price, and the two prices of this order.
      const found = /.{0,80}(unitPrice|netUnit|lineTotal|cents|"total":"|deliveryCharge"|averageCost|"value|1920\.00|192000|1900\.00).{0,80}/i.exec(text);
      expect(found?.[0]).toBeUndefined();
    }
  });
});

describe('nothing is saved when one part fails', () => {
  const broken = async (prototype, method, when, answer) => {
    const before = await everything();
    const real = prototype[method];
    const spy = vi.spyOn(prototype, method).mockImplementation(async function (...given) {
      if (when(...given)) throw new Error('Broken on purpose');
      return real.apply(this, given);
    });
    expect((await answer()).status, method).toBe(500);
    expect(spy.mock.calls.some((call) => when(...call)), method).toBe(true);
    spy.mockRestore();
    expect(await everything(), method).toBe(before);
  };
  const always = () => true;
  const audited = (action) => (entry) => entry.action === action;

  it('in posting', async () => {
    const { order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70', '5')]);
    const steps = [
      [OrderRecords, 'lockForReceipt'], [OrderRecords, 'addAccepted'], [StockRecords, 'receive'],
      [CostingService, 'record'], [RequestRecords, 'removeRequisitioned'], [StockRecords, 'reserve'],
      [RequestRecords, 'addReserved'], [AuditService, 'write', audited('goodsReceipt.post')],
    ];
    for (const [service, method, when = always] of steps) {
      await broken(service.prototype, method, when, () => post(receipt));
    }
    await done(post(receipt));
  });

  it('in reversing', async () => {
    const { order } = await siteOrder();
    const receipt = await receive(order, '70');
    const steps = [
      [StockRecords, 'release'], [RequestRecords, 'removeReserved'], [StockRecords, 'reverseReceipt'],
      [OrderRecords, 'removeAccepted'], [RequestRecords, 'addRequisitioned'], [CostingService, 'reverse'],
      [AuditService, 'write', audited('goodsReceipt.reverse')],
    ];
    for (const [service, method, when = always] of steps) {
      await broken(service.prototype, method, when, () => reverse(receipt));
    }
    await done(reverse(receipt));
  });
});

describe('two changes at the same moment', () => {
  // Stock, reservations, claims and order must always agree, whoever was first.
  const consistent = async (request, order) => {
    const stock = await balance();
    const line = await orderLine(order);
    const figures = await requestFigures(request);
    expect(stock.onHand).toBe(80_000 + line.acceptedQuantity);
    expect(stock.reserved).toBe(await held(request));
    expect(figures.reserved).toBe(stock.reserved);
    expect(line.acceptedQuantity + line.closedQuantity).toBeLessThanOrEqual(line.orderedQuantity);
    expect((await worth()).quantity).toBe(stock.onHand);
  };

  it('posts once, also with the same key', async () => {
    const { request, order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70')]);
    const key = newKey();
    const once = () => send('POST', `/goods-receipts/${receipt.id}/post`, users.WM, { version: 1 }, { 'idempotency-key': key });
    const answers = await Promise.all([once(), once()]);
    expect(statuses(answers)).toEqual([200, 200]);
    expect(answers[0].data).toEqual(answers[1].data);
    expect((await once()).data).toEqual(answers[0].data);
    await refused(() => post(receipt), 409, 'WRONG_STATUS');
    expect((await orderLine(order)).acceptedQuantity).toBe(70_000);
    expect(await audits('goodsReceipt.post')).toBe(1);
    await consistent(request, order);
  });

  it('posts one receipt once when two managers press at once', async () => {
    const { request, order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70')]);
    const answers = await Promise.all([post(receipt), post(receipt, users.WM2)]);
    expect(statuses(answers)).toEqual([200, 409]);
    expect((await orderLine(order)).acceptedQuantity).toBe(70_000);
    await consistent(request, order);
  });

  it('never accepts more than was ordered with two receipts', async () => {
    const { request, order } = await siteOrder();
    const first = await draft(order, [typed(order.lines[0], '70')]);
    const second = await draft(order, [typed(order.lines[0], '70')]);
    const answers = await Promise.all([post(first), post(second, users.WM2)]);
    expect(statuses(answers)).toEqual([200, 409]);
    expect((await orderLine(order)).acceptedQuantity).toBe(70_000);
    await consistent(request, order);
  });

  it('posts and cancels: only one of the two', async () => {
    const { request, order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70')]);
    const answers = await Promise.all([post(receipt), move(order, 'cancel')]);
    expect(statuses(answers)).toEqual([200, 409]);
    await consistent(request, order);
  });

  it.each([
    ['cancelling', (order) => move(order, 'cancel')],
    ['closing short', (order) => closeShort(order)],
  ])('in the middle of posting: %s does not slip through', async (_name, other) => {
    const { request, order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70')]);
    const meanwhile = during(OrderRecords.prototype, 'addAccepted', () => true, () => other(order));
    const first = await post(receipt);
    expect(meanwhile.answer).toBeDefined();
    const answers = [first.status, meanwhile.answer.status];
    expect(answers.filter((code) => code === 200).length, `${first.text} ${meanwhile.answer.text}`).toBeGreaterThan(0);
    const line = await orderLine(order);
    // Cancelled means nothing was accepted; closed short means only the rest was closed.
    if ((await status(order)) === 'CANCELLED') expect(line.acceptedQuantity).toBe(0);
    await consistent(request, order);
  });

  it('a receipt that accepts nothing does not pass while the order is cancelled', async () => {
    const { order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '0', '5')]);
    const meanwhile = during(OrderRecords.prototype, 'lockForReceipt', () => true, () => move(order, 'cancel'));
    const first = await post(receipt);
    expect(statuses([first, meanwhile.answer]), `${first.text} ${meanwhile.answer.text}`).toEqual([200, 409]);
  });

  it('posts and closes short', async () => {
    const { request, order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70')]);
    const [posting, closing] = await Promise.all([post(receipt), closeShort(order)]);
    expect([posting.status, closing.status]).toContain(200);
    await consistent(request, order);
  });

  it.each([
    ['at once', false],
    ['in the middle of posting', true],
    ['just after posting, from a page opened before it', 'after'],
  ])('posts while the site request is closed, %s: the goods end as free stock', async (_name, when) => {
    const { request, requisition, order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70')]);
    let closing;
    if (when === true) {
      const meanwhile = during(OrderRecords.prototype, 'addAccepted', () => true, () => closeRequest(request));
      await done(post(receipt));
      closing = meanwhile.answer;
    } else if (when === 'after') {
      const { version } = await one('siteRequests', request.id);
      await done(post(receipt));
      closing = await send('POST', `/site-requests/${request.id}/close`, users.PJ, { version, reason: 'Stopped' }, {
        'idempotency-key': newKey(),
      });
      expect(closing.error?.code, closing.text).toBe('OLD_VERSION');
    } else {
      const [posting, answer] = await Promise.all([post(receipt), closeRequest(request)]);
      expect(posting.status, posting.text).toBe(200);
      closing = answer;
    }
    // Posting changes the request. A close that meets it is refused once, as changed
    // (D112) or busy, and then closes with what the person sees now.
    if (closing.status !== 200) {
      expect(['OLD_VERSION', 'TRY_AGAIN'], closing.text).toContain(closing.error?.code);
      expect((await closeRequest(request)).status).toBe(200);
    }
    expect(await balance()).toEqual({ onHand: 150_000, reserved: 0 });
    expect(await requestFigures(request)).toEqual({ reserved: 0, buying: 0 });
    expect(await claimed(requisition)).toBe(0);
    expect(await held(request)).toBe(0);
  });

  it('reverses once when two managers press at once', async () => {
    const { request, order } = await siteOrder();
    const receipt = await draft(order, [typed(order.lines[0], '70')], {}, users.SK);
    await done(post(receipt));
    const answers = await Promise.all([reverse(receipt), reverse(receipt, users.SKWM)]);
    expect(statuses(answers)).toEqual([200, 409]);
    expect((await orderLine(order)).acceptedQuantity).toBe(0);
    await consistent(request, order);
  });

  it.each([
    ['at once', false],
    ['in the middle of the reversal', true],
  ])('reverses while another request takes the same stock, %s', async (_name, inside) => {
    const { order } = await refillOrder();
    const receipt = await receive(order, '50');
    const request = await must(201, 'POST', '/site-requests', users.SE, {
      materialPlanId: plan.id, warehouseId: central.id, priority: 'NORMAL', requiredDate: LATER,
      lines: [{ planLineId: plan.lines[0].id, quantity: '130' }],
    });
    await step('siteRequests', '/site-requests', request, 'submit', users.SE);
    const take = () => keyed('siteRequests', '/site-requests', request, 'approve', users.PJ);
    if (inside) {
      const meanwhile = during(StockRecords.prototype, 'reverseReceipt', () => true, take);
      await reverse(receipt);
      expect(meanwhile.answer).toBeDefined();
    } else {
      await Promise.all([reverse(receipt), take()]);
    }
    const stock = await balance();
    expect(stock.reserved).toBeLessThanOrEqual(stock.onHand);
    const reversed = (await one('goodsReceipts', receipt.id)).status === 'REVERSED';
    expect(stock.onHand).toBe(reversed ? 80_000 : 130_000);
    expect(stock.reserved).toBe(await held(request));
  });

  it('reverses while the order is closed short', async () => {
    const { request, order } = await siteOrder();
    const receipt = await receive(order, '70');
    const [reversal] = await Promise.all([reverse(receipt), closeShort(order)]);
    expect(reversal.status, reversal.text).toBe(200);
    await consistent(request, order);
    const line = await orderLine(order);
    // What is being bought is exactly what the open order still has to deliver.
    const figures = await requestFigures(request);
    expect(figures.buying).toBe(line.closedQuantity > 0 ? 0 : 120_000);
  });
});
