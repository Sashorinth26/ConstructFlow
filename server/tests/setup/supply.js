// The whole chain before a material issue, with the real services: users and places, a
// material plan, an approved budget, 80 bags of opening stock, site requests, orders and
// goods receipts. Used by the tests of material issues. Owner: M2.
import { businessDay } from '@constructflow/shared/src/dates.js';
import mongoose from 'mongoose';
import { expect, vi } from 'vitest';

import { ADMIN, startAuthApp } from './authApp.js';

export let app;
export let admin;
export const users = {};
export let central;
export let remote;
export let mine;
export let other;
export let site;
export let cement;
export let sand;
export let lanka;
export const PHASE = 'a1'.repeat(12);
export const LATER = '2030-01-31';
export const yesterday = () => businessDay(new Date(Date.now() - 24 * 60 * 60 * 1000));
// LKR 1,900 from the opening stock, LKR 1,920 quoted, LKR 1,500 delivery.
export const CHARGE = 150_000;
export const send = (method, path, as, body, headers) => app.call(method, path, { as, body, headers });
export const must = async (status, method, path, as, body, headers) => {
  const answer = await send(method, path, as, body, headers);
  if (answer.status !== status) throw new Error(`${method} ${path}: ${answer.text}`);
  return answer.data;
};
export const db = (name) => app.connection.db.collection(name);
export const oid = (id) => new mongoose.Types.ObjectId(id);
export const one = (name, id) => db(name).findOne({ _id: oid(id) });
export const version = async (collection, id) => (await one(collection, id))?.version ?? 1;
export let keys = 0;
export const newKey = () => `rfq-key-${(keys += 1)}-abcdef`;
export const audits = (action) => app.audits().countDocuments({ action, result: 'SUCCESS' });
export const set = (collection, id, values) => db(collection).updateOne({ _id: oid(id) }, { $set: values });


// ---- the records before an order ----
export const keyed = async (collection, path, record, action, as, more = {}, key = newKey()) =>
  send('POST', `${path}/${record.id}/${action}`, as, { version: await version(collection, record.id), ...more }, {
    'idempotency-key': key,
  });
export const step = async (...given) => {
  const answer = await keyed(...given);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};
