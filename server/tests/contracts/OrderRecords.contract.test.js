// Contract of OrderRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeOrderRecords } from '../fakes/procurement/FakeOrderRecords.js';
import { asFake, refusesWithoutSession } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeOrderRecords(records))]];

const order = (more) => ({
  orderId: 'o1', status: 'ISSUED', supplierId: 's1', projectId: 'p1', warehouseId: 'w1',
  deliveryChargeCents: 5000, billedDeliveryCents: 0, ...more,
});
const line = (more) => ({
  orderLineId: 'ol1', orderId: 'o1', requisitionLineId: 'rl1', siteRequestLineId: 'srl1', materialId: 'm1',
  netUnitPriceCents: 192_000, orderedQuantity: 120_000, acceptedQuantity: 0, billedQuantity: 0,
  closedQuantity: 0, claimedQuantity: 100_000, ...more,
});

describe.each(implementations)('OrderRecords (%s)', (_name, make) => {
  const given = (orderFields, lineFields) => make({ orders: [order(orderFields)], lines: [line(lineFields)] });

  it('getLine gives price, quantities, request line and project', async () => {
    const { service } = given();
    expect(await service.getLine('ol1')).toMatchObject({
      orderId: 'o1', projectId: 'p1', warehouseId: 'w1', siteRequestLineId: 'srl1',
      netUnitPriceCents: 192_000, orderedQuantity: 120_000, acceptedQuantity: 0, orderStatus: 'ISSUED',
    });
    await expect(service.getLine('nothing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('addAccepted releases no more than is still claimed', async () => {
    const { service, write } = given();
    const add = (quantity) => write((session) => service.addAccepted('ol1', quantity, session));
    expect(await add(70_000)).toEqual({ acceptedQuantity: 70_000, released: 70_000 });
    expect(await add(50_000)).toEqual({ acceptedQuantity: 120_000, released: 30_000 });
    await expect(add(1000)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it('addAccepted refuses more than is left, and an order that is not issued', async () => {
    const open = given();
    await expect(open.write((s) => open.service.addAccepted('ol1', 121_000, s))).rejects.toMatchObject({
      code: 'EXCEEDS_ORDER',
    });
    const draft = given({ status: 'APPROVED' });
    await expect(draft.write((s) => draft.service.addAccepted('ol1', 1000, s))).rejects.toMatchObject({
      code: 'WRONG_STATUS',
    });
  });

  it('addBilled never passes what was accepted', async () => {
    const { service, write } = given({}, { acceptedQuantity: 120_000 });
    const bill = (quantity) => write((session) => service.addBilled('ol1', quantity, session));
    await expect(bill(121_000)).rejects.toMatchObject({ code: 'EXCEEDS_ACCEPTED' });
    expect(await bill(120_000)).toEqual({ billedQuantity: 120_000 });
  });

  it('keeps the delivery charge: unbilled until billed, never billed twice', async () => {
    const { service, write } = given({}, { acceptedQuantity: 120_000 });
    expect(await service.getUnbilledDelivery('p1')).toEqual({ unbilledCents: 5000 });
    const bill = (cents) => write((session) => service.addBilledDelivery('o1', cents, session));
    await expect(bill(5001)).rejects.toMatchObject({ code: 'MATCH_FAILED' });
    expect(await bill(3000)).toEqual({ unbilledCents: 2000 });
    expect(await service.getUnbilledDelivery('p1')).toEqual({ unbilledCents: 2000 });
  });

  it('counts no charge for a cancelled order, or when nothing more can be billed', async () => {
    const none = { unbilledCents: 0 };
    expect(await given({ status: 'CANCELLED' }).service.getUnbilledDelivery('p1')).toEqual(none);
    const done = given({ status: 'RECEIVED' }, { acceptedQuantity: 120_000, billedQuantity: 120_000 });
    expect(await done.service.getUnbilledDelivery('p1')).toEqual(none);
  });

  it('getCheckFigures gives accepted and billed for each line', async () => {
    const { service } = given({}, { acceptedQuantity: 5000, billedQuantity: 2000 });
    expect(await service.getCheckFigures()).toEqual({
      orderLines: [{ orderLineId: 'ol1', acceptedQuantity: 5000, billedQuantity: 2000 }],
    });
  });

  it.each([
    ['addAccepted', ['ol1', 1000]],
    ['addBilled', ['ol1', 0]],
    ['addBilledDelivery', ['o1', 1]],
  ])('%s refuses to write without a session', async (method, args) => {
    const { service } = given();
    await refusesWithoutSession((session) => service[method](...args, session));
  });
});
