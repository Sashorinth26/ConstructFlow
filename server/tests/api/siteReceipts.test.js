// Site receipts (M3.4), missing deliveries and replacements (M2.4), with the real services of
// every module they use. Needs Docker.
import { businessDay } from '@constructflow/shared/src/dates.js';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditService } from '../../src/common/audit/AuditService.js';
import { IdempotencyService } from '../../src/common/transactions/IdempotencyService.js';
import { CostingService } from '../../src/modules/finance/index.js';
import { StockRecords, TransitRecords } from '../../src/modules/inventory/index.js';
import { RequestRecords, SiteStockRecords } from '../../src/modules/site/index.js';
import {
  admin, app, approvedSiteRequest, audits, balance, central, cement, db, done, during, freshSupply, keyed, mine, must,
  newKey, oid, one, other, PHASE, plan, position, receive, requestLine, sand, send, set, site, siteOrder, startSupply, statuses,
  today, tomorrow, users, version, worth, yesterday,
} from '../setup/supply.js';

beforeAll(async () => {
  await startSupply();
  const otherSite = String((await db('sites').findOne({ projectId: oid(other.id) }))._id);
  const add = async (key, roles, where) => {
    users[key] = await app.addUser(admin, { email: `${key.toLowerCase()}@example.test`, roles, ...where });
  };
  await add('SE2', ['SE'], { siteIds: [otherSite] });
  // One person with two of the roles of a delivery: still never both steps.
  await add('SEPJ', ['SE', 'PJ'], { siteIds: [site], projectIds: [mine.id] });
  await add('FMWM', ['FM', 'WM'], { warehouseIds: [central.id] });
  await add('FMSE', ['FM', 'SE'], { siteIds: [site] });
}, 300_000);
afterAll(() => app.stop());
beforeEach(freshSupply);
afterEach(() => vi.restoreAllMocks());

const UNIT = 190_000;
const request200 = () => approvedSiteRequest('200');

// A dispatched issue of one request.
const dispatched = async (request, quantity, more = {}, as = users.WM) => {
  const issue = await must(201, 'POST', '/material-issues', users.SK, {
    siteRequestId: request.id,
    vehicleNumber: 'WP LA-4821',
    lines: [{ requestLineId: request.lines[0].id, quantity }],
    ...more,
  });
  await done(keyed('materialIssues', '/material-issues', issue, 'dispatch', as));
  return issue;
};
const lineBody = (issue, accepted, missing = '0') => ({
  issueLineId: issue.lines[0].id,
  accepted,
  missing,
  ...(missing === '0' ? {} : { reason: 'Not on the vehicle' }),
});
const confirm = (issue, accepted, missing, { as = users.SE, date = today(), key = newKey(), lines } = {}) =>
  send(
    'POST', '/site-receipts', as,
    { materialIssueId: issue.id, receivedDate: date, lines: lines ?? [lineBody(issue, accepted, missing)] },
    { 'idempotency-key': key },
  );
const confirmed = async (issue, accepted, missing, more) => {
  const answer = await confirm(issue, accepted, missing, more);
  expect(answer.status, answer.text).toBe(201);
  return answer.data;
};
const undo = (receipt, as = users.PJ, key) =>
  keyed('siteReceipts', '/site-receipts', receipt, 'reverse', as, { reason: 'Wrong count' }, key);
const reverseIssue = (issue) =>
  keyed('materialIssues', '/material-issues', issue, 'reverse', users.WM2, { reason: 'Wrong vehicle' });

const discrepancy = async () => {
  const found = await db('transitDiscrepancies').findOne({ active: true });
  return { ...found, id: String(found._id) };
};
const step = (record, action, as, more, key) =>
  keyed('transitDiscrepancies', '/transit-discrepancies', record, action, as, more, key);
const findIt = (record, as = users.WM) => step(record, 'confirm-found', as, { note: 'Still on the vehicle' });
const lose = (record, as = users.FM, key) =>
  step(record, 'decide', as, { decision: 'LOSS_AUTHORIZED', note: 'Lost on the road' }, key);
const takeBack = (record, as = users.FM) =>
  step(record, 'decide', as, { decision: 'RETURNED_TO_STOCK', note: 'Back in the store' });
const unlose = (record, as = users.FMWM) => step(record, 'reverse', as, { reason: 'Found after all' });

// 80 bags dispatched, 75 received, 5 missing.
const short = async () => {
  const request = await request200();
  const issue = await dispatched(request, '80');
  const receipt = await confirmed(issue, '75', '5');
  return { request, issue, receipt, record: await discrepancy() };
};

const reserve = (request, quantity) =>
  version('siteRequests', request.id).then((at) =>
    send(
      'POST', '/reservations', users.WM,
      { siteRequestLineId: request.lines[0].id, quantity, version: at },
      { 'idempotency-key': newKey() },
    ),
  );
// Free cement arrives in the central warehouse, at the price given.
const arrives = async (quantity, unitCostCents = UNIT, material = cement) => {
  const source = { sourceType: 'GRN', sourceId: new mongoose.Types.ObjectId(), sourceLineId: new mongoose.Types.ObjectId(), materialId: material.id, quantity: quantity * 1000 };
  await app.connection.transaction(async (session) => {
    await app.services.stockRecords.receive({ ...source, warehouseId: central.id, userId: users.WM.user.id }, session);
    await db('materialCostBalances').updateOne(
      { locationType: 'WAREHOUSE', locationId: oid(central.id), materialId: oid(material.id) },
      { $inc: { quantity: quantity * 1000, valueCents: quantity * unitCostCents }, $set: { lastUnitCostCents: unitCostCents } },
      { session, upsert: true },
    );
  });
};

const costs = async (locationType) =>
  (await db('materialCostBalances').find({ locationType }).toArray()).reduce(
    (sum, found) => ({ quantity: sum.quantity + found.quantity, value: sum.value + found.valueCents }),
    { quantity: 0, value: 0 },
  );
