// Contract of CostingService: the fake and the real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { CostingService } from '../../src/modules/finance/index.js';
import { FakeCostingService } from '../fakes/finance/FakeCostingService.js';
import { FakeOrderRecords } from '../fakes/procurement/FakeOrderRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';


// The order line M4 reads the price from: LKR 1,920.00.
const orders = {
  orders: [{ orderId: 'o1', status: 'ISSUED' }],
  lines: [{ orderLineId: 'ol1', orderId: 'o1', materialId: 'm1', netUnitPriceCents: 192_000 }],
};
const implementations = [
  ['fake', () => asFake(new FakeCostingService({ orderRecords: new FakeOrderRecords(orders) }))],
];

const place = (type, id) => ({ type, id });
const event = (type, sourceType, from, to, more) => ({
  type, sourceType, sourceId: 'd1', sourceLineId: 'l1', materialId: 'm1', quantity: 120_000, from, to, ...more,
});
const receipt = event('GOODS_RECEIPT', 'GRN', place('SUPPLIER', 's1'), place('WAREHOUSE', 'w1'), { orderLineId: 'ol1' });
const sent = event('ISSUE_SENT', 'ISS', place('WAREHOUSE', 'w1'), place('IN_TRANSIT', 'il1'));
const arrived = event('SITE_RECEIPT', 'SRC', place('IN_TRANSIT', 'il1'), place('SITE', 'site1'), {
  projectId: 'p1', accepted: 119_000, missing: 1000,
});

