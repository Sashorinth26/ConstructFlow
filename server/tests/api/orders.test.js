// Purchase orders (M1.5), with the real services of every module they use: who may do
// what, who sees a price, the budget at issue, what is ordered and given back, and that two
// changes at the same moment cannot both pass. Needs Docker.
import { businessDay } from '@constructflow/shared/src/dates.js';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { ADMIN, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
let central;
let mine;
let other;
let site;
let cement;
let sand;
let lanka;
const PHASE = 'a1'.repeat(12);
const LATER = '2030-01-31';
const PAST = new Date('2020-01-01');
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
const cancelRequisition = (requisition) =>
  keyed('requisitions', '/requisitions', requisition, 'cancel', users.PM, { reason: 'Not needed' });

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
const read = (made, as = users.PO) => must(200, 'GET', `/purchase-orders/${made.id}`, as);
const stored = (made) => one('purchaseOrders', made.id);
const status = async (made) => (await stored(made)).status;
const budgetDoc = () => db('budgets').findOne({ projectId: oid(mine.id) });
const position = () => app.services.budgetRecords.getPosition(mine.id);
const budgetTotal = (cents) => db('budgets').updateOne({ projectId: oid(mine.id) }, { $set: { totalCents: cents } });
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
// Accepted goods, as M2 will post them: M1, then M3, in one transaction.
const accept = (made, quantity) =>
  app.connection.transaction(async (session) => {
    const line = (await stored(made)).lines[0];
    const { released } = await app.services.orderRecords.addAccepted(String(line._id), quantity, session);
    if (line.siteRequestLineId && released > 0) {
      await app.services.requestRecords.removeRequisitioned(String(line.siteRequestLineId), released, session);
      await app.services.requestRecords.addReserved(String(line.siteRequestLineId), released, session);
    }
  });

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
    'quotations', 'purchaseOrders'];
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

describe('from a selected quotation to an issued order (IC3)', () => {
  it('copies everything from the saved records, and prices only the ordered bags anew', async () => {
    const { request, requisition, quotation } = await siteOrderable();
    expect(await requestLine(request)).toMatchObject({ reservedQuantity: 80_000, requisitionedQuantity: 120_000 });
    expect((await position()).committedCents).toBe(200 * 190_000);

    const made = await order(quotation);
    expect(made).toMatchObject({
      number: expect.stringMatching(/^PO-20\d\d-\d{4}$/),
      status: 'DRAFT',
      supplier: { id: lanka.id, name: 'Lanka Cement' },
      projectId: mine.id,
      warehouseId: central.id,
      deliveryCharge: '1500.00',
      total: '231900.00',
      lines: [{ ordered: '120', outstanding: '120', accepted: '0', netUnitPrice: '1920.00', lineTotal: '230400.00' }],
    });
    await moved(made, 'submit');
    await moved(made, 'approve');
    // Nothing is ordered and nothing more committed before the order is issued.
    expect((await requisitionDoc(requisition)).lines[0].orderedQuantity).toBe(0);
    expect((await position()).committedCents).toBe(200 * 190_000);
    await moved(made, 'issue');

    expect(await requisitionDoc(requisition)).toMatchObject({
      status: 'ORDERED',
      lines: [{ orderedQuantity: 120_000, claimedQuantity: 120_000 }],
    });
    expect(await requestLine(request)).toMatchObject({ reservedQuantity: 80_000, requisitionedQuantity: 120_000 });
    // 80 bags at 1,900, 120 at 1,920 and the delivery charge: each counted once (F070).
    const after = await position();
    expect(after.committedCents).toBe(80 * 190_000 + 120 * 192_000 + CHARGE);
    expect(after.usedCents).toBe(after.committedCents);
    expect(await read(made)).toMatchObject({ status: 'ISSUED', lines: [{ forRequest: '120' }] });
    expect(await audits('purchaseOrder.issue')).toBe(1);
  });

  it('makes a two-material refill order, which uses no project budget', async () => {
    const { requisition, quotation } = await refill();
    await db('budgets').deleteMany({});
    const made = await issued(quotation);
    expect(await read(made)).toMatchObject({
      status: 'ISSUED',
      projectId: null,
      total: '102300.00',
      lines: [
        { ordered: '50', netUnitPrice: '1920.00', lineTotal: '96000.00', forRequest: null },
        { ordered: '2.50', netUnitPrice: '1920.00', lineTotal: '4800.00' },
      ],
    });
    expect((await requisitionDoc(requisition)).lines.map((line) => line.orderedQuantity)).toEqual([50_000, 2500]);
    expect(await app.services.orderRecords.getOpenRefill(central.id, cement.id)).toEqual({ openQuantity: 50_000 });
  });

  it('marks a requisition partly ordered, and the other lines can still be bought', async () => {
    const requisition = await approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'REPLENISHMENT', warehouseId: central.id, requiredDate: LATER,
        lines: [{ materialId: cement.id, quantity: '50' }, { materialId: sand.id, quantity: '2' }],
      }),
    );
    const part = { ...requisition, lines: [requisition.lines[0]] };
    await issued(await selected(part));
    expect((await requisitionDoc(requisition)).status).toBe('PARTLY_ORDERED');
    await issued(await selected({ ...requisition, lines: [requisition.lines[1]] }));
    expect((await requisitionDoc(requisition)).status).toBe('ORDERED');
  });
});

describe('a partly ordered requisition', () => {
  // Cement is ordered; sand and gravel are left.
  const partly = async () => {
    const gravel = await must(201, 'POST', '/materials', users.WM, {
      name: 'Gravel', category: 'AGGREGATES', unit: 'M3', decimals: 2,
    });
    const requisition = await approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'REPLENISHMENT', warehouseId: central.id, requiredDate: LATER,
        lines: [cement, sand, gravel].map((material) => ({ materialId: material.id, quantity: '2' })),
      }),
    );
    const only = (...indexes) => ({ ...requisition, lines: indexes.map((index) => requisition.lines[index]) });
    const quotation = await selected(only(0));
    const first = await issued(quotation);
    return { requisition, only, quotation, first };
  };
  const ask = (requisition, index) =>
    send('POST', '/rfqs', users.PO, {
      requisitionId: requisition.id, supplierIds: [lanka.id], dueDate: LATER, lineIds: [requisition.lines[index].id],
    });
  const ordered = async (requisition) => {
    const found = await requisitionDoc(requisition);
    return [found.status, ...found.lines.map((line) => line.orderedQuantity)];
  };

  it('buys the other lines, and never asks for or orders an ordered line again', async () => {
    const { requisition, only, quotation, first } = await partly();
    const refusedForCement = async () => {
      expect((await ask(requisition, 0)).status).toBe(409);
      expect((await createOrder(quotation)).error.code).toBe('HAS_DEPENDENT_RECORDS');
    };
    await refusedForCement();
    await issued(await selected(only(1)));
    expect(await ordered(requisition)).toEqual(['PARTLY_ORDERED', 2000, 2000, 0]);
    // Also after the order was closed short: what is missing needs a new requisition.
    expect((await closeShort(first)).status).toBe(200);
    await refusedForCement();
    await issued(await selected(only(2)));
    expect(await ordered(requisition)).toEqual(['ORDERED', 2000, 2000, 2000]);
    for (const index of [0, 1, 2]) expect((await ask(requisition, index)).status, String(index)).toBe(409);
  });

  it('two people order the two last lines at the same moment: neither is lost', async () => {
    const { requisition, only } = await partly();
    const quotations = [await selected(only(1)), await selected(only(2))];
    const made = await Promise.all([createOrder(quotations[0]), createOrder(quotations[1], users.BOTH)]);
    expect(statuses(made), made.map((a) => a.text).join()).toEqual([201, 201]);
    for (const answer of made) {
      await moved(answer.data, 'submit');
      await moved(answer.data, 'approve');
    }
    const answers = await Promise.all([move(made[0].data, 'issue'), move(made[1].data, 'issue', users.PM)]);
    expect(statuses(answers), answers.map((a) => a.text).join()).toEqual([200, 200]);
    expect(await ordered(requisition)).toEqual(['ORDERED', 2000, 2000, 2000]);
  });

  it('two people order the same last lines at the same moment: one order', async () => {
    const { requisition, only } = await partly();
    const quotation = await selected(only(1, 2));
    const made = await Promise.all([createOrder(quotation), createOrder(quotation, users.BOTH)]);
    expect(statuses(made)).toEqual([201, 409]);
    const winner = made.find((answer) => answer.status === 201).data;
    await moved(winner, 'submit');
    await moved(winner, 'approve', users.PM);
    const answers = await Promise.all([move(winner, 'issue'), move(winner, 'issue', users.PM)]);
    expect(statuses(answers)).toEqual([200, 409]);
    expect(await ordered(requisition)).toEqual(['ORDERED', 2000, 2000, 2000]);
  });
});

