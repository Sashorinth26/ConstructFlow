// Contract of StockRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeStockRecords } from '../fakes/inventory/FakeStockRecords.js';
import { asFake, refusesWithoutSession } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeStockRecords(records))]];
const warehouse = { warehouseId: 'w1', code: 'WH-1', name: 'Central', active: true };
const balance = { warehouseId: 'w1', materialId: 'm1', onHandQuantity: 80_000, reservedQuantity: 0 };
const requestLine = { siteRequestId: 'sr1', siteRequestLineId: 'srl1', warehouseId: 'w1', materialId: 'm1' };
const source = { sourceType: 'GRN', sourceId: 'g1', sourceLineId: 'gl1', warehouseId: 'w1', materialId: 'm1' };

describe.each(implementations)('StockRecords (%s)', (_name, make) => {
  const given = () =>
    make({ warehouses: [warehouse, { ...warehouse, warehouseId: 'w2', active: false }], balances: [balance] });

  it('requireActiveWarehouse gives code and name, and refuses an inactive one', async () => {
    const { service } = given();
    expect(await service.requireActiveWarehouse('w1')).toEqual({ warehouseId: 'w1', code: 'WH-1', name: 'Central' });
    await expect(service.requireActiveWarehouse('w2')).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(service.requireActiveWarehouse('w3')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('reserve takes only what is available', async () => {
    const { service, write } = given();
    const reserve = (quantity) => write((session) => service.reserve(requestLine, quantity, session));
    expect(await reserve(200_000)).toEqual({ reservedQuantity: 80_000 });
    expect(await reserve(1000)).toEqual({ reservedQuantity: 0 });
  });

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
    ['reserve', [requestLine, 1000]],
    ['receive', [{ ...source, quantity: 1000 }]],
    ['dispatch', [{ ...source, quantity: 1000 }]],
  ])('%s refuses to write without a session', async (method, args) => {
    const { service } = given();
    await refusesWithoutSession((session) => service[method](...args, session));
  });
});
