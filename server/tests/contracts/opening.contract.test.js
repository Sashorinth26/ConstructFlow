// The part of StockRecords and CostingService that is built: goods coming in and the cost
// of opening stock. The fakes and the real services must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { NumberService } from '../../src/common/numbering/NumberService.js';
import { TransactionRunner } from '../../src/common/transactions/TransactionRunner.js';
import { CostingService } from '../../src/modules/finance/index.js';
import { StockRecords } from '../../src/modules/inventory/index.js';
import { FakeCostingService } from '../fakes/finance/FakeCostingService.js';
import { FakeStockRecords } from '../fakes/inventory/FakeStockRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';

const id = () => String(new mongoose.Types.ObjectId());
const database = contractDatabase();
const inTransaction = (service) => ({
  service,
  write: (work) => new TransactionRunner(database.connection).run(work),
});
const source = (sourceType) => {
  const sourceId = id();
  return { sourceType, sourceId, sourceLineId: sourceId };
};

describe.each([
  ['fake', async () => asFake(new FakeStockRecords({ warehouses: [], balances: [] }))],
  [
    'real',
    async () => {
      const service = new StockRecords({ connection: database.connection });
      await database.connection.model('StockMovement').init();
      return inTransaction(service);
    },
  ],
])('StockRecords.receive (%s)', (_name, make) => {
  it('adds the goods once, and refuses the same source again', async () => {
    const { service, write } = await make();
    const event = { ...source('GRN'), warehouseId: id(), materialId: id(), quantity: 120_000 };
    const receive = () => write((session) => service.receive(event, session));
    expect(await receive()).toEqual({ onHandQuantity: 120_000, reservedQuantity: 0 });
    await expect(receive()).rejects.toMatchObject({ code: 'DUPLICATE_NUMBER' });
    await refusesWithoutSession((session) => service.receive(event, session));
  });
});

describe.each([
  ['fake', async () => asFake(new FakeCostingService({ orderRecords: {} }))],
  [
    'real',
    async () => {
      const numbers = new NumberService(database.connection);
      const service = new CostingService({ connection: database.connection, numbers });
      await Promise.all([numbers.prepare(), service.prepare()]);
      return inTransaction(service);
    },
  ],
])('CostingService.record of opening stock (%s)', (_name, make) => {
  const opening = () => {
    const warehouse = id();
    return {
      type: 'OPENING_STOCK', ...source('OPENING_STOCK'), materialId: id(), quantity: 80_000,
      from: { type: 'OPENING', id: warehouse }, to: { type: 'WAREHOUSE', id: warehouse }, unitCostCents: 190_000,
    };
  };

  it('takes the typed unit cost, once for each source line', async () => {
    const { service, write } = await make();
    const event = opening();
    const record = (input) => write((session) => service.record(input, session));
    expect(await record(event)).toEqual({ costEntryId: expect.any(String) });
    await expect(record(event)).rejects.toMatchObject({ code: 'DUPLICATE_NUMBER' });
    await refusesWithoutSession((session) => service.record(opening(), session));
  });

  it.each([
    ['no unit cost', ({ unitCostCents, ...event }) => (void unitCostCents, event)],
    ['a price', (event) => ({ ...event, netUnitPriceCents: 1 })],
    ['a value', (event) => ({ ...event, valueCents: 1 })],
    ['a unit cost on another event', (event) => ({ ...event, type: 'GOODS_RECEIPT' })],
    ['an unknown type', (event) => ({ ...event, type: 'SOMETHING' })],
  ])('refuses %s', async (_case, change) => {
    const { service, write } = await make();
    await expect(write((session) => service.record(change(opening()), session))).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });
});
