// Contract of StockRecords: the fake and the real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { StockRecords } from '../../src/modules/inventory/index.js';
import { FakeStockRecords } from '../fakes/inventory/FakeStockRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeStockRecords(records))]];
const [W1, W2, W3] = ['1', '2', '3'].map((digit) => digit.repeat(24));
const warehouse = { warehouseId: W1, code: 'WH-1', name: 'Central', active: true };
const warehouses = [warehouse, { ...warehouse, warehouseId: W2, code: 'WH-2', name: 'Old store', active: false }];

// dispatch and getCheckFigures are not built, so their tests run on the fake only.
const database = contractDatabase();
const warehouseChecks = [
  ['fake', async () => new FakeStockRecords({ warehouses })],
  [
    'real',
    async () => {
      await database.save('warehouses', 'warehouseId', warehouses);
      return new StockRecords({ connection: database.connection });
    },
  ],
];

describe.each(warehouseChecks)('StockRecords.requireActiveWarehouse (%s)', (_name, make) => {
  it('gives code and name, and refuses an inactive or unknown warehouse', async () => {
    const service = await make();
    expect(await service.requireActiveWarehouse(W1)).toEqual({ warehouseId: W1, code: 'WH-1', name: 'Central' });
    await expect(service.requireActiveWarehouse(W2)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(service.requireActiveWarehouse(W3)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
const balance = { warehouseId: W1, materialId: 'm1', onHandQuantity: 80_000, reservedQuantity: 0 };
const requestLine = { siteRequestId: 'sr1', siteRequestLineId: 'srl1', warehouseId: W1, materialId: 'm1' };
const source = { sourceType: 'GRN', sourceId: 'g1', sourceLineId: 'gl1', warehouseId: W1, materialId: 'm1' };

describe.each(implementations)('StockRecords (%s)', (_name, make) => {
  const given = () => make({ warehouses, balances: [balance] });

  it('receive adds the goods once', async () => {
    const { service, write } = given();
    const receive = () =>
      write((session) => service.receive({ ...source, quantity: 120_000, orderLineId: 'ol1' }, session));
    expect(await receive()).toEqual({ onHandQuantity: 200_000, reservedQuantity: 0 });
    await expect(receive()).rejects.toMatchObject({ code: 'DUPLICATE_NUMBER' });
  });

  it('dispatch uses the reservation of the line and never goes below zero', async () => {
    const { service, write } = given();
    await write((session) => service.reserve(requestLine, 50_000, session));
    const send = (quantity, line = 'srl1', sourceLineId = 'il1') =>
      write((session) =>
        service.dispatch({ ...source, sourceType: 'ISS', sourceLineId, quantity, siteRequestLineId: line }, session),
      );
    await expect(send(31_000, 'other')).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    await expect(send(81_000)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect(await send(60_000)).toEqual({ onHandQuantity: 20_000, reservedQuantity: 0, releasedReservation: 50_000 });
  });

  it('getCheckFigures gives on hand, reserved and accepted', async () => {
    const { service, write } = given();
    await write((session) => service.receive({ ...source, quantity: 1000, orderLineId: 'ol1' }, session));
    expect(await service.getCheckFigures()).toEqual({
      balances: [{ ...balance, onHandQuantity: 81_000 }],
      acceptedLines: [{ orderLineId: 'ol1', acceptedQuantity: 1000 }],
    });
  });

  it.each([
    ['receive', [{ ...source, quantity: 1000 }]],
    ['dispatch', [{ ...source, quantity: 1000 }]],
  ])('%s refuses to write without a session', async (method, args) => {
    const { service } = given();
    await refusesWithoutSession((session) => service[method](...args, session));
  });
});

const [MATERIAL, REQUEST, LINE] = ['4', '5', '6'].map((digit) => digit.repeat(24));
const held = { siteRequestId: REQUEST, siteRequestLineId: LINE, warehouseId: W1, materialId: MATERIAL };
const reservations = [
  ['fake', async () => asFake(new FakeStockRecords({ balances: [{ ...balance, materialId: MATERIAL }] }))],
  [
    'real',
    async () => {
      const id = (value) => new mongoose.Types.ObjectId(value);
      await database.connection.db.collection('reservations').deleteMany({});
      await database.save('stockBalances', 'balanceId', [
        { balanceId: W3, warehouseId: id(W1), materialId: id(MATERIAL), onHandQuantity: 80_000, reservedQuantity: 0 },
      ]);
      return database.real(new StockRecords({ connection: database.connection }));
    },
  ],
];

describe.each(reservations)('StockRecords reservations (%s)', (_name, make) => {
  it('reserves only what is available, and gives back only what the line holds', async () => {
    const { service, write } = await make();
    expect(await write((s) => service.reserve(held, 200_000, s))).toEqual({ reservedQuantity: 80_000 });
    expect(await write((s) => service.reserve(held, 1000, s))).toEqual({ reservedQuantity: 0 });
    expect(await service.getAvailable(W1, MATERIAL)).toEqual({
      onHandQuantity: 80_000, reservedQuantity: 80_000, availableQuantity: 0,
    });
    await expect(write((s) => service.release(held, 80_001, s))).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    expect(await write((s) => service.release(held, 30_000, s))).toEqual({ reservedQuantity: 50_000 });
    expect(await write((s) => service.release(held, 0, s))).toEqual({ reservedQuantity: 50_000 });
    expect(await service.getAvailable(W1, MATERIAL)).toMatchObject({ availableQuantity: 30_000 });
  });

  it.each(['reserve', 'release'])('%s refuses to write without a session', async (method) => {
    const { service } = await make();
    await refusesWithoutSession((session) => service[method](held, 1000, session));
  });
});

// Receiving and taking it back run on the fake and on the real service.
const [GOODS, GOODS_LINE, GOODS_MATERIAL] = ['4', '5', '6'].map((digit) => digit.repeat(24));
const movable = [
  ['fake', async () => asFake(new FakeStockRecords({ warehouses, balances: [] }))],
  [
    'real',
    async () => {
      for (const name of ['stockBalances', 'stockMovements', 'reservations']) {
        await database.connection.db.collection(name).deleteMany({});
      }
      const service = new StockRecords({ connection: database.connection });
      await service.prepare();
      return database.real(service);
    },
  ],
];

describe.each(movable)('StockRecords.reverseReceipt (%s)', (_name, make) => {
  const goods = { sourceType: 'GRN', sourceId: GOODS, sourceLineId: GOODS_LINE };
  const request = { siteRequestId: GOODS, siteRequestLineId: GOODS_LINE, warehouseId: W1, materialId: GOODS_MATERIAL };

  it('takes back what came in, once, and never stock that is reserved', async () => {
    const { service, write } = await make();
    const reverse = () => write((session) => service.reverseReceipt(goods, session));
    await write((session) =>
      service.receive({ ...goods, warehouseId: W1, materialId: GOODS_MATERIAL, quantity: 70_000, userId: GOODS }, session),
    );
    await write((session) => service.reserve(request, 1000, session));
    await expect(reverse()).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    await write((session) => service.release(request, 1000, session));
    expect(await reverse()).toEqual({ onHandQuantity: 0, reservedQuantity: 0 });
    await expect(reverse()).rejects.toMatchObject({ code: 'ALREADY_REVERSED' });
    await expect(
      write((session) => service.reverseReceipt({ ...goods, sourceLineId: GOODS }, session)),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await refusesWithoutSession((session) => service.reverseReceipt(goods, session));
  });
});

describe.each(movable)('StockRecords.dispatch and reverseDispatch (%s)', (_name, make) => {
  const goods = { sourceType: 'GRN', sourceId: GOODS, sourceLineId: GOODS_LINE };
  const issue = { sourceType: 'ISS', sourceId: GOODS_MATERIAL, sourceLineId: GOODS_LINE };
  const request = { siteRequestId: GOODS, siteRequestLineId: GOODS_LINE, warehouseId: W1, materialId: GOODS_MATERIAL };
  const other = GOODS_MATERIAL;

  it('uses the line\'s own reservation, never that of another, and comes back free, once', async () => {
    const { service, write } = await make();
    await write((session) =>
      service.receive({ ...goods, warehouseId: W1, materialId: GOODS_MATERIAL, quantity: 80_000, userId: GOODS }, session),
    );
    await write((session) => service.reserve(request, 50_000, session));
    const send = (quantity, line = GOODS_LINE) =>
      write((session) =>
        service.dispatch(
          { ...issue, warehouseId: W1, materialId: GOODS_MATERIAL, quantity, siteRequestLineId: line, userId: GOODS },
          session,
        ),
      );
    await expect(send(31_000, other)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    await expect(send(81_000)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect(await send(40_000)).toEqual({ onHandQuantity: 40_000, reservedQuantity: 10_000, releasedReservation: 40_000 });
    const back = () => write((session) => service.reverseDispatch(issue, session));
    expect(await back()).toEqual({ onHandQuantity: 80_000, reservedQuantity: 10_000 });
    await expect(back()).rejects.toMatchObject({ code: 'ALREADY_REVERSED' });
    await expect(
      write((session) => service.reverseDispatch({ ...issue, sourceLineId: GOODS }, session)),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await refusesWithoutSession((session) => service.reverseDispatch(issue, session));
  });
});