describe('what the client may send', () => {
  it('takes only the quotation and the promised date, never a price or quantity', async () => {
    const { quotation } = await refill();
    for (const more of [
      { total: '1' }, { deliveryCharge: '0' }, { supplierId: lanka.id }, { warehouseId: central.id }, { projectId: mine.id },
      { status: 'APPROVED' }, { number: 'PO-1' }, { lines: [{ netUnitPrice: '1', orderedQuantity: '1' }] },
      { override: true },
    ]) {
      expect((await createOrder(quotation, users.PO, more)).status, JSON.stringify(more)).toBe(422);
    }
    const made = await order(quotation);
    const edit = async (more) =>
      send('PATCH', `/purchase-orders/${made.id}`, users.PO, { version: await version('purchaseOrders', made.id), ...more });
    for (const more of [{ lines: [] }, { total: '1' }, { deliveryCharge: '0' }, { quotationId: quotation.id }]) {
      expect((await edit(more)).status, JSON.stringify(more)).toBe(422);
    }
    expect((await edit({ promisedDate: '2030-02-01' })).status).toBe(200);
    await moved(made, 'submit');
    for (const more of [{ total: '1' }, { override: true }, { lines: [] }]) {
      expect((await move(made, 'approve', users.PM, more)).status).toBe(422);
    }
    await moved(made, 'approve');
    expect((await move(made, 'issue', users.PO, { override: true })).status).toBe(422);
    expect(await stored(made)).toMatchObject({ totalCents: 10_230_000, deliveryChargeCents: CHARGE });
  });
});

describe('one order for a selected quotation', () => {
  it('takes only a selected quotation, and only one active order, also in the database', async () => {
    const { quotation } = await refill();
    await set('quotations', quotation.id, { status: 'RECORDED' });
    expect((await createOrder(quotation)).error.code).toBe('WRONG_STATUS');
    await set('quotations', quotation.id, { status: 'SELECTED' });
    expect((await createOrder({ id: lanka.id })).status).toBe(422);
    const made = await order(quotation);
    expect((await createOrder(quotation)).error).toMatchObject({
      code: 'HAS_DEPENDENT_RECORDS',
      message: expect.stringContaining(made.number),
    });
    const { _id, ...copy } = await stored(made);
    void _id;
    await expect(db('purchaseOrders').insertOne({ ...copy, number: 'PO-2000-0001' })).rejects.toMatchObject({ code: 11000 });
  });

  it('can be ordered again after a cancel, and takes the ordered quantity back once', async () => {
    const { request, requisition, quotation } = await siteOrderable();
    const made = await issued(quotation);
    const before = await position();
    await moved(made, 'cancel');
    expect(await requisitionDoc(requisition)).toMatchObject({
      status: 'APPROVED',
      lines: [{ orderedQuantity: 0, claimedQuantity: 120_000 }],
    });
    // What is being bought stays claimed; only the order price and the charge go.
    expect(await requestLine(request)).toMatchObject({ requisitionedQuantity: 120_000 });
    expect((await position()).committedCents).toBe(before.committedCents - 120 * 2000 - CHARGE);
    // All 200 are back at the expected price, each once, and no charge.
    expect((await position()).committedCents).toBe(200 * 190_000);
    expect((await move(made, 'cancel')).error.code).toBe('WRONG_STATUS');
    expect((await requisitionDoc(requisition)).lines[0].orderedQuantity).toBe(0);

    const again = await issued(quotation);
    expect((await requisitionDoc(requisition)).lines[0].orderedQuantity).toBe(120_000);
    await moved(again, 'cancel');
    // Then the requisition can be cancelled, and the shortage gets the quantity back once.
    expect((await cancelRequisition(requisition)).status).toBe(200);
    expect(await requestLine(request)).toMatchObject({ requisitionedQuantity: 0 });
  });

  it('keeps a requisition from being cancelled, and the message names the order', async () => {
    const { requisition, quotation } = await refill();
    const made = await order(quotation);
    for (const stage of ['submit', 'approve', 'issue', null]) {
      const answer = await cancelRequisition(requisition);
      expect([answer.status, answer.error.code]).toEqual([409, 'HAS_DEPENDENT_RECORDS']);
      expect(answer.error.message).toContain(made.number);
      if (stage) await moved(made, stage);
    }
  });

  it('never orders a selected quotation of a cancelled requisition (D139, F086)', async () => {
    const { requisition, quotation } = await refill();
    expect((await cancelRequisition(requisition)).status).toBe(200);
    expect((await createOrder(quotation)).error).toMatchObject({ code: 'WRONG_STATUS' });
    expect(await db('purchaseOrders').countDocuments()).toBe(0);
  });
});