const siteHolds = async () =>
  (await db('siteBalances').find().toArray()).reduce((sum, found) => sum + found.onHandQuantity, 0);
const projectCost = async () => (await app.services.costing.getProjectFigures(mine.id)).projectTotalCostCents;
const issueNow = (issue) => one('materialIssues', issue.id);
const figures = async (request) => {
  const line = await requestLine(request);
  return {
    reserved: line.reservedQuantity / 1000, sent: line.dispatchedQuantity / 1000, got: line.receivedQuantity / 1000,
    lost: line.lostQuantity / 1000, back: line.broughtBackQuantity / 1000, closed: line.closedQuantity / 1000,
  };
};
const requestStatus = async (request) => (await one('siteRequests', request.id)).status;
const planHeld = async () => (await one('materialPlans', plan.id)).lines[0].requestedQuantity / 1000;
const closeRequest = (request) => keyed('siteRequests', '/site-requests', request, 'close', users.PJ, { reason: 'Stopped' });
const hold = () => send('POST', `/projects/${mine.id}/change-status`, users.PJ, { status: 'ON_HOLD', reason: 'Wait' });
const closeSite = () => send('POST', `/sites/${site}/close`, users.PJ, { reason: 'Finished' });
const openSite = () => send('POST', `/sites/${site}/open-for-correction`, users.PJ, { reason: 'A mistake' });

// Everything that must stay the same when an action is refused or fails.
const everything = async () => {
  const names = ['stockBalances', 'reservations', 'stockMovements', 'materialCostBalances', 'costEntries', 'siteRequests',
    'materialPlans', 'siteBalances', 'siteReceipts', 'transitDiscrepancies', 'materialIssues'];
  const found = {};
  for (const name of names) {
    const records = await db(name).find().sort({ _id: 1 }).toArray();
    found[name] = records.map((record) => ({ ...record, updatedAt: undefined }));
  }
  return JSON.stringify(found);
};

