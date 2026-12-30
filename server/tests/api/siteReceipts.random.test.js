// Random mixes of reserving, dispatching, confirming with and without missing goods,
// deciding, replacing, reversing and closing, over two requests that share stock and two
// materials, with fixed seeds, through the real routes. After every step stock, site stock,
// transit, requests, cost and budget must agree. A step may be refused; it may never fail
// with a server error. Needs Docker.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  app, balance, cement, central, db, freshSupply, keyed, mine, must, one, oid, PHASE, position, sand, send, site,
  startSupply, step, users, version, LATER,
} from '../setup/supply.js';

beforeAll(startSupply, 300_000);
afterAll(() => app.stop());

const PRICE = { cement: 190_000, sand: 800_000 };
let both;

// Goods arrive in the warehouse as free stock, at a fixed price.
async function stock(material, quantity, unitCostCents) {
  const source = {
    sourceType: 'OPENING_STOCK', sourceId: new mongoose.Types.ObjectId(), sourceLineId: new mongoose.Types.ObjectId(),
    materialId: material.id, quantity: quantity * 1000,
  };
  await app.connection.transaction(async (session) => {
    // As a receipt movement: a material has one opening stock only.
    const arrival = { ...source, sourceType: 'GRN', warehouseId: central.id, userId: users.WM.user.id };
    await app.services.stockRecords.receive(arrival, session);
    await app.services.costing.record(
      {
        ...source, type: 'OPENING_STOCK', from: { type: 'OPENING', id: central.id },
        to: { type: 'WAREHOUSE', id: central.id }, unitCostCents,
      },
      session,
    );
  });
}

beforeEach(async () => {
  await freshSupply();
  // A plan with both materials; the plan of freshSupply has cement only and is not used.
  await db('materialPlans').deleteMany({});
  both = await must(201, 'POST', '/material-plans', users.SE, {
    siteId: site,
    lines: [cement, sand].map((material) => ({ phaseId: PHASE, materialId: material.id, quantity: '600', wasteLimit: '5' })),
  });
  await step('materialPlans', '/material-plans', both, 'submit', users.SE);
  await step('materialPlans', '/material-plans', both, 'approve', users.PJ);
  await stock(cement, 70, PRICE.cement);
  await stock(sand, 120, PRICE.sand);
});

const approvedRequest = async () => {
  const made = await must(201, 'POST', '/site-requests', users.SE, {
    materialPlanId: both.id, warehouseId: central.id, priority: 'NORMAL', requiredDate: LATER,
    lines: both.lines.map((line) => ({ planLineId: line.id, quantity: '100' })),
  });
  await step('siteRequests', '/site-requests', made, 'submit', users.SE);
  await step('siteRequests', '/site-requests', made, 'approve', users.PJ);
  return must(200, 'GET', `/site-requests/${made.id}`, users.PJ);
};

// A small fixed-seed generator, so that a failure can be repeated.
const generator = (seed) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};