describe('the steps of an order', () => {
  it('deletes only a draft that was never submitted, and returns a rejected one with its reason', async () => {
    const { quotation } = await refill();
    const remove = async (made) =>
      send('DELETE', `/purchase-orders/${made.id}`, users.PO, { version: await version('purchaseOrders', made.id) });
    expect((await remove(await order(quotation))).status).toBe(200);
    const made = await order(quotation);
    await moved(made, 'submit');
    expect((await remove(made)).error.code).toBe('WRONG_STATUS');
    expect((await move(made, 'reject', users.PM, { reason: '  ' })).status).toBe(422);
    await moved(made, 'reject', users.PM, { reason: 'Ask for Friday' });
    expect(await read(made)).toMatchObject({ status: 'DRAFT', returned: { reason: 'Ask for Friday' } });
    expect((await remove(made)).error.code).toBe('WRONG_STATUS');
    // A submitted order is cancelled only after it was returned or approved.
    await moved(made, 'submit');
    expect((await move(made, 'cancel')).error.code).toBe('WRONG_STATUS');
  });

  it('is approved by another person', async () => {
    const { quotation } = await refill();
    const answer = await createOrder(quotation, users.BOTH);
    await moved(answer.data, 'submit', users.BOTH);
    expect((await move(answer.data, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON');
    await moved(answer.data, 'approve', users.PM);
  });

  it('needs the version that was seen, and counts a repeated click once', async () => {
    const { quotation } = await refill();
    const made = await order(quotation);
    for (const [action, as] of [['submit', users.PO], ['approve', users.PM], ['issue', users.PO]]) {
      const old = await version('purchaseOrders', made.id);
      const path = `/purchase-orders/${made.id}/${action}`;
      const post = (seen) => send('POST', path, as, { version: seen }, { 'idempotency-key': newKey() });
      expect((await post(old - 1 || 99)).error.code).toBe('OLD_VERSION');
      expect((await post(old)).status).toBe(200);
      expect((await post(old)).error.code).toBe('WRONG_STATUS');
      expect(await audits(`purchaseOrder.${action}`)).toBe(1);
    }
  });

  it.each(['create', 'change', 'submit'])('refuses a promised date before today in Sri Lanka at %s', async (when) => {
    const { quotation } = await refill();
    if (when === 'create') {
      const answer = await createOrder(quotation, users.PO, { promisedDate: yesterday() });
      expect(answer.error.fieldErrors).toMatchObject([{ field: 'promisedDate' }]);
      return expect((await createOrder(quotation, users.PO, { promisedDate: businessDay() })).status).toBe(201);
    }
    const made = await order(quotation);
    if (when === 'change') {
      const body = { version: 1, promisedDate: yesterday() };
      return expect((await send('PATCH', `/purchase-orders/${made.id}`, users.PO, body)).status).toBe(422);
    }
    await set('purchaseOrders', made.id, { promisedDate: PAST });
    return expect((await move(made, 'submit')).status).toBe(422);
  });

  it('does not check the promised date again at approval or issue', async () => {
    const { quotation } = await refill();
    const made = await order(quotation);
    await moved(made, 'submit');
    await set('purchaseOrders', made.id, { promisedDate: PAST });
    await moved(made, 'approve');
    await moved(made, 'issue');
    expect(await read(made)).toMatchObject({ status: 'ISSUED', late: true });
  });
});

describe('an expired quotation', () => {
  it('can be ordered; issuing needs a note, which is saved with who and when', async () => {
    const { quotation } = await refill();
    await set('quotations', quotation.id, { validUntil: PAST });
    const made = await approved(quotation);
    for (const more of [{}, { priceNote: '   ' }]) {
      const answer = await move(made, 'issue', users.PO, more);
      expect(answer.error.fieldErrors).toMatchObject([{ field: 'priceNote' }]);
    }
    expect(await status(made)).toBe('APPROVED');
    await moved(made, 'issue', users.PO, { priceNote: 'Kamal confirmed 1,920 by phone' });
    expect((await stored(made)).priceConfirmation).toMatchObject({
      by: oid(users.PO.id),
      at: expect.any(Date),
      note: 'Kamal confirmed 1,920 by phone',
    });
    expect((await read(made)).priceConfirmed.note).toBe('Kamal confirmed 1,920 by phone');
    expect((await read(made)).history[0]).toMatchObject({ action: 'issue', reason: 'Kamal confirmed 1,920 by phone' });
  });

  it('saves no note for a quotation that is still valid', async () => {
    const { quotation } = await refill();
    const made = await approved(quotation);
    await moved(made, 'issue', users.PO, { priceNote: 'Not needed' });
    expect((await stored(made)).priceConfirmation?.note).toBeUndefined();
    expect((await read(made)).priceConfirmed).toBeNull();
  });
});

describe('cancelling and closing short', () => {
  it('refuses a cancel once something is accepted', async () => {
    const { quotation } = await refill();
    const made = await issued(quotation);
    await accept(made, 10_000);
    expect((await move(made, 'cancel')).error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect(await status(made)).toBe('PARTLY_RECEIVED');
  });

  it('after 70 of 120, releases the other 50 once, and they can be bought again (T-S11)', async () => {
    const { request, requisition, quotation } = await siteOrderable();
    const made = await issued(quotation);
    await accept(made, 70_000);
    const key = newKey();
    const seen = await version('purchaseOrders', made.id);
    const post = () =>
      send('POST', `/purchase-orders/${made.id}/close-short`, users.PM,
        { version: seen, reason: 'No more stock', lineIds: [made.lines[0].id] }, { 'idempotency-key': key });
    const first = await post();
    expect(first.data).toEqual({ id: made.id, status: 'CLOSED_SHORT', version: seen + 1 });
    expect((await post()).data).toEqual(first.data);
    expect(await audits('purchaseOrder.closeShort')).toBe(1);
    expect(await requestLine(request)).toMatchObject({ requisitionedQuantity: 0, reservedQuantity: 150_000 });
    expect((await requisitionDoc(requisition)).lines[0]).toMatchObject({ claimedQuantity: 0, orderedQuantity: 120_000 });
    expect(await read(made)).toMatchObject({ lines: [{ closed: '50', outstanding: '0', forRequest: '0' }] });
    const again = (quantity) =>
      send('POST', '/requisitions', users.PO, {
        sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
        lines: [{ siteRequestLineId: request.lines[0].id, quantity }],
      });
    expect((await again('51')).status).toBe(422);
    expect((await again('50')).status).toBe(201);
  });

  // What was accepted for the request stays at the order price until it reaches the site (F070).
  it('prices exactly what is still on order at the order price, through close short and a new order', async () => {
    const { request, quotation } = await siteOrderable();
    const made = await issued(quotation);
    const committed = async () => (await position()).committedCents;
    await accept(made, 70_000);
    expect(await committed()).toBe(80 * 190_000 + 120 * 192_000 + CHARGE);
    expect((await closeShort(made)).status).toBe(200);
    // The 50 are short again. The charge stays: the 70 accepted can still be billed.
    expect(await committed()).toBe(130 * 190_000 + 70 * 192_000 + CHARGE);
    const again = await approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
        lines: [{ siteRequestLineId: request.lines[0].id, quantity: '50' }],
      }),
    );
    await issued(await selected(again));
    expect(await committed()).toBe(80 * 190_000 + 120 * 192_000 + 2 * CHARGE);
  });

  it('drops the charge when everything is closed short and nothing was accepted', async () => {
    const { quotation } = await siteOrderable();
    const made = await issued(quotation);
    expect((await closeShort(made)).status).toBe(200);
    expect((await position()).committedCents).toBe(200 * 190_000);
  });

  it('keeps the status while another line is still open', async () => {
    const { quotation } = await refill();
    const made = await issued(quotation);
    const [first, second] = made.lines.map((line) => line.id);
    for (const lineIds of [[lanka.id], [first, lanka.id]]) {
      expect((await closeShort(made, lineIds)).status).toBe(422);
    }
    expect((await closeShort(made, [first])).data.status).toBe('ISSUED');
    expect((await closeShort(made, [first])).status).toBe(422);
    expect((await closeShort(made, [second])).data.status).toBe('CLOSED_SHORT');
    expect(await app.services.orderRecords.getOpenRefill(central.id, cement.id)).toEqual({ openQuantity: 0 });
  });

  it.each(['cancel', 'close-short'])('releases nothing for a closed site request at %s (D58)', async (action) => {
    const { request, requisition, quotation } = await siteOrderable();
    const made = await issued(quotation);
    expect((await closeRequest(request)).status).toBe(200);
    expect(await requestLine(request)).toMatchObject({ requisitionedQuantity: 0 });
    const answer = action === 'cancel' ? await move(made, 'cancel') : await closeShort(made);
    expect(answer.status, answer.text).toBe(200);
    expect(await requestLine(request)).toMatchObject({ requisitionedQuantity: 0 });
    expect((await requisitionDoc(requisition)).lines[0].claimedQuantity).toBe(0);
  });
});

// Cement and sand for the site: 200 bags asked with 80 reserved, so 120 to buy, and 5 m3 of
// sand with 1 reserved. One selected quotation for both lines.
const twoLineSite = async () => {
  const source = {
    sourceType: 'OPENING_STOCK', sourceId: new mongoose.Types.ObjectId(), sourceLineId: new mongoose.Types.ObjectId(),
    materialId: sand.id, quantity: 1000,
  };
  await app.connection.transaction(async (session) => {
    await app.services.stockRecords.receive({ ...source, warehouseId: central.id, userId: admin.id }, session);
    await app.services.costing.record(
      {
        ...source, type: 'OPENING_STOCK', from: { type: 'OPENING', id: central.id },
        to: { type: 'WAREHOUSE', id: central.id }, unitCostCents: 100_000,
      },
      session,
    );
  });
  await db('materialPlans').deleteMany({});
  const both = await must(201, 'POST', '/material-plans', users.SE, {
    siteId: site, lines: [cement, sand].map((material) => ({ phaseId: PHASE, materialId: material.id, quantity: '1000', wasteLimit: '5' })),
  });
  await step('materialPlans', '/material-plans', both, 'submit', users.SE);
  await step('materialPlans', '/material-plans', both, 'approve', users.PJ);
  const request = await must(201, 'POST', '/site-requests', users.SE, {
    materialPlanId: both.id, warehouseId: central.id, priority: 'NORMAL', requiredDate: LATER,
    lines: [{ planLineId: both.lines[0].id, quantity: '200' }, { planLineId: both.lines[1].id, quantity: '5' }],
  });
  await step('siteRequests', '/site-requests', request, 'submit', users.SE);
  await step('siteRequests', '/site-requests', request, 'approve', users.PJ);
  const buy = async (quantities) =>
    approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
        lines: quantities.map(([index, quantity]) => ({ siteRequestLineId: request.lines[index].id, quantity })),
      }),
    );
  const requisition = await buy([[0, '120'], [1, '4']]);
  return { request, requisition, buy, quotation: await selected(requisition) };
};
const cementOnOrder = async () =>
  (await db('purchaseOrders').find({ status: { $ne: 'CANCELLED' } }).toArray())
    .flatMap((made) => made.lines)
    .filter((line) => String(line.materialId) === cement.id)
    .reduce((sum, line) => sum + line.orderedQuantity - line.closedQuantity, 0);