describe('confirming a delivery', () => {
  it('counts what arrived: request, site stock and project cost, once', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    const before = (await position()).committedCents;
    const stock = await balance();
    const receipt = await confirmed(issue, '80', '0');
    expect(receipt.status).toBe('POSTED');
    expect((await issueNow(issue)).status).toBe('CONFIRMED');
    expect((await issueNow(issue)).lines[0]).toMatchObject({ receivedQuantity: 80_000, missingQuantity: 0 });
    expect(await figures(request)).toMatchObject({ sent: 80, got: 80 });
    expect(await requestStatus(request)).toBe('PARTLY_DELIVERED');
    expect(await siteHolds()).toBe(80_000);
    expect(await costs('SITE')).toEqual({ quantity: 80_000, value: 80 * UNIT });
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 0, value: 0 });
    expect(await projectCost()).toBe(80 * UNIT);
    // F071: what reached the site is cost, and no longer committed. Together they are the same.
    expect((await position()).committedCents).toBe(before - 80 * UNIT);
    expect(await balance()).toEqual(stock);
    expect(await audits('siteReceipt.confirm')).toBe(1);
    expect(await db('transitDiscrepancies').countDocuments()).toBe(0);
    const view = await must(200, 'GET', `/site-receipts/${receipt.id}`, users.SE);
    expect(view.number).toMatch(/^SRC-/);
    expect(view.lines[0]).toMatchObject({ sent: '80', accepted: '80', missing: '0' });
    expect((await must(200, 'GET', '/site-balances', users.SE))[0]).toMatchObject({ onSite: '80' });
  });

  it('leaves what is missing in transit, and splits the value so that the parts add up', async () => {
    const request = await request200();
    await arrives(70, 192_000);
    expect((await reserve(request, '70')).status).toBe(200);
    const issue = await dispatched(request, '150');
    const sent = (await costs('IN_TRANSIT')).value;
    await confirmed(issue, '143', '7');
    const kept = Math.round((sent * 7) / 150);
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 7000, value: kept });
    expect(await costs('SITE')).toEqual({ quantity: 143_000, value: sent - kept });
    expect(await projectCost()).toBe(sent - kept);
    const record = await discrepancy();
    expect(record).toMatchObject({ status: 'OPEN', missingQuantity: 7000, note: 'Not on the vehicle' });
    expect(record.number).toMatch(/^TD-\d{4}-\d{4}$/);
  });

  it('also records a delivery where nothing arrived', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    await confirmed(issue, '0', '80');
    expect(await requestStatus(request)).toBe('APPROVED');
    expect(await siteHolds()).toBe(0);
    expect(await projectCost()).toBe(0);
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 80_000, value: 80 * UNIT });
    expect((await issueNow(issue)).status).toBe('CONFIRMED');
  });

  it('finishes the request when everything has arrived', async () => {
    const request = await approvedSiteRequest('80');
    await confirmed(await dispatched(request, '80'), '80', '0');
    expect(await requestStatus(request)).toBe('DELIVERED');
  });

  it('refuses what does not add up, and changes nothing', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    const before = await everything();
    const wrong = async (lines, status, code, more) => {
      const answer = await confirm(issue, '80', '0', { lines, ...more });
      expect(answer.status, answer.text).toBe(status);
      if (code) expect(answer.error.code, answer.text).toBe(code);
    };
    const line = lineBody(issue, '80');
    await wrong([{ ...line, accepted: '79' }], 422);
    await wrong([{ ...line, accepted: '81' }], 422);
    await wrong([{ ...line, accepted: '75', missing: '5' }], 422);
    await wrong([{ ...line, accepted: '-1', missing: '81' }], 422);
    await wrong([], 422);
    await wrong([line, line], 422);
    await wrong([{ ...line, issueLineId: '9'.repeat(24) }], 422);
    await wrong([line], 422, undefined, { date: tomorrow() });
    await wrong([line], 422, undefined, { date: yesterday() });
    expect(await everything()).toBe(before);
    // Dispatched yesterday: yesterday is allowed (D161).
    const earlier = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await set('materialIssues', issue.id, { postedAt: earlier });
    expect((await confirm(issue, '80', '0', { date: businessDay(earlier) })).status).toBe(201);
    expect((await confirm(issue, '80', '0')).error.code).toBe('WRONG_STATUS');
  });

  it('takes only a dispatched issue', async () => {
    const request = await request200();
    const draft = await must(201, 'POST', '/material-issues', users.SK, {
      siteRequestId: request.id, vehicleNumber: 'WP 1', lines: [{ requestLineId: request.lines[0].id, quantity: '10' }],
    });
    expect((await confirm(draft, '10', '0')).error.code).toBe('WRONG_STATUS');
  });

  it('is only for the site engineer of that site, and read by those of its places', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    for (const who of ['SK', 'WM', 'PJ', 'PM', 'FM', 'AU', 'AD']) {
      expect((await confirm(issue, '80', '0', { as: users[who] })).status, who).toBe(403);
    }
    expect((await confirm(issue, '80', '0', { as: users.SE2 })).status).toBe(404);
    const receipt = await confirmed(issue, '75', '5');
    for (const who of ['SE2', 'PJ2', 'SKR', 'WMR']) {
      expect((await send('GET', `/site-receipts/${receipt.id}`, users[who])).status, who).toBe(404);
      expect((await send('GET', '/site-receipts', users[who])).data, who).toEqual([]);
      expect((await send('GET', '/transit-discrepancies', users[who])).data, who).toEqual([]);
    }
    for (const who of ['SE2', 'PJ2']) expect((await send('GET', '/site-balances', users[who])).data, who).toEqual([]);
    for (const who of ['SK', 'WM']) expect((await send('GET', '/site-balances', users[who])).status, who).toBe(403);
    for (const who of ['SK', 'WM', 'SE', 'PJ', 'AU']) {
      expect((await send('GET', '/site-receipts', users[who])).data, who).toHaveLength(1);
    }
    const record = await discrepancy();
    for (const who of ['SK', 'WM', 'SE', 'PJ', 'FM', 'AU']) {
      expect((await send('GET', `/transit-discrepancies/${record.id}`, users[who])).status, who).toBe(200);
    }
    expect((await send('GET', `/transit-discrepancies/${record.id}`, users.PO)).status).toBe(403);
  });

  it('confirms once when pressed twice, and once when two people confirm', async () => {
    const request = await request200();
    const first = await dispatched(request, '40');
    const key = newKey();
    const same = await Promise.all([confirm(first, '40', '0', { key }), confirm(first, '40', '0', { key })]);
    expect(statuses(same)).toEqual([201, 201]);
    expect(same[0].data).toEqual(same[1].data);
    const second = await dispatched(request, '40');
    const both = await Promise.all([confirm(second, '40', '0'), confirm(second, '40', '0', { as: users.SEPJ })]);
    expect(statuses(both)).toEqual([201, 409]);
    expect(await figures(request)).toMatchObject({ got: 80 });
    expect(await siteHolds()).toBe(80_000);
    expect(await projectCost()).toBe(80 * UNIT);
    expect(await db('siteReceipts').countDocuments()).toBe(2);
  });

  it.each(['at once', 'in the middle'])('and reversing the dispatch, %s: one wins', async (when) => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    let answers;
    if (when === 'at once') {
      answers = await Promise.all([confirm(issue, '80', '0'), reverseIssue(issue)]);
    } else {
      const meanwhile = during(SiteStockRecords.prototype, 'receive', () => true, () => reverseIssue(issue));
      answers = [await confirm(issue, '80', '0'), meanwhile.answer];
    }
    expect(answers.filter((answer) => answer.status < 300), answers.map((a) => a.text).join()).toHaveLength(1);
    const status = (await issueNow(issue)).status;
    expect(['CONFIRMED', 'REVERSED']).toContain(status);
    expect(await siteHolds()).toBe(status === 'CONFIRMED' ? 80_000 : 0);
    expect((await costs('IN_TRANSIT')).quantity).toBe(0);
    expect((await worth()).quantity).toBe((await balance()).onHand);
  });

  it.each(['at once', 'in the middle'])('and closing the site, %s: the site never closes with goods coming', async (when) => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    await done(closeRequest(request));
    let answers;
    if (when === 'at once') {
      answers = await Promise.all([confirm(issue, '80', '0'), closeSite()]);
    } else {
      const meanwhile = during(SiteStockRecords.prototype, 'receive', () => true, () => closeSite());
      answers = [await confirm(issue, '80', '0'), meanwhile.answer];
    }
    expect(answers[0].status, answers[0].text).toBe(201);
    expect(answers[1].status, answers[1].text).toBe(409);
    expect((await one('sites', site)).status).toBe('ACTIVE');
  });

  it('is allowed while the project is on hold', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    await done(hold());
    expect((await confirm(issue, '80', '0')).status).toBe(201);
  });

  it.each([
    [TransitRecords, 'confirmIssue'],
    [RequestRecords, 'addReceived'],
    [SiteStockRecords, 'receive'],
    [CostingService, 'record'],
    [AuditService, 'write'],
  ])('saves nothing when %s.%s fails', async (Service, method) => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    const before = await everything();
    vi.spyOn(Service.prototype, method).mockRejectedValue(new Error('boom'));
    expect((await confirm(issue, '75', '5')).status).toBe(500);
    vi.restoreAllMocks();
    expect(await everything()).toBe(before);
    expect((await confirm(issue, '75', '5')).status).toBe(201);
  });
});

