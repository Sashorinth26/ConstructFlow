// Material issues (M2.4) and reserving free stock (D159), with the real services of every
// module they use: the unclaimed shortage; draft, dispatch and reverse; stock, cost, site
// request and budget; a goods receipt reversed after its goods were sent (D158); roles,
// warehouse and hidden costs; rollback; and two changes at the same moment. Needs Docker.
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { IdempotencyService } from '../../src/common/transactions/IdempotencyService.js';
import { CostingService } from '../../src/modules/finance/index.js';
import { StockRecords } from '../../src/modules/inventory/index.js';
import { RequestRecords } from '../../src/modules/site/index.js';
import {
  app, approvedSiteRequest, audits, balance, cement, central, db, during, freshSupply, keyed, mine, must, newKey,
  oid, one, orderLine, position, requisitionDoc, sand, selected, send, set, site, siteOrder,
  startSupply, statuses, step, users, version, worth, issued, moved, receive, reverse as reverseReceipt,
  done, plan, requestLine,
} from '../setup/supply.js';

beforeAll(startSupply, 300_000);
afterAll(() => app.stop());
beforeEach(freshSupply);
afterEach(() => vi.restoreAllMocks());

const LATER = '2030-01-31';
const lineOf = (request) => request.lines[0];
const figures = async (request) => {
  const line = await requestLine(request);
  return {
    reserved: line.reservedQuantity, buying: line.requisitionedQuantity,
    sent: line.dispatchedQuantity, closed: line.closedQuantity,
  };
};
const request200 = () => approvedSiteRequest('200');

// Users are shared by every test of this file: the warehouses are put back even on failure.
const withoutWarehouses = async (user, work) => {
  const where = { _id: oid(user.user.id) };
  const { warehouseIds } = await db('users').findOne(where);
  try {
    await work(() => db('users').updateOne(where, { $set: { warehouseIds: [] } }));
  } finally {
    await db('users').updateOne(where, { $set: { warehouseIds } });
  }
};

// Free cement arrives in the central warehouse, at the price given.
const arrives = async (quantity, unitCostCents = 190_000) => {
  const source = { sourceType: 'GRN', sourceId: new mongoose.Types.ObjectId(), sourceLineId: new mongoose.Types.ObjectId(), materialId: cement.id, quantity: quantity * 1000 };
  await app.connection.transaction(async (session) => {
    await app.services.stockRecords.receive({ ...source, warehouseId: central.id, userId: users.WM.user.id }, session);
    await db('materialCostBalances').updateOne(
      { locationType: 'WAREHOUSE', locationId: oid(central.id), materialId: oid(cement.id) },
      { $inc: { quantity: quantity * 1000, valueCents: quantity * unitCostCents } },
      { session, upsert: true },
    );
  });
};

const stockView = (request, as = users.WM) => send('GET', `/reservations/requests/${request.id}`, as);
const reserve = async (request, quantity, { as = users.WM, key = newKey(), at, line } = {}) =>
  send(
    'POST', '/reservations', as,
    { siteRequestLineId: line ?? lineOf(request).id, quantity, version: at ?? (await version('siteRequests', request.id)) },
    { 'idempotency-key': key },
  );

const requisitionFor = (request, quantity) =>
  must(201, 'POST', '/requisitions', users.PO, {
    sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
    lines: [{ siteRequestLineId: lineOf(request).id, quantity }],
  });
const requisitionStep = (made, action, as, more) => keyed('requisitions', '/requisitions', made, action, as, more);
const submit = (made) => requisitionStep(made, 'submit', users.PO);
const submitted = async (request, quantity) => {
  const made = await requisitionFor(request, quantity);
  await done(submit(made));
  return made;
};

const issueBody = (request, quantity, more = {}) => ({
  siteRequestId: request.id,
  vehicleNumber: 'WP LA-4821',
  lines: [{ requestLineId: lineOf(request).id, quantity }],
  ...more,
});
const createIssue = (request, quantity, more, as = users.SK) =>
  send('POST', '/material-issues', as, issueBody(request, quantity, more));
const draftIssue = async (request, quantity, more, as) => {
  const answer = await createIssue(request, quantity, more, as);
  expect(answer.status, answer.text).toBe(201);
  return answer.data;
};
const decide = (issue, action, as, more = {}, key = newKey()) =>
  keyed('materialIssues', '/material-issues', issue, action, as, more, key);