describe('an order with a line closed short', () => {
  // The fault found at review: 240 bags on order for a need of 120.
  it('cannot lead to the same goods being ordered twice', async () => {
    const { buy, quotation } = await twoLineSite();
    const first = await issued(quotation);
    expect((await closeShort(first, [first.lines[0].id])).data.status).toBe('ISSUED');
    const cancel = await move(first, 'cancel');
    await issued(await selected(await buy([[0, '120']])));
    // The old quotation, ordered and issued again if anything allows it.
    const again = await createOrder(quotation);
    if (again.status === 201) {
      for (const action of ['submit', 'approve', 'issue']) await move(again.data, action);
    }
    expect(await cementOnOrder()).toBe(120_000);
    expect(cancel.error).toMatchObject({
      code: 'HAS_DEPENDENT_RECORDS',
      message: expect.stringContaining('Close the remaining lines short'),
    });
    expect((await closeShort(first, [first.lines[1].id])).data.status).toBe('CLOSED_SHORT');
  });
});

describe('cancel after a close short', () => {
  it('is refused for a refill order too', async () => {
    const { quotation } = await refill();
    const made = await issued(quotation);
    expect((await closeShort(made, [made.lines[0].id])).data.status).toBe('ISSUED');
    expect((await move(made, 'cancel')).error).toMatchObject({ code: 'HAS_DEPENDENT_RECORDS' });
    expect(await status(made)).toBe('ISSUED');
  });

  it.each(['refill', 'site'])('closing one line at the same moment as cancelling: one of them (%s)', async (kind) => {
    const { quotation } = kind === 'refill' ? await refill() : await twoLineSite();
    const made = await issued(quotation);
    const inside = during(AuditService.prototype, 'write', (entry) => entry.action === 'purchaseOrder.closeIssuedLines', () =>
      move(made, 'cancel'),
    );
    const close = await closeShort(made, [made.lines[0].id]);
    expect([close.status === 200, inside.answer.status === 200].filter(Boolean), inside.answer.text).toHaveLength(1);
    const found = await stored(made);
    expect(found.status === 'CANCELLED' && found.lines.some((line) => line.closedQuantity > 0)).toBe(false);
  });
});

describe('a requisition line that no longer holds its full claim', () => {
  it('cannot be ordered: create, submit, approve and issue', async () => {
    const { requisition, quotation } = await siteOrderable();
    const claim = (quantity) =>
      db('requisitions').updateOne({ _id: oid(requisition.id) }, { $set: { 'lines.0.claimedQuantity': quantity } });
    const refused = (answer) =>
      expect(answer.error).toMatchObject({ code: 'WRONG_STATUS', message: expect.stringContaining('full quantity') });
    await claim(119_000);
    refused(await createOrder(quotation));
    await claim(120_000);
    const made = await order(quotation);
    for (const action of ['submit', 'approve', 'issue']) {
      await claim(119_000);
      refused(await move(made, action));
      await claim(120_000);
      await moved(made, action);
    }
  });
});