describe('reversing a site receipt', () => {
  it('puts the goods on the way again, cancels what was missing, and can be confirmed again', async () => {
    const { request, issue, receipt, record } = await short();
    const committed = (await position()).committedCents;
    await done(undo(receipt));
    expect((await issueNow(issue)).status).toBe('DISPATCHED');
    expect((await issueNow(issue)).lines[0]).toMatchObject({ receivedQuantity: 0, missingQuantity: 0 });
    expect(await figures(request)).toMatchObject({ sent: 80, got: 0 });
    expect(await requestStatus(request)).toBe('APPROVED');
    expect(await siteHolds()).toBe(0);
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 80_000, value: 80 * UNIT });
    expect(await costs('SITE')).toEqual({ quantity: 0, value: 0 });
    expect(await projectCost()).toBe(0);
    expect((await position()).committedCents).toBe(committed + 75 * UNIT);
    expect((await one('transitDiscrepancies', record.id))).toMatchObject({ status: 'CANCELLED', cancelledReason: 'Wrong count' });
    expect((await findIt(record)).error.code).toBe('WRONG_STATUS');
    expect((await undo(receipt)).error.code).toBe('WRONG_STATUS');
    await confirmed(issue, '80', '0');
    expect(await projectCost()).toBe(80 * UNIT);
    expect(await audits('siteReceipt.reverse')).toBe(1);
  });

  it('lets the dispatch be reversed afterwards', async () => {
    const { request, issue, receipt } = await short();
    await done(undo(receipt));
    await done(reverseIssue(issue));
    expect(await balance()).toEqual({ onHand: 80_000, reserved: 80_000 });
    expect(await figures(request)).toMatchObject({ reserved: 80, sent: 0, got: 0 });
  });

  it('also when the goods were marked found (D163)', async () => {
    const { receipt, record } = await short();
    await done(findIt(record));
    await done(undo(receipt));
    expect((await one('transitDiscrepancies', record.id)).status).toBe('CANCELLED');
  });

  it.each([['the loss is authorized', lose], ['the goods are back in stock', async (record) => {
    await done(findIt(record));
    return takeBack(record);
  }]])('is refused once %s', async (_case, decide) => {
    const { receipt, record } = await short();
    await done(decide(record));
    const before = await everything();
    const refused = await undo(receipt);
    expect(refused.error.code, refused.text).toBe('HAS_DEPENDENT_RECORDS');
    expect(await everything()).toBe(before);
  });

  it('is refused when the site no longer holds the goods', async () => {
    const { receipt } = await short();
    await db('siteBalances').updateMany({}, { $set: { onHandQuantity: 74_000 } });
    const before = await everything();
    expect((await undo(receipt)).error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect(await everything()).toBe(before);
  });

  it('is for the project manager, never the person who confirmed', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    const receipt = await confirmed(issue, '80', '0', { as: users.SEPJ });
    for (const who of ['SE', 'WM', 'AU']) expect((await undo(receipt, users[who])).status, who).toBe(403);
    expect((await undo(receipt, users.PJ2)).status).toBe(404);
    expect((await undo(receipt, users.SEPJ)).error.code).toBe('SAME_PERSON');
    await done(undo(receipt));
  });

  it('works once when pressed twice, also with the same key', async () => {
    const { receipt } = await short();
    const key = newKey();
    const once = () => send('POST', `/site-receipts/${receipt.id}/reverse`, users.PJ, { version: 1, reason: 'x' }, { 'idempotency-key': key });
    const answers = await Promise.all([once(), once()]);
    expect(statuses(answers)).toEqual([200, 200]);
    expect(answers[0].data).toEqual(answers[1].data);
    expect(await audits('siteReceipt.reverse')).toBe(1);
    expect(await siteHolds()).toBe(0);
  });

  it.each([
    [TransitRecords, 'undoConfirm'],
    [SiteStockRecords, 'reverseReceipt'],
    [RequestRecords, 'removeReceived'],
    [CostingService, 'reverse'],
    [AuditService, 'write'],
  ])('saves nothing when %s.%s fails', async (Service, method) => {
    const { receipt } = await short();
    const before = await everything();
    vi.spyOn(Service.prototype, method).mockRejectedValue(new Error('boom'));
    expect((await undo(receipt)).status).toBe(500);
    vi.restoreAllMocks();
    expect(await everything()).toBe(before);
    await done(undo(receipt));
  });

  it('refuses to reverse the dispatch: confirmed, or missing without a decision', async () => {
    const whole = await request200();
    const complete = await dispatched(whole, '40');
    await confirmed(complete, '40', '0');
    expect((await reverseIssue(complete)).error.code).toBe('WRONG_STATUS');
    const issue = await dispatched(whole, '40');
    await confirmed(issue, '35', '5');
    expect((await reverseIssue(issue)).error.code).toBe('DISCREPANCY_OPEN');
    const record = await discrepancy();
    await done(findIt(record));
    expect((await reverseIssue(issue)).error.code).toBe('DISCREPANCY_OPEN');
    await done(lose(record));
    expect((await reverseIssue(issue)).error.code).toBe('WRONG_STATUS');
  });
});

