// Contract of RequestRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeRequestRecords } from '../fakes/site/FakeRequestRecords.js';
import { asFake, refusesWithoutSession } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeRequestRecords(records))]];
const request = (more) => ({
  siteRequestLineId: 'srl1', siteRequestId: 'sr1', requestStatus: 'APPROVED', siteId: 's1', projectId: 'p1',
  warehouseId: 'w1', materialId: 'm1', unit: 'BAG', requestedQuantity: 200_000, expectedUnitPriceCents: 192_000,
  requisitionedQuantity: 0, reservedQuantity: 80_000, dispatchedQuantity: 0, receivedQuantity: 0,
  lostQuantity: 0, broughtBackQuantity: 0, closedQuantity: 0, ...more,
});

describe.each(implementations)('RequestRecords (%s)', (_name, make) => {
  const given = (more) => {
    const made = make({ lines: [request(more)] });
    const run = (method, quantity) => made.write((session) => made.service[method]('srl1', quantity, session));
    return { ...made, run };
  };

  it('getLine gives all quantities and the shortage', async () => {
    const { service } = given();
    expect(await service.getLine('srl1')).toMatchObject({
      projectId: 'p1', siteId: 's1', requestedQuantity: 200_000, reservedQuantity: 80_000, shortageQuantity: 120_000,
    });
    await expect(service.getLine('nothing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('follows 200 bags from shortage to receipt', async () => {
    const { run, service } = given();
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
    expect(await service.getLine('srl1')).toMatchObject({ receivedQuantity: 195_000, shortageQuantity: 0 });
  });

  it('refuses to release more than is held', async () => {
    const { run } = given({ requisitionedQuantity: 10_000 });
    await expect(run('removeRequisitioned', 11_000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
    await expect(run('removeReserved', 81_000)).rejects.toMatchObject({ code: 'EXCEEDS_REQUEST' });
  });

  it('buys nothing for a closed request', async () => {
    const { run } = given({ requestStatus: 'CLOSED' });
    await expect(run('addRequisitioned', 1000)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(run('removeRequisitioned', 0)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it('getCommitted is the undelivered quantity times the expected price', async () => {
    const { run, service } = given({ dispatchedQuantity: 80_000, receivedQuantity: 0 });
    expect(await service.getCommitted('p1')).toEqual({ committedCents: 200 * 192_000 });
    await run('addReceived', 80_000);
    expect(await service.getCommitted('p1')).toEqual({ committedCents: 120 * 192_000 });
    await run('setExpectedPrice', 100_000);
    expect(await service.getCommitted('p1')).toEqual({ committedCents: 120 * 100_000 });
    expect(await given({ requestStatus: 'SUBMITTED' }).service.getCommitted('p1')).toEqual({ committedCents: 0 });
  });

  it('getCheckFigures gives being bought and reserved for each line', async () => {
    expect(await given({ requisitionedQuantity: 5000 }).service.getCheckFigures()).toEqual({
      requestLines: [{ siteRequestLineId: 'srl1', requisitionedQuantity: 5000, reservedQuantity: 80_000 }],
    });
  });

  it.each([
    'addRequisitioned', 'removeRequisitioned', 'addReserved', 'removeReserved',
    'addDispatched', 'addReceived', 'setExpectedPrice',
  ])('%s refuses to write without a session', async (method) => {
    const { service } = given();
    await refusesWithoutSession((session) => service[method]('srl1', 0, session));
  });
});