describe('releasing lines of a partly ordered requisition (D153)', () => {
  // Cement (200 asked, 120 to buy) is ordered; sand (4 m3 to buy) is not.
  const partly = async () => {
    const made = await twoLineSite();
    const cementOnly = { ...made.requisition, lines: [made.requisition.lines[0]] };
    const sandOnly = { ...made.requisition, lines: [made.requisition.lines[1]] };
    await set('quotations', made.quotation.id, { status: 'NOT_SELECTED' });
    await db('rfqs').updateMany({}, { $set: { status: 'CANCELLED' } });
    const firstOrder = await issued(await selected(cementOnly));
    return { ...made, sandOnly, first: firstOrder };
  };
  const release = async (requisition, indexes, more = {}, as = users.PM, key = newKey()) =>
    send(
      'POST',
      `/requisitions/${requisition.id}/release`,
      as,
      {
        version: await version('requisitions', requisition.id),
        reason: 'Not needed now',
        lineIds: indexes.map((index) => requisition.lines[index].id),
        ...more,
      },
      { 'idempotency-key': key },
    );
  const sandOf = async (request) => (await one('siteRequests', request.id)).lines[1];
  const lines = async (requisition) => (await requisitionDoc(requisition)).lines;
  const askSand = (requisition) =>
    send('POST', '/rfqs', users.PO, {
      requisitionId: requisition.id, supplierIds: [lanka.id], dueDate: LATER, lineIds: [requisition.lines[1].id],
    });

  it('gives back what is claimed, once, and the requisition becomes ordered', async () => {
    const { request, requisition, buy } = await partly();
    expect(await sandOf(request)).toMatchObject({ requisitionedQuantity: 4000 });
    const key = newKey();
    const seen = await version('requisitions', requisition.id);
    const body = { version: seen, reason: 'Found elsewhere', lineIds: [requisition.lines[1].id] };
    const post = () => send('POST', `/requisitions/${requisition.id}/release`, users.PM, body, { 'idempotency-key': key });
    const first = await post();
    expect(first.data, first.text).toEqual({ id: requisition.id, status: 'ORDERED', version: seen + 1 });
    expect((await post()).data).toEqual(first.data);
    expect(await audits('requisition.releaseRest')).toBe(1);
    expect(await sandOf(request)).toMatchObject({ requisitionedQuantity: 0 });
    expect((await lines(requisition))[1]).toMatchObject({
      claimedQuantity: 0, releaseReason: 'Found elsewhere', releasedBy: oid(users.PM.id), allocationEnded: false,
    });
    const seenBy = await must(200, 'GET', `/requisitions/${requisition.id}`, users.PM);
    expect(seenBy.lines[1].released).toMatchObject({ reason: 'Found elsewhere' });
    expect(seenBy.lines[0].released).toBeNull();
    // Needed again only through a new requisition.
    expect((await askSand(requisition)).status).toBe(409);
    await buy([[1, '4']]);
    expect(await sandOf(request)).toMatchObject({ requisitionedQuantity: 4000 });
  });

  it('never releases a line a second time', async () => {
    const requisition = await approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'REPLENISHMENT', warehouseId: central.id, requiredDate: LATER,
        lines: [{ materialId: cement.id, quantity: '2' }, { materialId: sand.id, quantity: '2' }],
      }),
    );
    // A third line, so that the requisition stays partly ordered after one release.
    const found = await requisitionDoc(requisition);
    const third = { ...found.lines[1], _id: new mongoose.Types.ObjectId(), materialId: new mongoose.Types.ObjectId() };
    await db('requisitions').updateOne({ _id: found._id }, { $push: { lines: third } });
    await issued(await selected({ ...requisition, lines: [requisition.lines[0]] }));
    expect((await release(requisition, [1], { reason: 'First' })).data.status).toBe('PARTLY_ORDERED');
    expect((await release(requisition, [1], { reason: 'Second' })).status).toBe(422);
    expect((await lines(requisition))[1].releaseReason).toBe('First');
  });

  it('releases only while partly ordered', async () => {
    const { requisition, first } = await partly();
    await moved(first, 'cancel');
    expect((await release(requisition, [1])).error.code).toBe('WRONG_STATUS');
    const { requisition: whole } = await refill();
    expect((await release(whole, [1])).error.code).toBe('WRONG_STATUS');
    expect((await lines(whole))[1].releasedAt).toBeUndefined();
  });

  it('keeps released lines released and the status right when the order is cancelled', async () => {
    const { request, requisition, first } = await partly();
    expect((await release(requisition, [1])).status).toBe(200);
    await moved(first, 'cancel');
    expect(await requisitionDoc(requisition)).toMatchObject({ status: 'APPROVED' });
    expect((await lines(requisition))[1].releasedAt).toBeInstanceOf(Date);
    expect((await askSand(requisition)).status).toBe(409);
    expect((await cancelRequisition(requisition)).status).toBe(200);
    expect(await sandOf(request)).toMatchObject({ requisitionedQuantity: 0 });
    expect(await requestLine(request)).toMatchObject({ requisitionedQuantity: 0 });
  });

  it('releases every line of a selected quotation together, and it is never ordered', async () => {
    const requisition = await approveRequisition(
      await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'REPLENISHMENT', warehouseId: central.id, requiredDate: LATER,
        lines: [{ materialId: cement.id, quantity: '2' }, { materialId: sand.id, quantity: '2' }],
      }),
    );
    const third = await must(201, 'POST', '/materials', users.WM, { name: 'Gravel', category: 'AGGREGATES', unit: 'M3', decimals: 2 });
    await db('requisitions').updateOne(
      { _id: oid(requisition.id) },
      { $push: { lines: { _id: new mongoose.Types.ObjectId(), materialId: oid(third.id), material: { code: third.code, name: 'Gravel', unit: 'M3', decimals: 2 }, quantity: 2000, claimedQuantity: 0, allocationEnded: false, orderedQuantity: 0 } } },
    );
    const whole = await must(200, 'GET', `/requisitions/${requisition.id}`, users.PM);
    const gravelOrder = await issued(await selected({ ...whole, lines: [whole.lines[2]] }));
    const both = await selected({ ...whole, lines: [whole.lines[0], whole.lines[1]] });
    expect((await release(whole, [0])).data.status).toBe('ORDERED');
    expect((await lines(whole)).map((line) => Boolean(line.releasedAt))).toEqual([true, true, false]);
    // With the other order cancelled the requisition can be bought again: only the release refuses.
    await moved(gravelOrder, 'cancel');
    expect((await requisitionDoc(whole)).status).toBe('APPROVED');
    expect((await createOrder(both)).error).toMatchObject({ code: 'WRONG_STATUS', message: expect.stringContaining('released') });
    expect((await must(200, 'GET', `/quotations/${both.id}`, users.PO)).released).toBe(true);
    expect(await app.services.requisitionRecords.getUnorderedRefill(central.id, cement.id)).toEqual({ unorderedQuantity: 0 });
  });

  it('is refused for a line with an order or an open request, naming it', async () => {
    const { requisition, first } = await partly();
    expect((await release(requisition, [0])).error.message).toContain(first.number);
    const rfq = await must(201, 'POST', '/rfqs', users.PO, {
      requisitionId: requisition.id, supplierIds: [lanka.id], dueDate: LATER, lineIds: [requisition.lines[1].id],
    });
    const answer = await release(requisition, [1]);
    expect([answer.status, answer.error.code]).toEqual([409, 'HAS_DEPENDENT_RECORDS']);
    expect(answer.error.message).toContain(rfq.number);
    expect((await lines(requisition))[1]).toMatchObject({ claimedQuantity: 4000 });
  });

  it('refuses a selection from a closed request for quotation after the release', async () => {
    const { requisition, first } = await partly();
    const rfq = await must(201, 'POST', '/rfqs', users.PO, {
      requisitionId: requisition.id, supplierIds: [lanka.id], dueDate: LATER, lineIds: [requisition.lines[1].id],
    });
    await must(200, 'POST', `/rfqs/${rfq.id}/send`, users.PO, { version: await version('rfqs', rfq.id) });
    const quotation = await must(201, 'POST', '/quotations', users.PO, {
      rfqId: rfq.id, supplierId: lanka.id, validUntil: LATER, deliveryDays: 3, deliveryCharge: '0',
      lines: rfq.lines.map((line) => ({ rfqLineId: line.id, unitPrice: '10', discount: '0' })),
    });
    await step('quotations', '/quotations', quotation, 'record', users.PO);
    await must(200, 'POST', `/rfqs/${rfq.id}/close`, users.PO, { version: await version('rfqs', rfq.id), reason: 'Late' });
    expect((await release(requisition, [1])).status).toBe(200);
    await moved(first, 'cancel');
    const answer = await keyed('quotations', '/quotations', quotation, 'select', users.PO);
    expect(answer.error).toMatchObject({ code: 'WRONG_STATUS', message: expect.stringContaining('released') });
  });

  it('is allowed on hold and with inactive records, and for a closed request gives nothing back', async () => {
    const { request, requisition } = await partly();
    await set('projects', mine.id, { status: 'ON_HOLD' });
    await set('materials', sand.id, { active: false });
    await set('warehouses', central.id, { active: false });
    expect((await closeRequest(request)).status).toBe(200);
    expect((await release(requisition, [1])).status).toBe(200);
    expect(await sandOf(request)).toMatchObject({ requisitionedQuantity: 0 });
  });

  it('needs the manager, a reason, the version, a key and known lines', async () => {
    const { requisition } = await partly();
    for (const role of ['PO', 'SK', 'WM', 'SE', 'PJ', 'PJ2', 'FO', 'FM', 'AD', 'AU']) {
      expect((await release(requisition, [1], {}, users[role])).status, role).toBe(403);
    }
    for (const more of [{ reason: ' ' }, { lineIds: [] }, { lineIds: [lanka.id] }, { quantity: '1' }]) {
      expect((await release(requisition, [1], more)).status, JSON.stringify(more)).toBe(422);
    }
    expect((await release(requisition, [1], { version: 1 })).error.code).toBe('OLD_VERSION');
    const body = { version: 1, reason: 'r', lineIds: [requisition.lines[1].id] };
    const noKey = await send('POST', `/requisitions/${requisition.id}/release`, users.PM, body);
    expect(noKey.error.fieldErrors).toMatchObject([{ field: 'Idempotency-Key' }]);
    expect((await lines(requisition))[1].releasedAt).toBeUndefined();
    const key = newKey();
    const seen = await version('requisitions', requisition.id);
    expect((await release(requisition, [1], { version: seen }, users.BOTH, key)).status).toBe(200);
    // The saved answer is given again only while the user may still do it (D115).
    await set('users', users.BOTH.id, { roles: ['SK'] });
    try {
      expect((await release(requisition, [1], { version: seen }, users.BOTH, key)).status).toBe(403);
    } finally {
      await set('users', users.BOTH.id, { roles: ['PO', 'PM'] });
    }
  });

  it('changes nothing when the last step fails', async () => {
    const { request, requisition } = await partly();
    const real = AuditService.prototype.write;
    vi.spyOn(AuditService.prototype, 'write').mockImplementation(async function (entry, session) {
      if (entry.action.startsWith('requisition.release')) throw new Error('broken');
      return real.call(this, entry, session);
    });
    const before = await lines(requisition);
    expect((await release(requisition, [1])).status).toBe(500);
    expect(await lines(requisition)).toEqual(before);
    expect(await sandOf(request)).toMatchObject({ requisitionedQuantity: 4000 });
  });

  // The release happens in the middle of the other action: never both.
  const inTheMiddle = (action) => during(AuditService.prototype, 'write', (entry) => entry.action === action.name, action.run);

  it('at the same moment as creating an order: one of them', async () => {
    const { requisition, sandOnly } = await partly();
    const quotation = await selected(sandOnly);
    const inside = inTheMiddle({ name: 'purchaseOrder.create', run: () => release(requisition, [1]) });
    const made = await createOrder(quotation);
    expect([made.status === 201, inside.answer.status === 200].filter(Boolean), inside.answer.text).toHaveLength(1);
  });

  it('at the same moment as creating a request for quotation: one of them', async () => {
    const { requisition } = await partly();
    const inside = inTheMiddle({ name: 'rfq.create', run: () => release(requisition, [1]) });
    const made = await askSand(requisition);
    expect([made.status === 201, inside.answer.status === 200].filter(Boolean), inside.answer.text).toHaveLength(1);
  });

  it('at the same moment as a selection: never a selection of a released line', async () => {
    const { requisition } = await partly();
    const rfq = await must(201, 'POST', '/rfqs', users.PO, {
      requisitionId: requisition.id, supplierIds: [lanka.id], dueDate: LATER, lineIds: [requisition.lines[1].id],
    });
    await must(200, 'POST', `/rfqs/${rfq.id}/send`, users.PO, { version: await version('rfqs', rfq.id) });
    const quotation = await must(201, 'POST', '/quotations', users.PO, {
      rfqId: rfq.id, supplierId: lanka.id, validUntil: LATER, deliveryDays: 3, deliveryCharge: '0',
      lines: rfq.lines.map((line) => ({ rfqLineId: line.id, unitPrice: '10', discount: '0' })),
    });
    await step('quotations', '/quotations', quotation, 'record', users.PO);
    await must(200, 'POST', `/rfqs/${rfq.id}/close`, users.PO, { version: await version('rfqs', rfq.id), reason: 'Late' });
    const inside = inTheMiddle({ name: 'quotation.select', run: () => release(requisition, [1]) });
    const answer = await keyed('quotations', '/quotations', quotation, 'select', users.PO);
    const released = Boolean((await lines(requisition))[1].releasedAt);
    expect([answer.status === 200, released].filter(Boolean), `${answer.text} ${inside.answer.text}`).toHaveLength(1);
  });

  it('at the same moment as closing the site request: given back once', async () => {
    const { request, requisition } = await partly();
    const inside = inTheMiddle({ name: 'requisition.releaseRest', run: () => closeRequest(request) });
    const answer = await release(requisition, [1]);
    expect(answer.status === 200 || inside.answer.status === 200).toBe(true);
    if (inside.answer.status !== 200) expect((await closeRequest(request)).status).toBe(200);
    expect(await sandOf(request)).toMatchObject({ requisitionedQuantity: 0 });
    expect((await lines(requisition))[1].claimedQuantity).toBe(0);
  });
});