describe('missing goods', () => {
  it('a loss is a company loss: never a project cost, and short again for the request', async () => {
    const { request, record } = await short();
    const committed = (await position()).committedCents;
    await done(lose(record));
    expect(await figures(request)).toMatchObject({ sent: 80, got: 75, lost: 5, closed: 0 });
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 0, value: 0 });
    expect(await projectCost()).toBe(75 * UNIT);
    expect((await position()).committedCents).toBe(committed);
    const entry = await db('costEntries').findOne({ type: 'TRANSIT_LOSS' });
    expect(entry).toMatchObject({ valueCents: 5 * UNIT, quantity: 5000 });
    expect(entry.projectId).toBeUndefined();
    expect((await lose(record)).error.code).toBe('WRONG_STATUS');
  });

  it('found goods come back at their value, and are reserved for the open request (D165)', async () => {
    const { request, record } = await short();
    expect((await takeBack(record)).error.code).toBe('WRONG_STATUS');
    await done(findIt(record));
    await done(takeBack(record));
    expect(await balance()).toEqual({ onHand: 5000, reserved: 5000 });
    expect(await worth()).toEqual({ quantity: 5000, value: 5 * UNIT });
    expect(await figures(request)).toMatchObject({ reserved: 5, got: 75, back: 5, lost: 0 });
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 0, value: 0 });
    expect(await db('stockMovements').countDocuments({ type: 'TRANSIT_RETURN', signedQuantity: 5000 })).toBe(1);
  });

  it.each(['lost', 'brought back'])('of a closed request, %s: given up and back to the plan (F089)', async (how) => {
    const { request, record } = await short();
    await done(closeRequest(request));
    expect(await figures(request)).toMatchObject({ closed: 120 });
    expect(await planHeld()).toBe(80);
    if (how === 'lost') {
      await done(lose(record));
      expect(await balance()).toEqual({ onHand: 0, reserved: 0 });
    } else {
      await done(findIt(record));
      await done(takeBack(record));
      expect(await balance()).toEqual({ onHand: 5000, reserved: 0 });
    }
    expect(await figures(request)).toMatchObject({ closed: 125, reserved: 0 });
    expect(await planHeld()).toBe(75);
    expect((await position()).committedCents).toBe(0);
    expect(await requestStatus(request)).toBe('CLOSED');
  });

  it('are decided by the finance manager, never by who dispatched, received or found them', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80', {}, users.FMWM);
    await confirmed(issue, '75', '5', { as: users.FMSE });
    const record = await discrepancy();
    for (const who of ['WM', 'SE', 'PJ', 'AU', 'SK']) expect((await lose(record, users[who])).status, who).toBe(403);
    expect((await lose(record, users.FMWM)).error.code).toBe('SAME_PERSON');
    expect((await lose(record, users.FMSE)).error.code).toBe('SAME_PERSON');
    for (const who of ['SK', 'SE', 'PJ', 'FM']) expect((await findIt(record, users[who])).status, who).toBe(403);
    expect((await findIt(record, users.WMR)).status).toBe(404);
    expect((await step(record, 'decide', users.FM, { decision: 'LOSS_AUTHORIZED', note: ' ' })).status).toBe(422);
    await done(lose(record));
  });

  it('cannot be decided by the warehouse manager who confirmed them found', async () => {
    const { record } = await short();
    await done(findIt(record, users.FMWM));
    expect((await lose(record, users.FMWM)).error.code).toBe('SAME_PERSON');
  });

  it('can be decided while the project is on hold and the warehouse inactive', async () => {
    const { record } = await short();
    await done(hold());
    await set('warehouses', central.id, { active: false });
    await done(findIt(record));
    await done(takeBack(record));
  });

  const statusOf = async (record) => (await one('transitDiscrepancies', record.id)).status;

  it('a loss authorized without a confirmation is open again when reversed (D167)', async () => {
    const { record } = await short();
    await done(lose(record, users.FM));
    await done(unlose(record, users.FMWM));
    expect(await statusOf(record)).toBe('OPEN');
    expect((await one('transitDiscrepancies', record.id)).foundBy).toBeUndefined();
    const before = await everything();
    expect((await takeBack(record)).error.code).toBe('WRONG_STATUS');
    expect(await everything()).toBe(before);
    // Only the warehouse can say that the goods are there.
    await done(findIt(record));
    await done(takeBack(record));
    expect((await balance()).onHand).toBe(5000);
  });

  it('a loss of found goods is found again when reversed, and keeps who found them', async () => {
    const { record } = await short();
    await done(findIt(record));
    const { foundBy } = await one('transitDiscrepancies', record.id);
    await done(lose(record));
    await done(unlose(record));
    expect(await statusOf(record)).toBe('FOUND');
    expect((await one('transitDiscrepancies', record.id)).foundBy).toEqual(foundBy);
    await done(takeBack(record));
  });

  it('never returns goods to stock that no warehouse manager confirmed', async () => {
    const { record } = await short();
    // As a record could be after an old reversal: found, but by nobody.
    await set('transitDiscrepancies', record.id, { status: 'FOUND' });
    const before = await everything();
    const refused = await takeBack(record);
    expect(refused.error.code, refused.text).toBe('WRONG_STATUS');
    expect(await everything()).toBe(before);
  });

  it('counts the days only while no decision was made', async () => {
    const { record } = await short();
    await db('transitDiscrepancies').updateOne(
      { _id: oid(record.id) },
      { $set: { createdAt: new Date(Date.now() - 3 * 86_400_000) } },
    );
    const days = async () => (await must(200, 'GET', `/transit-discrepancies/${record.id}`, users.WM)).daysOpen;
    expect(await days()).toBe(3);
    await done(findIt(record));
    expect(await days()).toBe(3);
    await done(lose(record));
    expect(await days()).toBeNull();
  });

  it('counts no days for a cancelled record', async () => {
    const { receipt, record } = await short();
    await done(undo(receipt));
    expect((await must(200, 'GET', `/transit-discrepancies/${record.id}`, users.WM)).daysOpen).toBeNull();
  });

  it('a reversed loss is on the way again, and can be decided again', async () => {
    const { request, record } = await short();
    expect((await unlose(record)).error.code).toBe('WRONG_STATUS');
    await done(lose(record, users.FMWM));
    expect((await unlose(record, users.FMWM)).error.code).toBe('SAME_PERSON');
    await done(unlose(record, users.FM));
    expect((await one('transitDiscrepancies', record.id)).status).toBe('OPEN');
    expect(await figures(request)).toMatchObject({ lost: 0 });
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 5000, value: 5 * UNIT });
    await done(lose(record));
    expect(await costs('IN_TRANSIT')).toEqual({ quantity: 0, value: 0 });
    expect(await db('costEntries').countDocuments({ type: 'TRANSIT_LOSS' })).toBe(2);
  });

  it('a loss is not reversed once the shortage was reserved again', async () => {
    const { request, record } = await short();
    await done(lose(record));
    await arrives(125);
    expect((await reserve(request, '125')).status).toBe(200);
    const before = await everything();
    expect((await unlose(record, users.FMSE)).error.code).toBe('EXCEEDS_REQUEST');
    expect(await everything()).toBe(before);
  });

  it('a loss of a closed request is reversed only while the plan has room', async () => {
    const { request, record } = await short();
    await done(closeRequest(request));
    await done(lose(record));
    await db('materialPlans').updateOne({ _id: oid(plan.id) }, { $set: { 'lines.0.plannedQuantity': 79_000 } });
    expect((await unlose(record)).error.code).toBe('EXCEEDS_REQUEST');
    await db('materialPlans').updateOne({ _id: oid(plan.id) }, { $set: { 'lines.0.plannedQuantity': 80_000 } });
    await done(unlose(record));
    expect(await planHeld()).toBe(80);
    expect(await figures(request)).toMatchObject({ closed: 120, lost: 0 });
  });

  it('one decision counts when two are made at once', async () => {
    const { record } = await short();
    await done(findIt(record));
    const answers = await Promise.all([lose(record), takeBack(record, users.FM)]);
    expect(statuses(answers)).toEqual([200, 409]);
    expect((await costs('IN_TRANSIT')).quantity).toBe(0);
  });

  it('a decision pressed twice with one key counts once', async () => {
    const { record } = await short();
    const key = newKey();
    const once = () => send('POST', `/transit-discrepancies/${record.id}/decide`, users.FM, { version: 1, decision: 'LOSS_AUTHORIZED', note: 'x' }, { 'idempotency-key': key });
    const answers = await Promise.all([once(), once()]);
    expect(statuses(answers)).toEqual([200, 200]);
    expect(answers[0].data).toEqual(answers[1].data);
    expect(await audits('transitDiscrepancy.authorizeLoss')).toBe(1);
  });

  it.each([
    ['confirm found', [[AuditService, 'write']], async () => {}, findIt],
    ['authorize a loss', [[RequestRecords, 'addLost'], [CostingService, 'record'], [AuditService, 'write']], async () => {}, lose],
    [
      'return to stock',
      [[RequestRecords, 'addBroughtBack'], [StockRecords, 'receive'], [StockRecords, 'reserve'], [RequestRecords, 'addReserved'], [CostingService, 'record'], [AuditService, 'write']],
      (record) => done(findIt(record)),
      takeBack,
    ],
    ['reverse a loss', [[RequestRecords, 'removeLost'], [CostingService, 'reverse'], [AuditService, 'write']], (record) => done(lose(record)), unlose],
  ])('saves nothing when a part of "%s" fails', async (_name, parts, prepare, act) => {
    const { record } = await short();
    await prepare(record);
    const before = await everything();
    for (const [Service, method] of parts) {
      vi.spyOn(Service.prototype, method).mockRejectedValue(new Error('boom'));
      expect((await act(record)).status, `${Service.name}.${method}`).toBe(500);
      vi.restoreAllMocks();
      expect(await everything(), `${Service.name}.${method}`).toBe(before);
    }
    await done(act(record));
  });
});

