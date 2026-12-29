// Contract of RequestRecords: the fake and the real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { RequestRecords } from '../../src/modules/site/index.js';

import { FakeRequestRecords } from '../fakes/site/FakeRequestRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';

const [LINE, REQUEST, SITE, PROJECT, WAREHOUSE, MATERIAL, NOTHING] = ['1', '2', '3', '4', '5', '6', '7'].map((digit) =>
  digit.repeat(24),
);
const id = (value) => new mongoose.Types.ObjectId(value);
const database = contractDatabase();

// The same line, as the real service keeps it.
async function real({ lines: [line] }) {
  const { siteRequestLineId, siteRequestId, requestStatus, siteId, projectId, warehouseId, materialId, unit, requestNumber, ...more } = line;
  void unit;
  await database.save('siteRequests', 'siteRequestId', [
    {
      siteRequestId,
      status: requestStatus,
      number: requestNumber,
      version: 1,
      siteId: id(siteId),
      projectId: id(projectId),
      warehouseId: id(warehouseId),
      lines: [{ _id: id(siteRequestLineId), materialId: id(materialId), planLineId: id(NOTHING), ...more }],
    },
  ]);
  return database.real(new RequestRecords({ connection: database.connection }));
}

const implementations = [
  ['fake', async (records) => asFake(new FakeRequestRecords(records))],
  ['real', real],
];
const request = (more) => ({
  siteRequestLineId: LINE, siteRequestId: REQUEST, requestStatus: 'APPROVED', siteId: SITE, projectId: PROJECT,
  warehouseId: WAREHOUSE, materialId: MATERIAL, unit: 'BAG', requestedQuantity: 200_000, expectedUnitPriceCents: 192_000,
  requisitionedQuantity: 0, reservedQuantity: 80_000, dispatchedQuantity: 0, receivedQuantity: 0,
  lostQuantity: 0, broughtBackQuantity: 0, closedQuantity: 0, requestNumber: 'SR-2026-0001',
  material: { code: 'MAT-0001', name: 'Cement', unit: 'BAG', decimals: 0 }, ...more,
});

describe.each(implementations)('RequestRecords (%s)', (_name, make) => {
  const given = async (more) => {
    const made = await make({ lines: [request(more)] });
    const run = (method, quantity) => made.write((session) => made.service[method](LINE, quantity, session));
    return { ...made, run };
  };

  it('getLine gives all quantities and the shortage', async () => {
    const { service } = await given();
    expect(await service.getLine(LINE)).toMatchObject({
      projectId: PROJECT, siteId: SITE, requestedQuantity: 200_000, reservedQuantity: 80_000, shortageQuantity: 120_000,
      requestNumber: 'SR-2026-0001', material: { code: 'MAT-0001', name: 'Cement', unit: 'BAG', decimals: 0 },
    });
    await expect(service.getLine(NOTHING)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('follows 200 bags from shortage to receipt', async () => {
    const { run, service } = await given();
    await expect(run('addRequisitioned', 121_000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    expect(await run('addRequisitioned', 120_000)).toEqual({ shortageQuantity: 0 });
    await expect(run('addReserved', 1000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    expect(await run('removeRequisitioned', 120_000)).toEqual({ shortageQuantity: 120_000 });
    expect(await run('addReserved', 120_000)).toEqual({ shortageQuantity: 0 });
    expect(await run('removeReserved', 200_000)).toEqual({ shortageQuantity: 200_000 });
    expect(await run('addDispatched', 200_000)).toEqual({ openQuantity: 0 });
    await expect(run('addDispatched', 1000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    expect(await run('addReceived', 195_000)).toEqual({ openQuantity: 5000 });
    await expect(run('addReceived', 6000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    expect(await service.getLine(LINE)).toMatchObject({ receivedQuantity: 195_000, shortageQuantity: 0 });
  });

  it('refuses to release more than is held', async () => {
    const { run } = await given({ requisitionedQuantity: 10_000 });
    await expect(run('removeRequisitioned', 11_000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    await expect(run('removeReserved', 81_000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
  });

  it('buys nothing for a closed request', async () => {
    const { run } = await given({ requestStatus: 'CLOSED' });
    await expect(run('addRequisitioned', 1000)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(run('removeRequisitioned', 0)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it('getCommitted is the undelivered quantity times the expected price', async () => {
    const { run, service } = await given({ dispatchedQuantity: 80_000, receivedQuantity: 0 });
    expect(await service.getCommitted(PROJECT)).toEqual({ committedCents: 200 * 192_000 });
    await run('addReceived', 80_000);
    expect(await service.getCommitted(PROJECT)).toEqual({ committedCents: 120 * 192_000 });
    await run('setExpectedPrice', 100_000);
    expect(await service.getCommitted(PROJECT)).toEqual({ committedCents: 120 * 100_000 });
    expect(await (await given({ requestStatus: 'SUBMITTED' })).service.getCommitted(PROJECT)).toEqual({ committedCents: 0 });
  });

  it('getLines gives every line of one request', async () => {
    const { service } = await given();
    expect(await service.getLines(REQUEST)).toMatchObject([{ siteRequestLineId: LINE, requestVersion: 1 }]);
    await expect(service.getLines(NOTHING)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('takes a reversed dispatch back, never what the site confirmed', async () => {
    const { run, service } = await given({ reservedQuantity: 0 });
    await run('addDispatched', 100_000);
    await run('addReceived', 30_000);
    await expect(run('removeDispatched', 71_000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    expect(await run('removeDispatched', 70_000)).toEqual({ openQuantity: 170_000 });
    expect(await service.getLine(LINE)).toMatchObject({ dispatchedQuantity: 30_000, closedQuantity: 0 });
  });

  it('gives up what comes back to a closed request, and commits only what is on the way', async () => {
    const closed = { requestStatus: 'CLOSED', reservedQuantity: 0, dispatchedQuantity: 50_000, closedQuantity: 150_000 };
    const { run, service } = await given(closed);
    expect(await service.getCommitted(PROJECT)).toEqual({ committedCents: 50 * 192_000 });
    await run('removeDispatched', 50_000);
    expect(await service.getLine(LINE)).toMatchObject({ closedQuantity: 200_000, shortageQuantity: 0 });
    expect(await service.getCommitted(PROJECT)).toEqual({ committedCents: 0 });
  });

  it('getCheckFigures gives being bought and reserved for each line', async () => {
    expect(await (await given({ requisitionedQuantity: 5000 })).service.getCheckFigures()).toEqual({
      requestLines: [{ siteRequestLineId: LINE, requisitionedQuantity: 5000, reservedQuantity: 80_000 }],
    });
  });

  it.each([
    'addRequisitioned', 'removeRequisitioned', 'addReserved', 'removeReserved',
    'addDispatched', 'removeDispatched', 'addReceived', 'setExpectedPrice',
  ])('%s refuses to write without a session', async (method) => {
    const { service } = await given();
    await refusesWithoutSession((session) => service[method](LINE, 0, session));
  });
});