describe('new work and existing work (design/02)', () => {
  const blockers = {
    'a project on hold': () => set('projects', mine.id, { status: 'ON_HOLD' }),
    'an inactive material': () => set('materials', cement.id, { active: false }),
    'an inactive warehouse': () => set('warehouses', central.id, { active: false }),
    'an inactive supplier': () => set('suppliers', lanka.id, { active: false }),
  };

  it.each(Object.keys(blockers))('%s blocks submit, approve and issue, not cancel or close', async (name) => {
    const { quotation } = await siteOrderable();
    const made = await order(quotation);
    for (const [action, before] of [['submit', 'DRAFT'], ['approve', 'SUBMITTED'], ['issue', 'APPROVED']]) {
      await blockers[name]();
      const answer = await move(made, action);
      expect([answer.status, answer.error.code], action).toEqual([409, 'WRONG_STATUS']);
      expect(await status(made)).toBe(before);
      await set('projects', mine.id, { status: 'ACTIVE' });
      await set('materials', cement.id, { active: true });
      await set('warehouses', central.id, { active: true });
      await set('suppliers', lanka.id, { active: true });
      await moved(made, action);
    }
    await blockers[name]();
    expect((await closeShort(made)).status).toBe(200);
  });

  it('a closed site request blocks every step forward; returning and cancelling stay possible', async () => {
    const first = await siteOrderable();
    const made = await order(first.quotation);
    await moved(made, 'submit');
    expect((await closeRequest(first.request)).status).toBe(200);
    expect((await move(made, 'approve')).error).toMatchObject({ code: 'WRONG_STATUS', message: 'The site request is closed.' });
    await moved(made, 'reject');
    expect((await move(made, 'submit')).error.code).toBe('WRONG_STATUS');
    await moved(made, 'cancel');
    expect((await createOrder(first.quotation)).error.code).toBe('WRONG_STATUS');
  });

  it('a requisition that is not approved gets no order', async () => {
    const { requisition, quotation } = await refill();
    await set('requisitions', requisition.id, { status: 'SUBMITTED' });
    expect((await createOrder(quotation)).error.code).toBe('WRONG_STATUS');
  });
});