// nothingArrives: every delivery is wholly missing, so the site holds nothing and can close.
async function run(seed, steps, done, { nothingArrives = false } = {}) {
  const next = generator(seed);
  const upTo = (most) => 1 + Math.floor(next() * most);
  const any = (list) => list[Math.floor(next() * list.length)];
  const requests = [await approvedRequest(), await approvedRequest()];
  const issues = [];
  const log = [];
  let keys = 0;

  const all = async (name, filter = {}) => db(name).find(filter).sort({ _id: 1 }).toArray();
  const act = (collection, path, record, action, as, more) => keyed(collection, path, record, action, as, more);
  const record = async (status) => {
    const found = await all('transitDiscrepancies', { status: { $in: status } });
    return found.length === 0 ? null : { ...any(found), id: undefined };
  };
  const named = (found) => ({ id: String(found._id) });
  const discrepancyStep = async (statusList, action, as, more) => {
    const found = await record(statusList);
    if (!found) return 'nothing';
    return (await act('transitDiscrepancies', '/transit-discrepancies', named(found), action, as, more)).status;
  };

  const actions = {
    async reserve() {
      const request = any(requests);
      const line = any(request.lines);
      const answer = await send(
        'POST', '/reservations', users.WM,
        { siteRequestLineId: line.id, quantity: String(upTo(60)), version: await version('siteRequests', request.id) },
        { 'idempotency-key': `random-${seed}-${(keys += 1)}-abcdefgh` },
      );
      return answer.status;
    },
    async dispatch() {
      const request = any(requests);
      const found = await one('siteRequests', request.id);
      const lines = found.lines
        .filter((line) => line.reservedQuantity >= 1000)
        .map((line) => ({ requestLineId: String(line._id), quantity: String(upTo(Math.floor(line.reservedQuantity / 1000))) }));
      if (lines.length === 0) return 'nothing';
      const answer = await send('POST', '/material-issues', users.SK, { siteRequestId: request.id, vehicleNumber: 'WP 1', lines });
      if (answer.status !== 201) return answer.status;
      issues.push(answer.data);
      return (await act('materialIssues', '/material-issues', answer.data, 'dispatch', users.WM)).status;
    },
    async reverseIssue() {
      const sent = await all('materialIssues', { status: 'DISPATCHED' });
      if (sent.length === 0) return 'nothing';
      return (await act('materialIssues', '/material-issues', named(any(sent)), 'reverse', users.WM2, { reason: 'Wrong' })).status;
    },
    async confirm() {
      const sent = await all('materialIssues', { status: 'DISPATCHED' });
      if (sent.length === 0) return 'nothing';
      const issue = any(sent);
      const lines = issue.lines.map((line) => {
        const whole = line.dispatchedQuantity / 1000;
        const missing = nothingArrives ? whole : next() < 0.5 ? 0 : upTo(whole);
        return {
          issueLineId: String(line._id), accepted: String(whole - missing), missing: String(missing),
          ...(missing > 0 ? { reason: 'Short' } : {}),
        };
      });
      const answer = await send(
        'POST', '/site-receipts', users.SE,
        { materialIssueId: String(issue._id), receivedDate: new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10), lines },
        { 'idempotency-key': `random-${seed}-${(keys += 1)}-abcdefgh` },
      );
      if (answer.status === 201 && lines.some((line) => line.missing !== '0')) done.add('confirmShort');
      return answer.status === 201 ? 200 : answer.status;
    },
    async reverseReceipt() {
      const posted = await all('siteReceipts', { status: 'POSTED' });
      if (posted.length === 0) return 'nothing';
      return (await act('siteReceipts', '/site-receipts', named(any(posted)), 'reverse', users.PJ, { reason: 'Wrong' })).status;
    },
    findIt: () => discrepancyStep(['OPEN'], 'confirm-found', users.WM, { note: 'Found' }),
    lose: () => discrepancyStep(['OPEN', 'FOUND'], 'decide', users.FM, { decision: 'LOSS_AUTHORIZED', note: 'Lost' }),
    takeBack: () => discrepancyStep(['FOUND'], 'decide', users.FM, { decision: 'RETURNED_TO_STOCK', note: 'Back' }),
    async unlose() {
      const found = await record(['LOSS_AUTHORIZED']);
      if (!found) return 'nothing';
      // A second finance manager: not the one who decided (D52).
      return (await act('transitDiscrepancies', '/transit-discrepancies', named(found), 'reverse', users.PMFM, { reason: 'Found' })).status;
    },
    async replace() {
      const found = await record(['LOSS_AUTHORIZED', 'RETURNED_TO_STOCK']);
      if (!found) return 'nothing';
      const request = await one('siteRequests', String(found.siteRequestId));
      const line = request.lines.find((entry) => String(entry._id) === String(found.requestLineId));
      const most = Math.floor(Math.min(line.reservedQuantity, found.missingQuantity) / 1000);
      if (most < 1) return 'nothing';
      const answer = await send('POST', '/material-issues', users.SK, {
        siteRequestId: String(found.siteRequestId), vehicleNumber: 'WP 2', replacesDiscrepancyId: String(found._id),
        lines: [{ requestLineId: String(found.requestLineId), quantity: String(upTo(most)) }],
      });
      if (answer.status !== 201) return answer.status;
      issues.push(answer.data);
      return (await act('materialIssues', '/material-issues', answer.data, 'dispatch', users.WM)).status;
    },
    async closeRequest() {
      if (log.length < steps * (nothingArrives ? 0.3 : 0.5)) return 'nothing';
      return (await act('siteRequests', '/site-requests', any(requests), 'close', users.PJ, { reason: 'Stop' })).status;
    },
    async closeSite() {
      const answer = await send('POST', `/sites/${site}/close`, users.PJ, { reason: 'Finished' });
      if (answer.status === 200) {
        // Opened again, so that the run goes on; D59 allows the corrections.
        expect((await send('POST', `/sites/${site}/open-for-correction`, users.PJ, { reason: 'Check' })).status).toBe(200);
      }
      return answer.status;
    },
  };

  async function agree() {
    const why = `seed ${seed} after ${log.join(', ')}`;
    const lines = (await all('siteRequests')).flatMap((request) =>
      request.lines.map((line) => ({ ...line, requestId: request._id, status: request.status })),
    );
    const issued = await all('materialIssues', { status: 'DISPATCHED' });
    const missing = await all('transitDiscrepancies', { status: { $in: ['OPEN', 'FOUND'] } });
    // Nothing enters stock that no warehouse manager confirmed (D167).
    for (const record of await all('transitDiscrepancies', { status: { $in: ['FOUND', 'RETURNED_TO_STOCK'] } })) {
      expect(record.foundBy, why).toBeTruthy();
    }
    const receipts = await all('siteReceipts', { status: 'POSTED' });
    const balances = await all('materialCostBalances');
    const siteBalances = await all('siteBalances');
    const sum = (list, of) => list.reduce((total, entry) => total + of(entry), 0);

    for (const material of [cement, sand]) {
      const own = (entry) => String(entry.materialId) === material.id;
      const stock = await balance(material);
      const held = await db('stockBalances').findOne({ warehouseId: oid(central.id), materialId: oid(material.id) });
      const reservations = await all('reservations', { stockBalanceId: held._id });
      const at = (place) => balances.filter((entry) => own(entry) && entry.locationType === place);
      const here = lines.filter(own);

      // Stock and reservations.
      expect(stock.onHand, why).toBeGreaterThanOrEqual(stock.reserved);
      expect(sum(reservations, (entry) => entry.quantity), why).toBe(stock.reserved);
      expect(sum(here, (line) => line.reservedQuantity), why).toBe(stock.reserved);
      // Warehouse, transit and site, against the documents.
      expect(sum(at('WAREHOUSE'), (e) => e.quantity), why).toBe(stock.onHand);
      const onTheWay =
        sum(issued.flatMap((issue) => issue.lines).filter(own), (line) => line.dispatchedQuantity)
        + sum(missing.filter(own), (entry) => entry.missingQuantity);
      expect(sum(at('IN_TRANSIT'), (e) => e.quantity), why).toBe(onTheWay);
      expect(sum(here, (l) => l.dispatchedQuantity - l.receivedQuantity - l.lostQuantity - l.broughtBackQuantity), why)
        .toBe(onTheWay);
      const accepted = sum(receipts.flatMap((receipt) => receipt.lines).filter(own), (line) => line.acceptedQuantity);
      expect(sum(siteBalances.filter(own), (e) => e.onHandQuantity), why).toBe(accepted);
      expect(sum(at('SITE'), (e) => e.quantity), why).toBe(accepted);
      expect(sum(here, (line) => line.receivedQuantity), why).toBe(accepted);
    }
    for (const line of lines) {
      const sent = line.dispatchedQuantity - line.lostQuantity - line.broughtBackQuantity;
      expect(line.closedQuantity + sent + line.reservedQuantity + line.requisitionedQuantity, why)
        .toBeLessThanOrEqual(line.requestedQuantity);
      if (line.status === 'CLOSED') expect(line.closedQuantity + sent, why).toBe(line.requestedQuantity);
    }
    // The plan holds what the requests may still bring.
    const planned = await db('materialPlans').findOne({ _id: oid(both.id) });
    for (const planLine of planned.lines) {
      const mineOnly = lines.filter((line) => String(line.planLineId) === String(planLine._id));
      expect(planLine.requestedQuantity, why).toBe(sum(mineOnly, (l) => l.requestedQuantity - l.closedQuantity));
    }
    // Value: nothing is made or lost. What entered from outside is in a place or a loss.
    const entries = await all('costEntries');
    const value = (test) => sum(entries.filter(test), (entry) => entry.valueCents);
    const net = value((e) => e.from.type === 'OPENING') - value((e) => e.to.type === 'OPENING')
      - value((e) => e.to.type === 'COMPANY_LOSS') + value((e) => e.from.type === 'COMPANY_LOSS');
    expect(sum(balances, (entry) => entry.valueCents), why).toBe(net);
    for (const entry of balances) {
      expect(entry.quantity >= 0 && entry.valueCents >= 0, why).toBe(true);
      if (entry.quantity === 0) expect(entry.valueCents, why).toBe(0);
    }
    // Project cost is what the sites hold; committed is what is still to arrive.
    const atSite = sum(balances.filter((entry) => entry.locationType === 'SITE'), (entry) => entry.valueCents);
    expect((await app.services.costing.getProjectFigures(mine.id)).projectTotalCostCents, why).toBe(atSite);
    const expected = sum(lines, (line) => {
      const open =
        line.status === 'CLOSED'
          ? line.dispatchedQuantity - line.lostQuantity - line.broughtBackQuantity - line.receivedQuantity
          : line.requestedQuantity - line.closedQuantity - line.receivedQuantity;
      return (open * line.expectedUnitPriceCents) / 1000;
    });
    expect((await position()).committedCents, why).toBe(expected);
  }

  const names = Object.keys(actions);
  const often = ['reserve', 'dispatch', 'confirm', 'findIt', 'lose', 'takeBack', 'replace'];
  if (nothingArrives) often.push('closeRequest', 'closeSite');
  for (let index = 0; index < steps; index += 1) {
    const name = next() < 0.65 ? any(often) : any(names);
    const result = await actions[name]();
    log.push(`${name} ${result}`);
    expect(typeof result === 'number' ? result : 0, `seed ${seed}: ${log.join(', ')}`).toBeLessThan(500);
    if (result === 200) done.add(name);
    await agree();
  }
}

// Every kind of step, and each must succeed somewhere in the runs.
const EVERY = [
  'reserve', 'dispatch', 'reverseIssue', 'confirm', 'confirmShort', 'reverseReceipt', 'findIt', 'lose', 'takeBack',
  'unlose', 'replace', 'closeRequest', 'closeSite',
];

describe('random sequences of steps', () => {
  const done = new Set();
  it.each([7, 21, 1234, 99, 2026])('keep everything in agreement, seed %i', async (seed) => {
    await run(seed, 90, done);
  }, 600_000);

  it.each([5, 77, 314])('also when nothing ever arrives, and the site closes, seed %i', async (seed) => {
    await run(seed, 90, done, { nothingArrives: true });
  }, 600_000);

  it('where every kind of step really happened', () => {
    expect(EVERY.filter((name) => !done.has(name))).toEqual([]);
  });
});
