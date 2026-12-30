// Random mixes of receiving, reserving, sending, reversing, closing short, cancelling,
// buying again and closing the request, with fixed seeds, through the real routes. After
// every step stock, reservations, request, claims, orders, cost and budget must agree.
// A step may be refused; it may never fail with a server error. Needs Docker.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  app, approvedSiteRequest, balance, central, db, draft, freshSupply, issued, keyed, mine, must, one, oid,
  position, refill, send, selected, startSupply, typed, users, version, worth,
} from '../setup/supply.js';

beforeAll(startSupply, 300_000);
afterAll(() => app.stop());
beforeEach(freshSupply);

const LATER = '2030-01-31';

// A small fixed-seed generator, so that a failure can be repeated.
const generator = (seed) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};

async function run(seed, steps) {
  const next = generator(seed);
  const upTo = (most) => 1 + Math.floor(next() * most);
  const any = (list) => list[Math.floor(next() * list.length)];
  const request = await approvedSiteRequest('200');
  const requestLineId = request.lines[0].id;
  const orders = [];
  const receipts = [];
  const issues = [];
  const done = new Set();
  const log = [];

  const line = async () => (await one('siteRequests', request.id)).lines[0];
  const step = (collection, path, record, action, as, more) => keyed(collection, path, record, action, as, more);

  const actions = {
    // Buy what is still short: requisition, quotation and an issued order.
    async buy() {
      const found = await line();
      const short = Math.floor(
        (found.requestedQuantity - found.closedQuantity - found.dispatchedQuantity - found.reservedQuantity
          - found.requisitionedQuantity) / 1000,
      );
      if (short <= 0 || (await one('siteRequests', request.id)).status !== 'APPROVED') return 'nothing';
      const requisition = await must(201, 'POST', '/requisitions', users.PO, {
        sourceType: 'SITE_REQUEST', siteRequestId: request.id, requiredDate: LATER,
        lines: [{ siteRequestLineId: requestLineId, quantity: String(upTo(short)) }],
      });
      await step('requisitions', '/requisitions', requisition, 'submit', users.PO);
      await step('requisitions', '/requisitions', requisition, 'approve', users.PM);
      const whole = await must(200, 'GET', `/requisitions/${requisition.id}`, users.PM);
      orders.push(await issued(await selected(whole)));
      return 'ordered';
    },
    // Goods for the warehouse: they arrive as free stock.
    async buyFree() {
      orders.push(await issued((await refill()).quotation));
      return 'ordered';
    },
    async receive() {
      if (orders.length === 0) return 'nothing';
      const order = any(orders);
      const found = await one('purchaseOrders', order.id);
      const open = found.lines[0].orderedQuantity - found.lines[0].acceptedQuantity - found.lines[0].closedQuantity;
      if (!['ISSUED', 'PARTLY_RECEIVED'].includes(found.status) || open <= 0) return 'nothing';
      const receipt = await draft(order, [typed(order.lines[0], String(upTo(open / 1000)))]);
      receipts.push(receipt);
      return (await keyed('goodsReceipts', '/goods-receipts', receipt, 'post', users.WM)).status;
    },
    async reverseReceipt() {
      if (receipts.length === 0) return 'nothing';
      return (await step('goodsReceipts', '/goods-receipts', any(receipts), 'reverse', users.WM2, { reason: 'Wrong' })).status;
    },
    async reserve() {
      return (
        await send(
          'POST', '/reservations', users.WM,
          { siteRequestLineId: requestLineId, quantity: String(upTo(60)), version: await version('siteRequests', request.id) },
          { 'idempotency-key': `random-${seed}-${log.length}-abcdefgh` },
        )
      ).status;
    },
    async dispatch() {
      const reserved = Math.floor((await line()).reservedQuantity / 1000);
      if (reserved <= 0) return 'nothing';
      const answer = await send('POST', '/material-issues', users.SK, {
        siteRequestId: request.id, vehicleNumber: 'WP 1', lines: [{ requestLineId, quantity: String(upTo(reserved)) }],
      });
      if (answer.status !== 201) return answer.status;
      issues.push(answer.data);
      return (await step('materialIssues', '/material-issues', answer.data, 'dispatch', users.WM)).status;
    },
    async reverseIssue() {
      if (issues.length === 0) return 'nothing';
      return (await step('materialIssues', '/material-issues', any(issues), 'reverse', users.WM2, { reason: 'Wrong' })).status;
    },
    async closeShort() {
      if (orders.length === 0) return 'nothing';
      const order = any(orders);
      const lineIds = order.lines.map((entry) => entry.id);
      return (await step('purchaseOrders', '/purchase-orders', order, 'close-short', users.PM, { reason: 'Why', lineIds })).status;
    },
    async cancelOrder() {
      if (orders.length === 0) return 'nothing';
      return (await step('purchaseOrders', '/purchase-orders', any(orders), 'cancel', users.PM, { reason: 'Why' })).status;
    },
    async closeRequest() {
      if (log.length < steps * 0.6) return 'nothing';
      return (await step('siteRequests', '/site-requests', request, 'close', users.PJ, { reason: 'Stop' })).status;
    },
  };

  async function agree(after) {
    const why = `seed ${seed} after ${log.join(', ')}`;
    const stock = await balance();
    const found = await line();
    const status = (await one('siteRequests', request.id)).status;
    const reservations = await db('reservations').find({ siteRequestId: oid(request.id) }).toArray();
    const costs = await db('materialCostBalances').find({ materialId: (await db('materialCostBalances').findOne({ locationId: oid(central.id) })).materialId }).toArray();
    const inTransit = costs.filter((entry) => entry.locationType === 'IN_TRANSIT');
    const sum = (list, of) => list.reduce((total, entry) => total + of(entry), 0);

    // Stock and reservations.
    expect(stock.onHand, why).toBeGreaterThanOrEqual(stock.reserved);
    expect(sum(reservations, (entry) => entry.quantity), why).toBe(found.reservedQuantity);
    expect(stock.reserved, why).toBe(found.reservedQuantity);
    // Request: never over-allocated, and claims add up.
    expect(found.reservedQuantity + found.requisitionedQuantity + found.dispatchedQuantity, why)
      .toBeLessThanOrEqual(status === 'CLOSED' ? 200_000 : 200_000 - found.closedQuantity);
    const requisitions = await db('requisitions').find({ 'lines.siteRequestLineId': oid(requestLineId) }).toArray();
    expect(sum(requisitions, (entry) => entry.lines[0].claimedQuantity), why).toBe(found.requisitionedQuantity);
    // Orders: nothing received beyond what was ordered.
    for (const entry of await db('purchaseOrders').find().toArray()) {
      for (const each of entry.lines) {
        expect(each.acceptedQuantity + each.closedQuantity, why).toBeLessThanOrEqual(each.orderedQuantity);
      }
    }
    // Cost: the warehouse and the goods on the way, to the cent.
    expect((await worth()).quantity, why).toBe(stock.onHand);
    expect(sum(inTransit, (entry) => entry.quantity), why).toBe(found.dispatchedQuantity);
    const entries = await db('costEntries').find({ materialId: costs[0].materialId }).toArray();
    const outside = (place) => ['SUPPLIER', 'OPENING'].includes(place.type);
    const net = sum(entries.filter((e) => outside(e.from)), (e) => e.valueCents)
      - sum(entries.filter((e) => outside(e.to)), (e) => e.valueCents);
    expect(sum(costs, (entry) => entry.valueCents), why).toBe(net);
    for (const entry of costs) expect(entry.quantity > 0 || entry.valueCents === 0, why).toBe(true);
    // Budget: no project cost yet; sending and reserving change no commitment.
    expect((await app.services.costing.getProjectFigures(mine.id)).projectTotalCostCents, why).toBe(0);
    const { committedCents } = await position();
    expect(committedCents, why).toBeGreaterThanOrEqual(0);
    if (['reserve', 'dispatch'].includes(after.name) || after.name === 'reverseIssue') {
      expect(committedCents, why).toBe(after.committed);
    }
  }

  const names = Object.keys(actions);
  for (let index = 0; index < steps; index += 1) {
    // Sending and receiving come up more often than closing.
    const name = next() < 0.5 ? any(['receive', 'dispatch', 'reserve', 'buy']) : any(names);
    const committed = (await position()).committedCents;
    const result = await actions[name]();
    log.push(`${name} ${result}`);
    expect(typeof result === 'number' ? result : 0, `seed ${seed}: ${log.join(', ')}`).toBeLessThan(500);
    if (result === 200 || result === 'ordered') done.add(name);
    await agree({ name, committed });
  }
  return done;
}

describe('random sequences of steps', () => {
  it.each([7, 21, 1234])('keep everything in agreement, seed %i', async (seed) => {
    const done = await run(seed, 40);
    // The mix really happened.
    expect(done.size).toBeGreaterThanOrEqual(5);
  }, 240_000);
});