describe('the budget at issue (D17, D64)', () => {
  // 80 bags at 1,900, 120 at 1,920 and the charge.
  const EXACT = 80 * 190_000 + 120 * 192_000 + CHARGE;

  it('allows exactly what is left, and blocks one cent less, with nothing changed', async () => {
    const { requisition, quotation } = await siteOrderable();
    const made = await approved(quotation);
    await budgetTotal(EXACT - 1);
    const before = await budgetDoc();
    const answer = await move(made, 'issue');
    expect([answer.status, answer.error.code]).toEqual([409, 'BUDGET_EXCEEDED']);
    expect(await status(made)).toBe('APPROVED');
    expect((await requisitionDoc(requisition)).lines[0].orderedQuantity).toBe(0);
    expect((await budgetDoc()).checkNumber).toBe(before.checkNumber);
    await budgetTotal(EXACT);
    await moved(made, 'issue');
    expect((await position()).availableCents).toBe(0);
  });

  it('tells the shortfall only to who may see the costs of the project (F080)', async () => {
    const { quotation } = await siteOrderable();
    const made = await approved(quotation);
    await budgetTotal(EXACT - 1234);
    for (const who of [users.PO, users.PM]) {
      const answer = await move(made, 'issue', who);
      expect(answer.error.message).toBe('This order is over the budget of the project.');
      expect((await read(made, who)).budget).toEqual({ state: 'OVER', shortfall: null });
    }
    expect((await move(made, 'issue', users.PMFM)).error.message).toContain('Short by LKR 12.34');
    expect((await read(made, users.PMFM)).budget).toEqual({ state: 'OVER', shortfall: '12.34' });
    await budgetTotal(EXACT);
    expect((await read(made)).budget).toEqual({ state: 'WITHIN', shortfall: null });
    expect((await read(made, users.SK)).budget).toBeUndefined();
  });

  it('refuses a project without an approved budget', async () => {
    const { quotation } = await siteOrderable();
    const made = await approved(quotation);
    await db('budgets').deleteMany({});
    expect((await read(made)).budget).toEqual({ state: 'NO_BUDGET', shortfall: null });
    const answer = await move(made, 'issue');
    expect(answer.error).toMatchObject({ code: 'WRONG_STATUS', message: 'This project has no approved budget.' });
    expect(await status(made)).toBe('APPROVED');
  });
});

describe('who may do what, and who sees a price', () => {
  const PRICES = /netUnitPrice|lineTotal|deliveryCharge"|"total"\s*:\s*"|1920|230400|231900|1500\.00|confirmed by/;

  it('lets each role do only its own steps', async () => {
    const { quotation } = await refill();
    const made = await order(quotation);
    const may = { submit: ['PO'], approve: ['PM'], reject: ['PM'], issue: ['PO', 'PM'], cancel: ['PM'], 'close-short': ['PM'] };
    for (const role of ['PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FO', 'FM', 'AD', 'AU']) {
      expect((await send('GET', `/purchase-orders/${made.id}`, users[role])).status, role).toBe(
        ['SE', 'AD'].includes(role) ? 403 : role === 'PJ' ? 404 : 200,
      );
      if (role !== 'PO') expect((await createOrder(quotation, users[role])).status, role).toBe(403);
      for (const [action, roles] of Object.entries(may)) {
        if (roles.includes(role)) continue;
        const more = action === 'close-short' ? { lineIds: [made.lines[0].id] } : {};
        expect((await move(made, action, users[role], more)).status, `${role} ${action}`).toBe(403);
      }
    }
    expect(await status(made)).toBe('DRAFT');
  });

  it('shows a project only to its own project manager', async () => {
    const { quotation } = await siteOrderable();
    const made = await order(quotation);
    expect((await read(made, users.PJ)).total).toBe('231900.00');
    expect((await send('GET', `/purchase-orders/${made.id}`, users.PJ2)).status).toBe(404);
    expect((await must(200, 'GET', '/purchase-orders', users.PJ2))).toEqual([]);
  });

  it('gives no price to who may not see it: list, details, history and audit log', async () => {
    const { quotation } = await siteOrderable();
    await set('quotations', quotation.id, { validUntil: PAST });
    const made = await order(quotation);
    await moved(made, 'submit');
    await moved(made, 'reject', users.PM, { reason: 'confirmed by nobody: 1920' });
    const drafts = await send('GET', `/purchase-orders/${made.id}`, users.SK);
    expect(drafts.text).not.toMatch(PRICES);
    await moved(made, 'submit');
    await moved(made, 'approve');
    await moved(made, 'issue', users.PO, { priceNote: 'confirmed by phone at 1920' });

    // MIX is a storekeeper here and a project manager elsewhere (D121).
    for (const role of ['SK', 'WM', 'MIX']) {
      const details = await send('GET', `/purchase-orders/${made.id}`, users[role]);
      expect(details.status, role).toBe(200);
      expect(details.text, role).not.toMatch(PRICES);
      expect(details.data).toMatchObject({ pricesShown: false, lines: [{ ordered: '120' }], priceConfirmed: { note: null } });
      expect(details.data.history.every((entry) => !entry.reason), role).toBe(true);
      expect((await send('GET', '/purchase-orders', users[role])).text, role).not.toMatch(PRICES);
    }
    for (const role of ['PO', 'PM', 'FM', 'FO', 'PJ', 'AU']) {
      expect((await read(made, users[role])).total, role).toBe('231900.00');
    }
    const log = await send('GET', '/audit-logs?recordType=purchaseOrder&pageSize=100', users.AD);
    expect(log.status).toBe(200);
    expect(log.data.length).toBeGreaterThan(4);
    expect(log.text).not.toMatch(PRICES);
    expect((await send('GET', '/audit-logs?recordType=purchaseOrder&pageSize=100', users.AU)).text).toMatch(/231900/);
  });

  it('says that a reason was given, without its text, where the reader may not see it', async () => {
    const { quotation } = await refill();
    await set('quotations', quotation.id, { validUntil: PAST });
    const made = await order(quotation);
    await moved(made, 'submit');
    await moved(made, 'reject', users.PM, { reason: 'secret-return' });
    expect((await read(made, users.SK)).returned).toMatchObject({ reason: null });
    await moved(made, 'submit');
    await moved(made, 'approve');
    await moved(made, 'issue', users.PO, { priceNote: 'secret-note' });
    expect((await closeShort(made, [made.lines[0].id])).status).toBe(200);
    const second = await order((await refill()).quotation);
    await moved(second, 'cancel', users.PM, { reason: 'secret-cancel' });

    const typed = ['cancel', 'closeIssuedLines', 'issue', 'reject'];
    const seen = await read(made, users.SK);
    expect(JSON.stringify(seen)).not.toMatch(/secret/);
    expect(seen.priceConfirmed).toMatchObject({ note: null });
    const given = [...seen.history, ...(await read(second, users.SK)).history].filter((entry) => entry.reasonHidden);
    expect(given.map((entry) => entry.action).sort()).toEqual(typed);
    expect((await read(made)).history.some((entry) => entry.reasonHidden)).toBe(false);

    const log = async (as) => send('GET', '/audit-logs?recordType=purchaseOrder&pageSize=100', as);
    const hidden = await log(users.AD);
    expect(hidden.text).not.toMatch(/secret/);
    expect(hidden.data.filter((entry) => entry.reasonHidden).map((entry) => entry.action.split('.')[1]).sort()).toEqual(typed);
    const full = await log(users.AU);
    expect(full.text).toMatch(/secret-return/);
    expect(full.text).not.toContain('reasonHidden');
  });

  it('shows a refill order price only with procurement.quotation.read', async () => {
    const { quotation } = await refill();
    const made = await issued(quotation);
    expect((await read(made, users.FO)).pricesShown).toBe(false);
    expect((await send('GET', `/purchase-orders/${made.id}`, users.FO)).text).not.toMatch(/netUnitPrice|1920|102300/);
    expect((await read(made, users.FM)).total).toBe('102300.00');
  });
});