const dispatch = (issue, as = users.WM, key) => decide(issue, 'dispatch', as, {}, key);
const reverse = (issue, as = users.WM2, key) => decide(issue, 'reverse', as, { reason: 'Wrong vehicle' }, key);
const sendOut = async (request, quantity, more) => {
  const issue = await draftIssue(request, quantity, more);
  await done(dispatch(issue));
  return issue;
};
const close = (request) => keyed('siteRequests', '/site-requests', request, 'close', users.PJ, { reason: 'Stopped' });
const hold = () => send('POST', `/projects/${mine.id}/change-status`, users.PJ, { status: 'ON_HOLD', reason: 'Wait' });
const transit = async () =>
  (await db('materialCostBalances').find({ locationType: 'IN_TRANSIT' }).toArray()).reduce(
    (sum, found) => ({ quantity: sum.quantity + found.quantity, value: sum.value + found.valueCents }),
    { quantity: 0, value: 0 },
  );
const issueStatus = async (issue) => (await one('materialIssues', issue.id)).status;

// Stock, value, request and reservations say the same.
const agree = async (request) => {
  const stock = await balance();
  const line = await figures(request);
  expect((await worth()).quantity).toBe(stock.onHand);
  expect(stock.reserved).toBe(line.reserved);
  expect((await transit()).quantity).toBe(line.sent);
};