describe('a replacement', () => {
  const replace = (request, record, quantity, more = {}) =>
    send('POST', '/material-issues', users.SK, {
      siteRequestId: request.id,
      vehicleNumber: 'WP 2',
      replacesDiscrepancyId: record.id,
      lines: [{ requestLineId: request.lines[0].id, quantity }],
      ...more,
    });
  const lost = async () => {
    const made = await short();
    await done(lose(made.record));
    await arrives(20);
    expect((await reserve(made.request, '10')).status).toBe(200);
    return made;
  };
  const dispatch = (issue) => keyed('materialIssues', '/material-issues', issue, 'dispatch', users.WM);

  it('comes only after the decision', async () => {
    const { request, record } = await short();
    await arrives(20);
    expect((await reserve(request, '5')).status).toBe(200);
    expect((await replace(request, record, '5')).error.code).toBe('WRONG_STATUS');
    await done(findIt(record));
    expect((await replace(request, record, '5')).error.code).toBe('WRONG_STATUS');
    await done(takeBack(record));
    expect((await replace(request, record, '5')).status).toBe(201);
  });

  it('has one line, the same material, at most the missing quantity, once', async () => {
    const { request, record } = await lost();
    expect((await replace(request, record, '6')).status).toBe(422);
    const elsewhere = await request200();
    // Refused for the record named, before its lines are looked at.
    expect((await replace(elsewhere, record, '5')).error.fieldErrors[0].field).toBe('replacesDiscrepancyId');
    const made = await replace(request, record, '5');
    expect(made.status, made.text).toBe(201);
    expect((await replace(request, record, '5')).error.code).toBe('DUPLICATE_NUMBER');
    const tooMuch = await send('PATCH', `/material-issues/${made.data.id}`, users.SK, {
      version: 1, vehicleNumber: 'WP 3', lines: [{ requestLineId: request.lines[0].id, quantity: '6' }],
    });
    expect(tooMuch.status).toBe(422);
    await done(dispatch(made.data));
    expect((await replace(request, record, '5')).error.code).toBe('DUPLICATE_NUMBER');
    const view = await must(200, 'GET', `/material-issues/${made.data.id}`, users.SK);
    expect(view.replaces).toEqual({ id: record.id, number: record.number });
    // Only the replacement that arrives becomes project cost.
    await confirmed(view, '5', '0');
    expect(await projectCost()).toBe(80 * UNIT);
    expect(await figures(request)).toMatchObject({ sent: 85, got: 80, lost: 5 });
  });

  it('has one line only, of the request line that is missing', async () => {
    await arrives(20, 800_000, sand);
    const both = await must(201, 'POST', '/material-plans', users.SE, {
      siteId: site,
      lines: [cement, sand].map((material) => ({ phaseId: PHASE, materialId: material.id, quantity: '50', wasteLimit: '5' })),
    });
    await done(keyed('materialPlans', '/material-plans', both, 'submit', users.SE));
    await done(keyed('materialPlans', '/material-plans', both, 'approve', users.PJ));
    const made = await must(201, 'POST', '/site-requests', users.SE, {
      materialPlanId: both.id, warehouseId: central.id, priority: 'NORMAL', requiredDate: today(),
      lines: both.lines.map((line) => ({ planLineId: line.id, quantity: '10' })),
    });
    await done(keyed('siteRequests', '/site-requests', made, 'submit', users.SE));
    const { lines: asked } = await must(200, 'GET', `/site-requests/${made.id}`, users.PJ);
    // Sand was never bought, so the approval needs an estimate (D54).
    const estimates = [{ lineId: asked[1].id, price: '8000' }];
    await done(keyed('siteRequests', '/site-requests', made, 'approve', users.PJ, { estimates }));
    const request = await must(200, 'GET', `/site-requests/${made.id}`, users.PJ);
    await confirmed(await dispatched(request, '8'), '5', '3');
    const record = await discrepancy();
    await done(lose(record));
    const [first, second] = request.lines.map((line) => ({ requestLineId: line.id, quantity: '1' }));
    for (const lines of [[first, second], [second]]) {
      const refused = await replace(request, record, '1', { lines });
      expect(refused.status, refused.text).toBe(422);
      expect(refused.error.fieldErrors[0].field).toBe('lines');
    }
    expect((await replace(request, record, '1')).status).toBe(201);
  });

  it('can be made again after it is reversed, and then keeps the loss fixed', async () => {
    const { request, record } = await lost();
    const made = (await replace(request, record, '5')).data;
    await done(dispatch(made));
    expect((await unlose(record, users.FMSE)).error.code).toBe('HAS_DEPENDENT_RECORDS');
    await done(reverseIssue(made));
    expect((await replace(request, record, '5')).status).toBe(201);
  });

  it('a draft is checked again at dispatch', async () => {
    const { request, record } = await lost();
    const made = (await replace(request, record, '5')).data;
    // The 10 reserved bags are released by hand below the loss, so that it can be reversed.
    await db('siteRequests').updateOne({ _id: oid(request.id) }, { $set: { 'lines.0.reservedQuantity': 0 } });
    await done(unlose(record));
    await db('siteRequests').updateOne({ _id: oid(request.id) }, { $set: { 'lines.0.reservedQuantity': 10_000 } });
    expect((await dispatch(made)).error.code).toBe('WRONG_STATUS');
  });

  it('waits while the project is on hold', async () => {
    const { request, record } = await lost();
    const made = (await replace(request, record, '5')).data;
    await done(hold());
    expect((await dispatch(made)).error.code).toBe('WRONG_STATUS');
  });
});