export const approveRequisition = async (made) => {
  await step('requisitions', '/requisitions', made, 'submit', users.PO);
  await step('requisitions', '/requisitions', made, 'approve', users.PM);
  return must(200, 'GET', `/requisitions/${made.id}`, users.PM);
};
// A selected quotation for every line of an approved requisition: LKR 1,920 for each unit.
export const selected = async (requisition, more = {}) => {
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
export const refill = async () => {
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

export let plan;
export const approvedSiteRequest = async (quantity) => {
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
export const siteOrderable = async (quantity = '200') => {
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
export const requestLine = async (request) => (await one('siteRequests', request.id)).lines[0];
export const requisitionDoc = (requisition) => one('requisitions', requisition.id);
export const closeRequest = (request) => keyed('siteRequests', '/site-requests', request, 'close', users.PJ, { reason: 'Stopped' });

// ---- orders ----
export const createOrder = (quotation, as = users.PO, more = {}) =>
  send('POST', '/purchase-orders', as, { quotationId: quotation.id, promisedDate: LATER, ...more });
export const order = async (quotation) => {
  const answer = await createOrder(quotation);
  expect(answer.status, answer.text).toBe(201);
  return answer.data;
};
export const move = async (made, action, as, more = {}, key = newKey()) => {
  const who = as ?? { submit: users.PO, approve: users.PM, reject: users.PM, issue: users.PO }[action] ?? users.PM;
  const reason = ['reject', 'cancel', 'close-short'].includes(action) ? { reason: 'Why' } : {};
  return keyed('purchaseOrders', '/purchase-orders', made, action, who, { ...reason, ...more }, key);
};
export const moved = async (made, action, as, more) => {
  const answer = await move(made, action, as, more);
  expect(answer.status, answer.text).toBe(200);
  return answer.data;
};
export const approved = async (quotation) => {
  const made = await order(quotation);
  await moved(made, 'submit');
  await moved(made, 'approve');
  return made;
};
export const issued = async (quotation) => {
  const made = await approved(quotation);
  await moved(made, 'issue');
  return made;
};
export const closeShort = (made, lineIds, as, key) => move(made, 'close-short', as, { lineIds: lineIds ?? made.lines.map((l) => l.id) }, key);
export const stored = (made) => one('purchaseOrders', made.id);
export const status = async (made) => (await stored(made)).status;
export const position = () => app.services.budgetRecords.getPosition(mine.id);
// Runs `other` once, in the middle of an open transaction of the first action.
export const during = (prototype, method, when, other) => {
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
export const statuses = (answers) => answers.map((answer) => answer.status).sort();
export async function startSupply() {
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
}

export async function freshSupply() {
  const clear = ['materials', 'suppliers', 'stockBalances', 'stockMovements', 'costEntries', 'materialCostBalances',
    'idempotencyKeys', 'auditLogs', 'budgets', 'materialPlans', 'siteRequests', 'reservations', 'requisitions', 'rfqs',
    'quotations', 'purchaseOrders', 'goodsReceipts', 'materialIssues', 'siteReceipts', 'siteBalances', 'transitDiscrepancies'];
  for (const name of clear) await db(name).deleteMany({});
  await db('projects').updateMany({}, { $set: { status: 'ACTIVE' } });
  await db('warehouses').updateMany({}, { $set: { active: true } });
  await db('sites').updateMany({}, { $set: { status: 'ACTIVE' } });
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
}


// ---- receipts ----
export const today = () => businessDay();
export const tomorrow = () => businessDay(new Date(Date.now() + 24 * 60 * 60 * 1000));
export let notes = 0;
// One line of a receipt. Without "delivered", it is what was accepted and rejected.
export const typed = (line, accepted, rejected = '0', more = {}) => ({
  orderLineId: line.id,
  delivered: String((Math.round(Number(accepted) * 1000) + Math.round(Number(rejected) * 1000)) / 1000),
  accepted,
  rejected,
  ...(Number(rejected) > 0 ? { reason: 'Torn bags' } : {}),
  ...more,
});
export const body = (order, lines, more = {}) => ({
  purchaseOrderId: order.id,
  deliveryNoteNumber: `DN-${(notes += 1)}`,
  receivedDate: today(),
  lines,
  ...more,
});
export const create = (order, lines, more, as = users.SK) => send('POST', '/goods-receipts', as, body(order, lines, more));
export const draft = async (order, lines, more, as) => {
  const answer = await create(order, lines, more, as);
  expect(answer.status, answer.text).toBe(201);
  return answer.data;
};
export const decide = async (receipt, action, as, more = {}, key = newKey()) =>
  keyed('goodsReceipts', '/goods-receipts', receipt, action, as, more, key);
export const post = (receipt, as = users.WM, key) => decide(receipt, 'post', as, {}, key);
export const reverse = (receipt, as = users.WM2, key) => decide(receipt, 'reverse', as, { reason: 'Wrong count' }, key);
export const done = async (answer) => {
  const given = await answer;
  expect(given.status, given.text).toBe(200);
  return given.data;
};
// Accepts a quantity of the first line, posted.
export const receive = async (order, accepted, rejected) => {
  const receipt = await draft(order, [typed(order.lines[0], accepted, rejected)]);
  await done(post(receipt));
  return receipt;
};
export const view = (receipt, as = users.SK) => must(200, 'GET', `/goods-receipts/${receipt.id}`, as);

// A request for 200 bags: 80 reserved from stock, 120 on an issued order.
export const siteOrder = async () => {
  const made = await siteOrderable();
  return { ...made, order: await issued(made.quotation) };
};
export const refillOrder = async () => {
  const made = await refill();
  return { ...made, order: await issued(made.quotation) };
};

export const balance = async (material = cement, warehouse = central) => {
  const found = await db('stockBalances').findOne({ warehouseId: oid(warehouse.id), materialId: oid(material.id) });
  return { onHand: found?.onHandQuantity ?? 0, reserved: found?.reservedQuantity ?? 0 };
};
export const worth = async (material = cement) => {
  const found = await db('materialCostBalances').findOne({ locationId: oid(central.id), materialId: oid(material.id) });
  return { quantity: found?.quantity ?? 0, value: found?.valueCents ?? 0 };
};
export const orderLine = async (order, index = 0) => (await stored(order)).lines[index];
export const claimed = async (requisition) => (await requisitionDoc(requisition)).lines[0].claimedQuantity;
export const requestFigures = async (request) => {
  const line = await requestLine(request);
  return { reserved: line.reservedQuantity, buying: line.requisitionedQuantity };
};
export const held = async (request) =>
  (await db('reservations').find({ siteRequestId: oid(request.id) }).toArray()).reduce((sum, r) => sum + r.quantity, 0);
export const committed = async () => (await position()).committedCents;
// 80 bags at the expected price, 120 at the order price, and the delivery charge.
export const ORDERED = 80 * 190_000 + 120 * 192_000 + CHARGE;

// Everything a receipt can change, to prove that a refusal changed nothing.
export const everything = async () => {
  const names = ['stockBalances', 'stockMovements', 'reservations', 'costEntries', 'materialCostBalances',
    'purchaseOrders', 'requisitions', 'siteRequests', 'goodsReceipts'];
  const found = {};
  for (const name of names) {
    const records = await db(name).find({}).sort({ _id: 1 }).toArray();
    found[name] = records.map((record) => ({ ...record, updatedAt: undefined, createdAt: undefined }));
  }
  return JSON.stringify(found);
};
export const refused = async (answer, status, code) => {
  const before = await everything();
  const given = await answer();
  expect([given.status, given.error?.code], given.text).toEqual([status, code]);
  expect(await everything()).toBe(before);
  return given;
};