describe('reserving free stock for the shortage of a request', () => {
  it('reserves what arrived when nothing claims it, and leaves the rest to buy', async () => {
    const request = await request200();
    await arrives(50);
    const shown = (await stockView(request)).data;
    expect(shown.lines[0]).toMatchObject({
      approved: '200', reserved: '80', free: '50', buying: '0', unclaimed: '120', canReserve: '50',
    });
    const before = (await position()).committedCents;

    expect((await reserve(request, '51')).error.code).toBe('INSUFFICIENT_STOCK');
    const answer = await reserve(request, '50');
    expect(answer.status, answer.text).toBe(200);
    expect(await figures(request)).toMatchObject({ reserved: 130_000, buying: 0 });
    expect(await balance()).toEqual({ onHand: 130_000, reserved: 130_000 });
    expect((await position()).committedCents).toBe(before);
    expect(await db('costEntries').countDocuments()).toBe(1);
    expect(await audits('siteRequest.reserve')).toBe(1);

    const more = await requisitionFor(request, '71').catch(() => null);
    expect(more === null || (await submit(more)).status).not.toBe(200);
    await done(submit(await requisitionFor(request, '70')));
    expect(await figures(request)).toMatchObject({ reserved: 130_000, buying: 70_000 });
  });

  it.each(['submitted', 'approved', 'ordered'])('takes nothing that a %s requisition claims', async (state) => {
    const request = await request200();
    const made = await submitted(request, '120');
    if (state !== 'submitted') await done(requisitionStep(made, 'approve', users.PM));
    if (state === 'ordered') {
      const whole = await must(200, 'GET', `/requisitions/${made.id}`, users.PM);
      await issued(await selected(whole));
      expect((await requisitionDoc(made)).status).toBe('ORDERED');
    }
    await arrives(50);
    expect((await stockView(request)).data.lines[0]).toMatchObject({ unclaimed: '0', canReserve: '0' });
    expect((await reserve(request, '1')).error.code).toBe('EXCEEDS_REQUEST');
    expect((await requisitionDoc(made)).lines[0].claimedQuantity).toBe(120_000);
    expect(await figures(request)).toMatchObject({ reserved: 80_000, buying: 120_000 });
  });

  it('can reserve only what a requisition of a part does not claim', async () => {
    const request = await request200();
    await submitted(request, '90');
    await arrives(50);
    expect((await reserve(request, '31')).error.code).toBe('EXCEEDS_REQUEST');
    expect((await reserve(request, '30')).status).toBe(200);
  });

  it('is not held up by a draft requisition, which then cannot take the same bags', async () => {
    const request = await request200();
    const made = await requisitionFor(request, '120');
    await arrives(50);
    expect((await reserve(request, '50')).status).toBe(200);
    const refused = await submit(made);
    expect(refused.error.code, refused.text).toBe('EXCEEDS_REQUEST');
    expect(refused.error.message).toContain('70');
    expect((await requisitionDoc(made)).status).toBe('DRAFT');
  });

  // Exactly what was given back can be reserved, once.
  const givenBack = async (request) => {
    await arrives(200);
    expect((await reserve(request, '121')).error.code).toBe('EXCEEDS_REQUEST');
    expect((await reserve(request, '120')).status).toBe(200);
    expect((await reserve(request, '1')).error.code).toBe('EXCEEDS_REQUEST');
    expect(await figures(request)).toMatchObject({ reserved: 200_000, buying: 0 });
  };

  it('can reserve what a rejected requisition gives back', async () => {
    const request = await request200();
    const made = await submitted(request, '120');
    await done(requisitionStep(made, 'reject', users.PM, { reason: 'No' }));
    await givenBack(request);
    await done(requisitionStep(made, 'cancel', users.PM, { reason: 'Not needed' }));
    expect(await figures(request)).toMatchObject({ reserved: 200_000, buying: 0 });
  });

  it('can reserve what a cancelled requisition gives back', async () => {
    const request = await request200();
    const made = await submitted(request, '120');
    await done(requisitionStep(made, 'approve', users.PM));
    await done(requisitionStep(made, 'cancel', users.PM, { reason: 'Not needed' }));
    await givenBack(request);
  });

  it('can reserve what closing an order short gives back', async () => {
    const { request, order: made } = await siteOrder();
    await moved(made, 'close-short', users.PM, { lineIds: made.lines.map((line) => line.id) });
    await givenBack(request);
  });

  it('can reserve what releasing a requisition line gives back', async () => {
    const both = await must(201, 'POST', '/material-plans', users.SE, {
      siteId: site,
      lines: [
        { phaseId: 'a1'.repeat(12), materialId: cement.id, quantity: '500', wasteLimit: '5' },
        { phaseId: 'a1'.repeat(12), materialId: sand.id, quantity: '100', wasteLimit: '5' },
      ],
    });
    await step('materialPlans', '/material-plans', both, 'submit', users.SE);
    await step('materialPlans', '/material-plans', both, 'approve', users.PJ);
    const request = await must(201, 'POST', '/site-requests', users.SE, {
      materialPlanId: both.id, warehouseId: central.id, priority: 'NORMAL', requiredDate: LATER,
      lines: [{ planLineId: both.lines[0].id, quantity: '200' }, { planLineId: both.lines[1].id, quantity: '10' }],
    });
    await step('siteRequests', '/site-requests', request, 'submit', users.SE);
    await step('siteRequests', '/site-requests', request, 'approve', users.PJ, {
      estimates: [{ lineId: request.lines[1].id, price: '100' }],
    });
    const made = await must(201, 'POST', '/requisitions', users.PO, {
      sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
      lines: [
        { siteRequestLineId: request.lines[0].id, quantity: '120' },
        { siteRequestLineId: request.lines[1].id, quantity: '10' },
      ],
    });
    await done(submit(made));
    await done(requisitionStep(made, 'approve', users.PM));
    const whole = await must(200, 'GET', `/requisitions/${made.id}`, users.PM);
    // Only the sand is ordered; the cement line is then released.
    await issued(await selected({ ...whole, lines: [whole.lines[1]] }));
    await arrives(200);
    expect((await reserve(request, '1')).error.code).toBe('EXCEEDS_REQUEST');
    await done(requisitionStep(made, 'release', users.PM, { reason: 'From stock', lineIds: [whole.lines[0].id] }));
    await givenBack(request);
  });

  it('gives one of two requests the same free bags', async () => {
    const first = await request200();
    const second = await request200();
    await arrives(50);
    const answers = await Promise.all([reserve(first, '50'), reserve(second, '50')]);
    expect(statuses(answers)).toEqual([200, 409]);
    expect(await balance()).toEqual({ onHand: 130_000, reserved: 130_000 });
  });

  it.each(['at once', 'in the middle of reserving'])('and a requisition for the same shortage, %s: one wins', async (when) => {
    const request = await request200();
    const made = await requisitionFor(request, '120');
    await arrives(50);
    let answers;
    if (when === 'at once') {
      answers = await Promise.all([reserve(request, '50'), submit(made)]);
    } else {
      const meanwhile = during(StockRecords.prototype, 'reserve', () => true, () => submit(made));
      answers = [await reserve(request, '50'), meanwhile.answer];
    }
    expect(answers.filter((answer) => answer.status === 200), answers.map((a) => a.text).join()).toHaveLength(1);
    const line = await figures(request);
    expect(line.reserved + line.buying).toBeLessThanOrEqual(200_000);
    expect((await balance()).reserved).toBe(line.reserved);
  });

  it('is for the warehouse manager of that warehouse, on the version they saw, once for a key', async () => {
    const request = await request200();
    await arrives(50);
    for (const who of ['SK', 'PJ', 'PM', 'FM', 'SE', 'AU', 'AD']) {
      expect((await reserve(request, '1', { as: users[who] })).status, who).toBe(403);
    }
    expect((await reserve(request, '1', { as: users.WMR })).status).toBe(404);
    expect((await stockView(request, users.WMR)).status).toBe(404);
    expect((await reserve(request, '1', { at: 1 })).error.code).toBe('OLD_VERSION');
    const key = newKey();
    const at = await version('siteRequests', request.id);
    const first = await reserve(request, '10', { key, at });
    expect((await reserve(request, '10', { key, at })).data).toEqual(first.data);
    expect((await figures(request)).reserved).toBe(90_000);
    expect((await reserve(request, '10', { key, at, as: users.WMR })).status).toBe(404);
    const history = (await must(200, 'GET', `/site-requests/${request.id}`, users.WM)).history;
    expect(history.map((entry) => entry.action)).toContain('reserve');
  });

  it('checks access once more when the warehouse is lost while a repeat is on its way (D115)', async () => {
    const request = await request200();
    await arrives(10);
    const given = { key: newKey(), at: await version('siteRequests', request.id) };
    expect((await reserve(request, '10', given)).status).toBe(200);
    await withoutWarehouses(users.WM, async (takeAway) => {
      // The check before the work still passes; the warehouse goes right after it.
      const run = IdempotencyService.prototype.run;
      vi.spyOn(IdempotencyService.prototype, 'run').mockImplementation(async function (...passed) {
        await takeAway();
        return run.apply(this, passed);
      });
      const answer = await reserve(request, '10', given);
      expect(answer.status, answer.text).toBe(404);
    });
  });

  it('names the shortage as the limit, also when no free stock is left', async () => {
    const request = await request200();
    await submitted(request, '120');
    const refused = await reserve(request, '1');
    expect(refused.error.code, refused.text).toBe('EXCEEDS_REQUEST');
    expect(refused.error.message).toBe('Only 0 is short and not being bought.');
  });

  it('is blocked on hold and allowed for an inactive material and warehouse', async () => {
    const request = await request200();
    await arrives(50);
    await set('materials', cement.id, { active: false });
    await set('warehouses', central.id, { active: false });
    expect((await reserve(request, '10')).status).toBe(200);
    await done(hold());
    expect((await reserve(request, '10')).error.code).toBe('WRONG_STATUS');
    expect((await figures(request)).reserved).toBe(90_000);
  });

  it('is only for an approved, open request', async () => {
    const request = await request200();
    await arrives(50);
    await done(close(request));
    expect((await reserve(request, '1')).error.code).toBe('WRONG_STATUS');
    expect((await stockView(request)).data.lines[0]).toMatchObject({ unclaimed: '0', reserved: '0' });
  });

  it.each([
    [StockRecords, 'reserve'],
    [RequestRecords, 'addReserved'],
    [AuditService, 'write'],
  ])('saves nothing when %s.%s fails', async (Service, method) => {
    const request = await request200();
    await arrives(50);
    vi.spyOn(Service.prototype, method).mockRejectedValue(new Error('boom'));
    expect((await reserve(request, '50')).status).toBe(500);
    vi.restoreAllMocks();
    expect(await balance()).toEqual({ onHand: 130_000, reserved: 80_000 });
    expect((await figures(request)).reserved).toBe(80_000);
  });
});