describe('a correct dispatch while the project is on hold (D164)', () => {
  const corrected = async (quantity, more) => {
    const request = await request200();
    const wrong = await dispatched(request, '40');
    await done(reverseIssue(wrong));
    const right = await must(201, 'POST', '/material-issues', users.SK, {
      siteRequestId: request.id, vehicleNumber: 'WP 1', correctsId: wrong.id,
      lines: [{ requestLineId: request.lines[0].id, quantity }],
      ...more,
    });
    return { request, right };
  };
  const dispatch = (issue) => keyed('materialIssues', '/material-issues', issue, 'dispatch', users.WM);

  it('sends no more than the reversed one', async () => {
    const { request, right } = await corrected('41');
    await done(hold());
    const refused = await dispatch(right);
    expect(refused.error.code, refused.text).toBe('EXCEEDS_REQUEST');
    await must(200, 'PATCH', `/material-issues/${right.id}`, users.SK, {
      version: 1, vehicleNumber: 'WP 1', lines: [{ requestLineId: request.lines[0].id, quantity: '40' }],
    });
    await done(dispatch(right));
  });

  it('has no extra limit while the project is active', async () => {
    const { right } = await corrected('41');
    await done(dispatch(right));
  });
});

describe('closing a site', () => {
  it('is refused while it holds material (F058)', async () => {
    const request = await approvedSiteRequest('80');
    await confirmed(await dispatched(request, '80'), '80', '0');
    const refused = await closeSite();
    expect(refused.error.code, refused.text).toBe('HAS_DEPENDENT_RECORDS');
    expect(refused.error.message).toContain('Cement');
  });

  it('is refused while missing goods have no decision (F061), and keeps nothing open after', async () => {
    const request = await approvedSiteRequest('80');
    const receipt = await confirmed(await dispatched(request, '80'), '0', '80');
    await done(closeRequest(request));
    expect((await closeSite()).error.code).toBe('HAS_DEPENDENT_RECORDS');
    const record = await discrepancy();
    await done(findIt(record));
    expect((await closeSite()).error.code).toBe('HAS_DEPENDENT_RECORDS');
    await done(lose(record));
    expect((await closeSite()).status).toBe(200);

    // Nothing of a closed site is posted or reversed (D58); correcting is opened (D59).
    expect((await unlose(record)).error.code).toBe('WRONG_STATUS');
    expect((await undo(receipt)).error.code).toBe('WRONG_STATUS');
    expect((await openSite()).status).toBe(200);
    await done(unlose(record));
    expect((await closeSite()).error.code).toBe('HAS_DEPENDENT_RECORDS');
    await done(undo(receipt));
    const [issue] = await db('materialIssues').find().toArray();
    await confirmed(await must(200, 'GET', `/material-issues/${issue._id}`, users.SE), '0', '80');
    await done(lose(await discrepancy()));
    expect((await closeSite()).status).toBe(200);
  });

  it('can close once found goods are back in the warehouse', async () => {
    const request = await approvedSiteRequest('80');
    await confirmed(await dispatched(request, '80'), '0', '80');
    await done(closeRequest(request));
    const record = await discrepancy();
    await done(findIt(record));
    await done(takeBack(record));
    expect((await closeSite()).status).toBe(200);
  });

  it('takes no delivery on a closed site', async () => {
    const issue = await dispatched(await approvedSiteRequest('80'), '80');
    await set('sites', site, { status: 'CLOSED' });
    expect((await confirm(issue, '80', '0')).error.code).toBe('WRONG_STATUS');
  });

  it('refuses a reversal on a closed site', async () => {
    const request = await approvedSiteRequest('80');
    const receipt = await confirmed(await dispatched(request, '80'), '0', '80');
    await done(closeRequest(request));
    await set('sites', site, { status: 'CLOSED' });
    expect((await undo(receipt)).error.code).toBe('WRONG_STATUS');
    expect((await findIt(await discrepancy())).error.code).toBe('WRONG_STATUS');
  });
});

