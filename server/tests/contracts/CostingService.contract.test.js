// Contract of CostingService: the fake and the real service must both pass (T-A06).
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

// The real service costs only opening stock so far, so only these run on both.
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