describe('a material issue', () => {
  it('changes nothing while it is a draft, and can be changed and deleted', async () => {
    const request = await request200();
    const issue = await draftIssue(request, '50');
    expect(issue.number).toMatch(/^ISS-/);
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
    expect((await figures(request)).sent).toBe(0);
    expect(await transit()).toEqual({ quantity: 0, value: 0 });
    const changed = await must(200, 'PATCH', `/material-issues/${issue.id}`, users.SK, {
      version: 1, vehicleNumber: 'WP 1', lines: [{ requestLineId: lineOf(request).id, quantity: '60' }],
    });
    expect(changed).toMatchObject({ vehicleNumber: 'WP 1', version: 2 });
    expect(changed.lines[0].quantity).toBe('60');
    await must(200, 'DELETE', `/material-issues/${issue.id}`, users.SK, { version: 2 });
    expect(await db('materialIssues').countDocuments()).toBe(0);
  });

  it('needs a vehicle number and no more than is reserved', async () => {
    const request = await request200();
    expect((await createIssue(request, '10', { vehicleNumber: '  ' })).status).toBe(422);
    expect((await createIssue(request, '10', { vehicleNumber: undefined })).status).toBe(422);
    expect((await createIssue(request, '81')).status).toBe(422);
    expect((await createIssue(request, '0')).status).toBe(422);
    const twice = [{ requestLineId: lineOf(request).id, quantity: '1' }, { requestLineId: lineOf(request).id, quantity: '1' }];
    expect((await createIssue(request, '1', { lines: twice })).status).toBe(422);
  });

  it('takes only lines of its own request', async () => {
    const request = await request200();
    const other = await request200();
    await arrives(10);
    expect((await reserve(other, '10')).status).toBe(200);
    const answer = await createIssue(request, '1', { lines: [{ requestLineId: lineOf(other).id, quantity: '1' }] });
    expect(answer.status, answer.text).toBe(422);
    expect(await db('materialIssues').countDocuments()).toBe(0);
  });

  it('is not dispatched once the request is closed, and is never deleted after dispatch', async () => {
    const request = await request200();
    const draft = await draftIssue(request, '10');
    const sent = await sendOut(request, '20');
    const removed = await send('DELETE', `/material-issues/${sent.id}`, users.SK, {
      version: await version('materialIssues', sent.id),
    });
    expect(removed.error.code, removed.text).toBe('WRONG_STATUS');
    await done(close(request));
    expect((await dispatch(draft)).error.code).toBe('WRONG_STATUS');
    expect(await db('materialIssues').countDocuments()).toBe(2);
  });

  it('gives no saved answer to somebody who lost the warehouse (D115)', async () => {
    const request = await request200();
    await arrives(10);
    const at = await version('siteRequests', request.id);
    const [reserveKey, dispatchKey] = [newKey(), newKey()];
    expect((await reserve(request, '10', { key: reserveKey, at })).status).toBe(200);
    const issue = await draftIssue(request, '10');
    const once = () =>
      send('POST', `/material-issues/${issue.id}/dispatch`, users.WM, { version: 1 }, { 'idempotency-key': dispatchKey });
    expect((await once()).status).toBe(200);
    await withoutWarehouses(users.WM, async (takeAway) => {
      await takeAway();
      expect((await reserve(request, '10', { key: reserveKey, at })).status).toBe(404);
      expect((await once()).status).toBe(404);
    });
  });

  it('dispatches: every module changes once', async () => {
    const request = await request200();
    const before = (await position()).committedCents;
    const issue = await sendOut(request, '50');
    expect(await balance()).toEqual({ onHand: 30_000, reserved: 30_000 });
    expect(await figures(request)).toMatchObject({ reserved: 30_000, sent: 50_000 });
    expect(await worth()).toEqual({ quantity: 30_000, value: 30 * 190_000 });
    expect(await transit()).toEqual({ quantity: 50_000, value: 50 * 190_000 });
    expect((await position()).committedCents).toBe(before);
    expect((await app.services.costing.getProjectFigures(mine.id)).projectTotalCostCents).toBe(0);
    expect(await db('stockMovements').countDocuments({ type: 'ISSUE', signedQuantity: -50_000 })).toBe(1);
    expect(await audits('materialIssue.dispatch')).toBe(1);
    await agree(request);
    expect((await must(200, 'GET', `/material-issues/${issue.id}`, users.SE)).status).toBe('DISPATCHED');
  });

  it('sends in several parts and checks the limit again at dispatch', async () => {
    const request = await request200();
    const one60 = await draftIssue(request, '60');
    const two60 = await draftIssue(request, '60');
    await done(dispatch(one60));
    const refused = await dispatch(two60);
    expect(refused.error.code, refused.text).toBe('EXCEEDS_REQUEST');
    expect(await issueStatus(two60)).toBe('DRAFT');
    await sendOut(request, '15');
    await sendOut(request, '5');
    expect(await figures(request)).toMatchObject({ reserved: 0, sent: 80_000 });
    expect((await createIssue(request, '1')).status).toBe(422);
    await agree(request);
  });

  it('leaves no cents behind when everything is sent, and reversing gives back what was sent', async () => {
    const request = await request200();
    await arrives(70, 192_000);
    expect((await reserve(request, '70')).status).toBe(200);
    const total = 80 * 190_000 + 70 * 192_000;
    const parts = [await sendOut(request, '7'), await sendOut(request, '11'), await sendOut(request, '132')];
    expect(await worth()).toEqual({ quantity: 0, value: 0 });
    expect(await transit()).toEqual({ quantity: 150_000, value: total });
    const first = (await db('costEntries').findOne({ sourceId: oid(parts[0].id) })).valueCents;
    expect(first).toBe(Math.round((total * 7) / 150));
    await done(reverse(parts[0]));
    expect(await worth()).toEqual({ quantity: 7000, value: first });
    for (const issue of parts.slice(1)) await done(reverse(issue));
    expect(await worth()).toEqual({ quantity: 150_000, value: total });
    expect(await transit()).toEqual({ quantity: 0, value: 0 });
    await agree(request);
  });

  it('reverses once: the goods of an open request are reserved again', async () => {
    const request = await request200();
    const before = (await position()).committedCents;
    const issue = await sendOut(request, '50');
    await done(reverse(issue));
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
    expect(await figures(request)).toMatchObject({ reserved: 80_000, sent: 0, closed: 0 });
    expect((await position()).committedCents).toBe(before);
    expect((await reverse(issue)).error.code).toBe('WRONG_STATUS');
    expect((await dispatch(issue)).error.code).toBe('WRONG_STATUS');
    await agree(request);
  });

  it('after the request was closed gives free stock back, and the plan its quantity', async () => {
    const request = await request200();
    const issue = await sendOut(request, '50');
    await done(close(request));
    expect(await figures(request)).toMatchObject({ reserved: 0, sent: 50_000, closed: 150_000 });
    expect(await balance()).toEqual({ onHand: 30_000, reserved: 0 });
    // Still on the way, so still committed: once.
    expect((await position()).committedCents).toBe(50 * 190_000);
    expect((await createIssue(request, '1')).error.code).toBe('WRONG_STATUS');
    expect((await one('materialPlans', plan.id)).lines[0].requestedQuantity).toBe(50_000);

    await done(reverse(issue));
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 0 });
    expect(await figures(request)).toMatchObject({ reserved: 0, sent: 0, closed: 200_000 });
    expect((await one('materialPlans', plan.id)).lines[0].requestedQuantity).toBe(0);
    expect((await position()).committedCents).toBe(0);
    await agree(request);
  });

  it('cannot be reversed once the site confirmed', async () => {
    const request = await request200();
    const issue = await sendOut(request, '50');
    await app.connection.transaction((session) =>
      app.services.requestRecords.addReceived(lineOf(request).id, 1000, session),
    );
    const refused = await reverse(issue);
    expect(refused.error.code, refused.text).toBe('EXCEEDS_REQUEST');
    expect(await issueStatus(issue)).toBe('DISPATCHED');
  });

  it('keeps a site open while a delivery is on the way', async () => {
    const request = await request200();
    const issue = await sendOut(request, '50');
    await done(close(request));
    const closeSite = () => send('POST', `/sites/${site}/close`, users.PJ, { reason: 'Finished' });
    const refused = await closeSite();
    expect(refused.error.code, refused.text).toBe('HAS_DEPENDENT_RECORDS');
    expect(refused.error.message).toContain((await one('siteRequests', request.id)).number);
    await done(reverse(issue));
    // freshSupply() opens the site again for the next test.
    expect((await closeSite()).status).toBe(200);
  });

  it('is blocked on hold, and a correct entry after a reversal is not', async () => {
    const request = await request200();
    const wrong = await sendOut(request, '50');
    const draft = await draftIssue(request, '10');
    await done(hold());
    expect((await dispatch(draft)).error.code).toBe('WRONG_STATUS');
    expect((await createIssue(request, '10', { correctsId: wrong.id })).status).toBe(422);
    // Reversing is existing work.
    await done(reverse(wrong));
    const right = await draftIssue(request, '40', { correctsId: wrong.id });
    expect((await createIssue(request, '40', { correctsId: wrong.id })).error.code).toBe('DUPLICATE_NUMBER');
    await done(dispatch(right));
    expect((await figures(request)).sent).toBe(40_000);
    // The correction itself was wrong: it can be reversed and corrected in turn.
    await done(reverse(right));
    await done(dispatch(await draftIssue(request, '35', { correctsId: wrong.id })));
    await agree(request);
  });

  it('corrects only a reversed dispatch of the same request', async () => {
    const request = await request200();
    const other = await request200();
    const theirs = await draftIssue(request, '10');
    await done(dispatch(theirs));
    await done(reverse(theirs));
    expect((await createIssue(other, '1', { correctsId: theirs.id })).status).toBe(422);
    const draft = await draftIssue(request, '10');
    expect((await createIssue(request, '1', { correctsId: draft.id })).status).toBe(422);
  });

  it('is prepared by the storekeeper, dispatched and reversed by different managers', async () => {
    const request = await request200();
    for (const who of ['WM', 'SE', 'PJ', 'AU', 'PM']) {
      expect((await createIssue(request, '10', {}, users[who])).status, who).toBe(403);
    }
    expect((await createIssue(request, '10', {}, users.SKR)).status).toBe(404);
    const issue = await draftIssue(request, '10', {}, users.SKWM);
    expect((await dispatch(issue, users.SK)).status).toBe(403);
    expect((await dispatch(issue, users.SKWM)).error.code).toBe('SAME_PERSON');
    expect((await dispatch(issue, users.WMR)).status).toBe(404);
    for (const who of ['SKR', 'PJ2']) {
      expect((await send('GET', `/material-issues/${issue.id}`, users[who])).status, who).toBe(404);
      expect((await send('GET', '/material-issues', users[who])).data, who).toEqual([]);
    }
    await done(dispatch(issue, users.WM));
    expect((await reverse(issue, users.WM)).error.code).toBe('SAME_PERSON');
    expect((await reverse(issue, users.SKWM)).error.code).toBe('SAME_PERSON');
    await done(reverse(issue, users.WM2));
  });

  it('shows no cost to the warehouse: answers, history, audit log or saved answers', async () => {
    const request = await request200();
    const issue = await draftIssue(request, '50');
    const key = newKey();
    const texts = [
      (await dispatch(issue, users.WM, key)).text,
      (await dispatch(issue, users.WM, key)).text,
      (await send('GET', `/material-issues/${issue.id}`, users.WM)).text,
      (await send('GET', '/material-issues', users.SK)).text,
      (await stockView(request)).text,
      (await reverse(issue)).text,
      (await createIssue(request, '999')).text,
      JSON.stringify(await app.audits().find({ recordType: 'materialIssue' }).toArray()),
      JSON.stringify(await db('idempotencyKeys').find().toArray()),
      JSON.stringify(await db('materialIssues').find().toArray()),
    ];
    for (const text of texts) expect(text).not.toMatch(/cents|valueCents|unitPrice|averageCost|9500000|190000|1900\.00/i);
  });

  it('dispatches once when pressed twice, also with the same key', async () => {
    const request = await request200();
    const issue = await draftIssue(request, '50');
    const key = newKey();
    const once = () => send('POST', `/material-issues/${issue.id}/dispatch`, users.WM, { version: 1 }, { 'idempotency-key': key });
    const answers = await Promise.all([once(), once()]);
    expect(statuses(answers)).toEqual([200, 200]);
    expect(answers[0].data).toEqual(answers[1].data);
    expect((await dispatch(issue)).error.code).toBe('WRONG_STATUS');
    expect((await figures(request)).sent).toBe(50_000);
    expect(await audits('materialIssue.dispatch')).toBe(1);
    await agree(request);
  });

  it('never sends more than is reserved with two dispatches at once', async () => {
    const request = await request200();
    const issues = [await draftIssue(request, '60'), await draftIssue(request, '60')];
    const answers = await Promise.all(issues.map((issue) => dispatch(issue)));
    expect(statuses(answers)).toEqual([200, 409]);
    expect(await figures(request)).toMatchObject({ reserved: 20_000, sent: 60_000 });
    await agree(request);
  });

  it.each([
    ['closing the request', (request) => close(request)],
    ['putting the project on hold', () => hold()],
  ])('stays whole while %s happens at the same moment', async (_name, other) => {
    for (const when of ['at once', 'in the middle']) {
      await freshSupply();
      const request = await request200();
      const issue = await draftIssue(request, '50');
      let answers;
      if (when === 'at once') {
        answers = await Promise.all([dispatch(issue), other(request)]);
      } else {
        const meanwhile = during(StockRecords.prototype, 'dispatch', () => true, () => other(request));
        answers = [await dispatch(issue), meanwhile.answer];
        vi.restoreAllMocks();
      }
      expect(answers.some((answer) => answer.status === 200), answers.map((a) => a.text).join()).toBe(true);
      // Nothing else gets in while the dispatch is half done.
      if (when === 'in the middle') expect(answers.map((answer) => answer.status === 200)).not.toEqual([true, true]);
      const sent = (await issueStatus(issue)) === 'DISPATCHED';
      expect((await figures(request)).sent).toBe(sent ? 50_000 : 0);
      await agree(request);
    }
  });

  it('and reversing a goods receipt at the same moment never use the same bags', async () => {
    const { request, order: made } = await siteOrder();
    const receipt = await receive(made, '70');
    const issue = await draftIssue(request, '150');
    const [sent, back] = await Promise.all([dispatch(issue), reverseReceipt(receipt)]);
    expect([sent.status, back.status].filter((code) => code === 200), `${sent.text} ${back.text}`).toHaveLength(1);
    const stock = await balance();
    expect(stock.onHand).toBeGreaterThanOrEqual(stock.reserved);
    await agree(request);
  });

  it.each([
    [RequestRecords, 'removeReserved'],
    [StockRecords, 'dispatch'],
    [RequestRecords, 'addDispatched'],
    [CostingService, 'record'],
    [AuditService, 'write'],
  ])('dispatches nothing when %s.%s fails', async (Service, method) => {
    const request = await request200();
    const issue = await draftIssue(request, '50');
    vi.spyOn(Service.prototype, method).mockRejectedValue(new Error('boom'));
    expect((await dispatch(issue)).status).toBe(500);
    vi.restoreAllMocks();
    expect(await issueStatus(issue)).toBe('DRAFT');
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
    expect(await figures(request)).toMatchObject({ reserved: 80_000, sent: 0 });
    expect(await transit()).toEqual({ quantity: 0, value: 0 });
    await done(dispatch(issue));
  });

  it.each([
    [RequestRecords, 'removeDispatched'],
    [StockRecords, 'reverseDispatch'],
    [StockRecords, 'reserve'],
    [RequestRecords, 'addReserved'],
    [CostingService, 'reverse'],
    [AuditService, 'write'],
  ])('reverses nothing when %s.%s fails', async (Service, method) => {
    const request = await request200();
    const issue = await sendOut(request, '50');
    vi.spyOn(Service.prototype, method).mockRejectedValue(new Error('boom'));
    expect((await reverse(issue)).status).toBe(500);
    vi.restoreAllMocks();
    expect(await issueStatus(issue)).toBe('DISPATCHED');
    expect(await balance()).toEqual({ onHand: 30_000, reserved: 30_000 });
    expect(await figures(request)).toMatchObject({ reserved: 30_000, sent: 50_000 });
    expect(await transit()).toEqual({ quantity: 50_000, value: 50 * 190_000 });
    await done(reverse(issue));
  });
});