describe('money stays with finance, and access is checked again', () => {
  const COST = /cents|valueCents|unitPrice|averageCost|14250000|950000|190000|1900\.00/i;

  it('shows no cost: answers, history, errors, audit log or saved answers', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    const key = newKey();
    const texts = [
      (await confirm(issue, '75', '5', { key })).text,
      (await confirm(issue, '75', '5', { key })).text,
      (await confirm(issue, '75', '5')).text,
      (await send('GET', '/site-receipts', users.SE)).text,
    ];
    const record = await discrepancy();
    const receipt = (await db('siteReceipts').findOne()).id ?? String((await db('siteReceipts').findOne())._id);
    texts.push((await send('GET', `/site-receipts/${receipt}`, users.SE)).text);
    texts.push((await findIt(record)).text);
    texts.push((await lose(record)).text);
    texts.push((await send('GET', `/transit-discrepancies/${record.id}`, users.WM)).text);
    texts.push((await send('GET', '/transit-discrepancies', users.SE)).text);
    texts.push((await send('GET', '/site-balances', users.SE)).text);
    texts.push((await send('GET', `/material-issues/${issue.id}`, users.WM)).text);
    texts.push((await undo({ id: receipt })).text);
    texts.push((await unlose(record)).text);
    texts.push(JSON.stringify(await app.audits().find({ recordType: { $in: ['siteReceipt', 'transitDiscrepancy', 'materialIssue'] } }).toArray()));
    texts.push(JSON.stringify(await db('idempotencyKeys').find().toArray()));
    for (const name of ['siteReceipts', 'transitDiscrepancies', 'siteBalances', 'materialIssues']) {
      texts.push(JSON.stringify(await db(name).find().toArray()));
    }
    for (const text of texts) expect(text).not.toMatch(COST);
  });

  // The place is taken away after the first check, before the saved answer is given.
  const lostOnTheWay = async (user, field, repeat) => {
    const where = { _id: oid(user.user.id) };
    const before = (await db('users').findOne(where))[field];
    try {
      const run = IdempotencyService.prototype.run;
      vi.spyOn(IdempotencyService.prototype, 'run').mockImplementation(async function (...passed) {
        await db('users').updateOne(where, { $set: { [field]: [] } });
        return run.apply(this, passed);
      });
      const answer = await repeat();
      expect(answer.status, answer.text).toBe(404);
    } finally {
      vi.restoreAllMocks();
      await db('users').updateOne(where, { $set: { [field]: before } });
    }
  };

  it('gives no saved answer to somebody who lost the place (D115)', async () => {
    const request = await request200();
    const issue = await dispatched(request, '80');
    const [confirmKey, loseKey, undoKey] = [newKey(), newKey(), newKey()];
    const receipt = await confirmed(issue, '75', '5', { key: confirmKey });
    await lostOnTheWay(users.SE, 'siteIds', () => confirm(issue, '75', '5', { key: confirmKey }));
    const record = await discrepancy();
    await done(findIt(record));
    const again = () => send('POST', `/transit-discrepancies/${record.id}/confirm-found`, users.WM, { version: 1, note: 'Still on the vehicle' }, { 'idempotency-key': loseKey });
    await done(undo(receipt, users.PJ, undoKey));
    await lostOnTheWay(users.PJ, 'projectIds', () =>
      send('POST', `/site-receipts/${receipt.id}/reverse`, users.PJ, { version: 1, reason: 'Wrong count' }, { 'idempotency-key': undoKey }),
    );
    await confirmed(issue, '75', '5');
    const next = await discrepancy();
    const key = newKey();
    const found = () => send('POST', `/transit-discrepancies/${next.id}/confirm-found`, users.WM, { version: 1, note: 'x' }, { 'idempotency-key': key });
    await done(found());
    await lostOnTheWay(users.WM, 'warehouseIds', found);
    expect((await again()).status).toBe(409);
  });
});

describe('goods of an order at the site (F071)', () => {
  it('end as cost, and nothing is left committed', async () => {
    const { request, order } = await siteOrder();
    await receive(order, '120');
    const issue = await dispatched(request, '200');
    await confirmed(issue, '200', '0');
    const { committedCents, usedCents } = await position();
    const cost = await projectCost();
    expect(cost).toBe((await costs('SITE')).value);
    // The delivery charge is still to be billed; no material is committed any more.
    expect(committedCents).toBe(150_000);
    expect(usedCents).toBe(cost + 150_000);
    expect(await requestStatus(request)).toBe('DELIVERED');
  });
});