describe.each(implementations)('CostingService (%s)', (_name, make) => {
  const given = () => {
    const made = make();
    const record = (...events) =>
      events.reduce(
        (before, next) => before.then(() => made.write((session) => made.service.record(next, session))),
        Promise.resolve(),
      );
    return { ...made, record };
  };

  it('charges the project once, when the site confirms, with what arrived', async () => {
    const { record, service } = given();
    expect(await service.getExpectedPrice('m1')).toBeNull();
    await record(receipt, sent);
    expect((await service.getProjectFigures('p1')).projectTotalCostCents).toBe(0);
    expect(await record(arrived)).toEqual({ costEntryId: expect.any(String) });
    expect(await service.getProjectFigures('p1')).toMatchObject({
      allocatedMaterialCostCents: 119 * 192_000,
      netMaterialCostCents: 119 * 192_000,
      projectTotalCostCents: 119 * 192_000,
      materialExpenseCents: 0,
    });
    expect(await service.getExpectedPrice('m1')).toEqual({ unitPriceCents: 192_000 });
  });

  it('takes the typed unit cost for opening stock only (D83)', async () => {
    const opening = event('OPENING_STOCK', 'OPENING', place('OPENING', 'w1'), place('WAREHOUSE', 'w1'), {
      unitCostCents: 100_000,
    });
    const { record, service } = given();
    await record(opening, sent, arrived);
    expect((await service.getProjectFigures('p1')).projectTotalCostCents).toBe(119 * 100_000);
    const { unitCostCents, ...without } = opening;
    void unitCostCents;
    await expect(given().record(without)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it.each([
    ['a unit cost on a goods receipt', { ...receipt, unitCostCents: 1 }],
    ['a price', { ...receipt, netUnitPriceCents: 1 }],
    ['a value', { ...sent, valueCents: 1 }],
    ['an unknown type', { ...sent, type: 'SOMETHING' }],
  ])('refuses %s', async (_case, bad) => {
    await expect(given().record(bad)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('costs one source line once, and never moves more than is there', async () => {
    const { record } = given();
    await record(receipt);
    await expect(record(receipt)).rejects.toMatchObject({ code: 'DUPLICATE_NUMBER' });
    await expect(record({ ...sent, quantity: 121_000 })).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
  });

  it('record refuses to write without a session', async () => {
    const { service } = given();
    await refusesWithoutSession((session) => service.record(receipt, session));
  });
});

// The real service costs opening stock and goods receipts, so these run on both.
const [SOURCE, LINE, MATERIAL, WAREHOUSE, PROJECT] = ['1', '2', '3', '4', '5'].map((digit) => digit.repeat(24));
const database = contractDatabase();
let number = 0;
const both = [
  ['fake', async () => asFake(new FakeCostingService({ orderRecords: new FakeOrderRecords(orders) }))],
  [
    'real',
    async () => {
      for (const name of ['costEntries', 'materialCostBalances']) {
        await database.connection.db.collection(name).deleteMany({});
      }
      const numbers = { nextEntry: async () => (number += 1) };
      const service = new CostingService({ connection: database.connection, numbers });
      // As the app does at start: indexes are made before the first transaction.
      await service.prepare();
      return database.real(service);
    },
  ],
];

describe.each(both)('CostingService, what is built (%s)', (_name, make) => {
  it('sends at the average cost, and the last units take all the value', async () => {
    const { service, write } = await make();
    const to = (id) => place('IN_TRANSIT', id);
    const warehouse = place('WAREHOUSE', WAREHOUSE);
    const at = { sourceId: SOURCE, materialId: MATERIAL };
    await write((session) =>
      service.record(
        event('OPENING_STOCK', 'OPENING', place('OPENING', WAREHOUSE), warehouse, {
          ...at, sourceLineId: LINE, quantity: 3000, unitCostCents: 10_000,
        }),
        session,
      ),
    );
    const send = (sourceLineId, quantity) =>
      write((session) =>
        service.record(
          event('ISSUE_SENT', 'ISS', warehouse, to(sourceLineId), { ...at, sourceLineId, quantity, projectId: PROJECT }),
          session,
        ),
      );
    await expect(send(PROJECT, 3001)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    await send(PROJECT, 1000);
    await send(WAREHOUSE, 2000);
    expect((await service.getProjectFigures(PROJECT)).projectTotalCostCents).toBe(0);
  });

  it('gives the opening cost as the expected price until something is bought (D119)', async () => {
    const { service, write } = await make();
    expect(await service.getExpectedPrice(MATERIAL)).toBeNull();
    await write((session) =>
      service.record(
        event('OPENING_STOCK', 'OPENING', place('OPENING', WAREHOUSE), place('WAREHOUSE', WAREHOUSE), {
          sourceId: SOURCE, sourceLineId: LINE, materialId: MATERIAL, unitCostCents: 190_000,
        }),
        session,
      ),
    );
    expect(await service.getExpectedPrice(MATERIAL)).toEqual({ unitPriceCents: 190_000 });
    expect(await service.getProjectFigures(PROJECT)).toMatchObject({
      allocatedMaterialCostCents: 0, materialExpenseCents: 0, projectTotalCostCents: 0, paymentCents: 0,
    });
  });
});

// Goods receipts and their reversal: the real service only (the fake has no reversal).
describe('CostingService, goods receipts (real)', () => {
  const [ORDER_LINE, FIRST, SECOND, THIRD] = ['6', '7', '8', '9'].map((digit) => digit.repeat(24));
  let price = 10_001;
  const make = async () => {
    for (const name of ['costEntries', 'materialCostBalances']) {
      await database.connection.db.collection(name).deleteMany({});
    }
    const numbers = { nextEntry: async () => (number += 1) };
    const orderRecords = { getLine: async () => ({ netUnitPriceCents: price }) };
    const service = new CostingService({ connection: database.connection, numbers, orderRecords });
    await service.prepare();
    const made = database.real(service);
    const receive = (sourceId, quantity) =>
      made.write((session) =>
        service.record(
          event('GOODS_RECEIPT', 'GRN', place('SUPPLIER', SOURCE), place('WAREHOUSE', WAREHOUSE), {
            sourceId, sourceLineId: LINE, materialId: MATERIAL, quantity, orderLineId: ORDER_LINE,
          }),
          session,
        ),
      );
    const reverse = (sourceId) =>
      made.write((session) => service.reverse({ sourceType: 'GRN', sourceId, sourceLineId: LINE }, session));
    const worth = async () => {
      const found = await database.connection.db.collection('materialCostBalances').findOne({});
      return [found.quantity, found.valueCents];
    };
    return { ...made, receive, reverse, worth };
  };

  it('rounds the running total, so parts end at the value of the whole', async () => {
    const { receive, reverse, worth } = await make();
    await receive(FIRST, 330);
    await receive(SECOND, 330);
    await reverse(SECOND);
    await receive(SECOND.replace('8', 'a'), 330);
    await receive(THIRD, 340);
    expect(await worth()).toEqual([1000, 10_001]);
    await expect(reverse(SECOND)).rejects.toMatchObject({ code: 'ALREADY_REVERSED' });
  });

  it('takes the current average back once some of the material left, and keeps the difference', async () => {
    price = 100;
    const { receive, reverse, worth } = await make();
    await receive(FIRST, 1000);
    price = 300;
    await receive(SECOND, 1000);
    // As an issue would: material left the warehouse after these receipts.
    await database.connection.db
      .collection('materialCostBalances')
      .updateOne({}, { $set: { quantity: 1500, valueCents: 300, lastOutNumber: number + 1 } });
    await reverse(FIRST);
    expect(await worth()).toEqual([500, 100]);
    const entry = await database.connection.db.collection('costEntries').findOne({ type: 'GOODS_RECEIPT_REVERSAL' });
    expect([entry.valueCents, entry.differenceCents]).toEqual([200, 100]);
    // The last unit takes all that is left, but never more than the material is worth.
    await expect(reverse(SECOND)).rejects.toMatchObject({ code: 'HAS_DEPENDENT_RECORDS' });
    price = 10_001;
  });
});

describe('CostingService, issues and their reversal (real)', () => {
  const [TRANSIT, OTHER] = ['6', '7'].map((digit) => digit.repeat(24));

  it('moves the value into transit and back, exactly, once', async () => {
    for (const name of ['costEntries', 'materialCostBalances']) {
      await database.connection.db.collection(name).deleteMany({});
    }
    const service = new CostingService({ connection: database.connection, numbers: { nextEntry: async () => (number += 1) } });
    await service.prepare();
    const { write } = database.real(service);
    const warehouse = place('WAREHOUSE', WAREHOUSE);
    const at = { sourceId: SOURCE, materialId: MATERIAL };
    // 3 units worth LKR 100.00 in all: the average is not a whole number of cents.
    await database.connection.db.collection('materialCostBalances').insertOne({
      locationType: 'WAREHOUSE', locationId: new mongoose.Types.ObjectId(WAREHOUSE),
      materialId: new mongoose.Types.ObjectId(MATERIAL), quantity: 3000, valueCents: 10_000,
    });
    const send = (sourceLineId, quantity) =>
      write((session) =>
        service.record(
          event('ISSUE_SENT', 'ISS', warehouse, place('IN_TRANSIT', sourceLineId), { ...at, sourceLineId, quantity }),
          session,
        ),
      );
    const back = (sourceLineId) =>
      write((session) => service.reverse({ sourceType: 'ISS', sourceId: SOURCE, sourceLineId }, session));
    const held = async () =>
      (await database.connection.db.collection('materialCostBalances').find().sort({ locationType: -1 }).toArray()).map(
        (found) => [found.locationType, found.quantity, found.valueCents],
      );

    await send(TRANSIT, 1000);
    await send(OTHER, 2000);
    expect((await held()).filter(([type]) => type === 'WAREHOUSE')).toEqual([['WAREHOUSE', 0, 0]]);
    await back(TRANSIT);
    expect((await held()).filter(([type]) => type === 'WAREHOUSE')).toEqual([['WAREHOUSE', 1000, 3333]]);
    await expect(back(TRANSIT)).rejects.toMatchObject({ code: 'ALREADY_REVERSED' });
    // As a site receipt would: the goods are no longer in transit.
    await database.connection.db
      .collection('materialCostBalances')
      .updateOne({ locationId: new mongoose.Types.ObjectId(OTHER) }, { $set: { quantity: 0, valueCents: 0 } });
    await expect(back(OTHER)).rejects.toMatchObject({ code: 'HAS_DEPENDENT_RECORDS' });
  });
});