describe('a goods receipt reversed after some of its goods were sent (D158)', () => {
  // 80 from stock and 70 from the receipt are reserved; 100 are sent.
  const sentPart = async () => {
    const made = await siteOrder();
    const receipt = await receive(made.order, '70');
    await sendOut(made.request, '100');
    return { ...made, receipt };
  };

  it('is refused when the free stock does not cover what was sent', async () => {
    const { request, receipt } = await sentPart();
    const refused = await reverseReceipt(receipt);
    expect(refused.error.code, refused.text).toBe('INSUFFICIENT_STOCK');
    expect(await figures(request)).toMatchObject({ reserved: 50_000, buying: 50_000, sent: 100_000 });
    await agree(request);
  });

  it('uses free stock, buys nothing twice, and keeps the purchase correction difference', async () => {
    const { request, requisition, order: made, receipt } = await sentPart();
    await arrives(100, 196_000);
    await done(reverseReceipt(receipt));
    // Of 70 reserved by the receipt, 50 were still held: only those are bought again.
    expect(await figures(request)).toMatchObject({ reserved: 0, buying: 100_000, sent: 100_000 });
    expect((await requisitionDoc(requisition)).lines[0].claimedQuantity).toBe(100_000);
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 0 });
    const entry = await db('costEntries').findOne({ type: 'GOODS_RECEIPT_REVERSAL' });
    expect(entry.differenceCents).toBe(entry.valueCents - 70 * 192_000);
    expect(entry.differenceCents).not.toBe(0);
    await agree(request);

    // The supplier delivers the whole order: the 20 that count as sent arrive as free stock.
    await receive(made, '120');
    expect(await figures(request)).toMatchObject({ reserved: 100_000, buying: 0, sent: 100_000 });
    expect(await orderLine(made)).toMatchObject({ acceptedQuantity: 120_000 });
    expect(await balance()).toEqual({ onHand: 200_000, reserved: 100_000 });
    await agree(request);
  });
});