describe('the Idempotency-Key', () => {
  it('is needed to issue, close short and cancel', async () => {
    const { quotation } = await refill();
    const made = await approved(quotation);
    for (const action of ['issue', 'cancel', 'close-short']) {
      const body = { version: 3, ...(action === 'issue' ? {} : { reason: 'r' }), ...(action === 'close-short' ? { lineIds: [made.lines[0].id] } : {}) };
      expect((await send('POST', `/purchase-orders/${made.id}/${action}`, users.PM, body)).error.fieldErrors).toMatchObject([
        { field: 'Idempotency-Key' },
      ]);
    }
  });

  it('gives the first answer again, and only while the user still has access (D115)', async () => {
    const { requisition, quotation } = await refill();
    const made = await approved(quotation);
    const key = newKey();
    const post = (body) => send('POST', `/purchase-orders/${made.id}/issue`, users.BOTH, body, { 'idempotency-key': key });
    const first = await post({ version: 3 });
    expect(first.status).toBe(200);
    expect((await post({ version: 3 })).data).toEqual(first.data);
    expect((await post({ version: 4 })).error.code).toBe('KEY_REUSED');
    expect((await requisitionDoc(requisition)).lines[0].orderedQuantity).toBe(50_000);
    await set('users', users.BOTH.id, { roles: ['SK'] });
    try {
      expect((await post({ version: 3 })).status).toBe(403);
    } finally {
      await set('users', users.BOTH.id, { roles: ['PO', 'PM'] });
    }
  });
});

describe('when the last step fails, nothing is changed', () => {
  const breakAudit = (action) => {
    const real = AuditService.prototype.write;
    vi.spyOn(AuditService.prototype, 'write').mockImplementation(async function (entry, session) {
      if (entry.action === action) throw new Error('broken');
      return real.call(this, entry, session);
    });
  };
  const everything = async () =>
    JSON.stringify(
      await Promise.all(
        ['purchaseOrders', 'requisitions', 'siteRequests', 'budgets'].map((name) =>
          db(name).find({}, { projection: { updatedAt: 0 } }).sort({ _id: 1 }).toArray(),
        ),
      ),
    );

  it.each([
    ['purchaseOrder.issue', (made) => move(made, 'issue'), approved],
    ['purchaseOrder.cancel', (made) => move(made, 'cancel'), issued],
    ['purchaseOrder.closeShort', (made) => closeShort(made), issued],
  ])('%s', async (action, act, prepare) => {
    const { quotation } = await siteOrderable();
    const made = await prepare(quotation);
    const before = await everything();
    breakAudit(action);
    expect((await act(made)).status).toBe(500);
    expect(await everything()).toBe(before);
    vi.restoreAllMocks();
    expect((await act(made)).status).toBe(200);
  });
});

describe('at the same moment', () => {
  it('two orders from one quotation: one is made', async () => {
    const { quotation } = await refill();
    const answers = await Promise.all([createOrder(quotation), createOrder(quotation, users.BOTH)]);
    expect(statuses(answers)).toEqual([201, 409]);
    expect(await db('purchaseOrders').countDocuments()).toBe(1);
  });

  it('two issues of one order: it is ordered once', async () => {
    const { requisition, quotation } = await refill();
    const made = await approved(quotation);
    const answers = await Promise.all([move(made, 'issue'), move(made, 'issue', users.PM)]);
    expect(statuses(answers)).toEqual([200, 409]);
    expect((await requisitionDoc(requisition)).lines[0].orderedQuantity).toBe(50_000);
    expect(await audits('purchaseOrder.issue')).toBe(1);
  });

  it('two orders that together pass the budget: one is issued (T-C05)', async () => {
    const first = await siteOrderable();
    const second = await siteOrderable('100');
    const orders = [await approved(first.quotation), await approved(second.quotation)];
    // Room for one of them: each adds its price difference and its delivery charge.
    await budgetTotal((await position()).usedCents + 120 * 2000 + CHARGE);
    const answers = await Promise.all(orders.map((made) => move(made, 'issue')));
    expect(statuses(answers), answers.map((a) => a.text).join()).toEqual([200, 409]);
    expect((await position()).availableCents).toBeGreaterThanOrEqual(0);
    expect(await db('purchaseOrders').countDocuments({ status: 'ISSUED' })).toBe(1);
  });

  it('an issue against a request approval using the same budget: one passes', async () => {
    const { quotation } = await siteOrderable();
    const made = await approved(quotation);
    const request = await must(201, 'POST', '/site-requests', users.SE, {
      materialPlanId: plan.id, warehouseId: central.id, priority: 'NORMAL', requiredDate: LATER,
      lines: [{ planLineId: plan.lines[0].id, quantity: '2' }],
    });
    await step('siteRequests', '/site-requests', request, 'submit', users.SE);
    // Room for the order (LKR 3,900) or for the request (LKR 3,800), not for both.
    await budgetTotal((await position()).usedCents + 400_000);
    const answers = await Promise.all([
      move(made, 'issue'),
      keyed('siteRequests', '/site-requests', request, 'approve', users.PJ),
    ]);
    expect(statuses(answers), answers.map((a) => a.text).join()).toEqual([200, 409]);
    expect((await position()).availableCents).toBeGreaterThanOrEqual(0);
  });

  it('an issue against closing the site request: nothing stays claimed or wrongly ordered', async () => {
    const { request, requisition, quotation } = await siteOrderable();
    const made = await approved(quotation);
    const [issue, close] = await Promise.all([move(made, 'issue'), closeRequest(request)]);
    expect(close.status, close.text).toBe(200);
    const line = (await requisitionDoc(requisition)).lines[0];
    // Either issued before the closing, or refused because of it.
    expect(line.orderedQuantity).toBe(issue.status === 200 ? 120_000 : 0);
    expect(await status(made)).toBe(issue.status === 200 ? 'ISSUED' : 'APPROVED');
    expect(line.claimedQuantity).toBe(0);
    expect(await requestLine(request)).toMatchObject({ requisitionedQuantity: 0, reservedQuantity: 0 });
  });

  it('an order against cancelling its requisition: never both', async () => {
    const { requisition, quotation } = await refill();
    const [made, cancelled] = await Promise.all([createOrder(quotation), cancelRequisition(requisition)]);
    expect([made.status === 201, cancelled.status === 200].filter(Boolean)).toHaveLength(1);
    const orders = await db('purchaseOrders').countDocuments();
    expect((await requisitionDoc(requisition)).status).toBe(orders === 1 ? 'APPROVED' : 'CANCELLED');
  });

  it('a cancellation in the middle of creating an order: never both', async () => {
    const { requisition, quotation } = await refill();
    const inside = during(AuditService.prototype, 'write', (entry) => entry.action === 'purchaseOrder.create', () =>
      cancelRequisition(requisition),
    );
    const made = await createOrder(quotation);
    expect([made.status === 201, inside.answer.status === 200].filter(Boolean), inside.answer.text).toHaveLength(1);
    const orders = await db('purchaseOrders').countDocuments();
    expect((await requisitionDoc(requisition)).status).toBe(orders === 1 ? 'APPROVED' : 'CANCELLED');
  });

  it('a cancel against a close short: one of them happens', async () => {
    const { request, requisition, quotation } = await siteOrderable();
    const made = await issued(quotation);
    const answers = await Promise.all([move(made, 'cancel'), closeShort(made)]);
    expect(statuses(answers), answers.map((a) => a.text).join()).toEqual([200, 409]);
    const line = (await requisitionDoc(requisition)).lines[0];
    const cancelled = (await status(made)) === 'CANCELLED';
    expect([line.orderedQuantity, line.claimedQuantity]).toEqual(cancelled ? [0, 120_000] : [120_000, 0]);
    expect((await requestLine(request)).requisitionedQuantity).toBe(line.claimedQuantity);
  });
});
