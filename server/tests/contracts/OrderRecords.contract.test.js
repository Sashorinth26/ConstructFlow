// Contract of OrderRecords: the fake and the real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { OrderRecords } from '../../src/modules/procurement/index.js';

import { FakeOrderRecords } from '../fakes/procurement/FakeOrderRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';

const hex = (digit) => digit.repeat(24);
const [ORDER, LINE, SUPPLIER, PROJECT, WAREHOUSE, REQUISITION, REQUISITION_LINE, REQUEST_LINE, MATERIAL, NOTHING] = [
  'a', 'b', 'c', 'd', 'e', 'f', '1', '2', '3', '9',
].map(hex);
const oid = (value) => (value ? new mongoose.Types.ObjectId(value) : value);
const database = contractDatabase();

// The same starting records, saved as the real service keeps them.
const saveReal = async ({ orders, lines }) => {
  await database.save(
    'purchaseOrders',
    'orderId',
    orders.map(({ supplierId, projectId, warehouseId, ...order }) => ({
      ...order,
      number: 'PO-2026-0001',
      quotationId: oid(hex('4')),
      requisitionId: oid(REQUISITION),
      supplierId: oid(supplierId),
      projectId: oid(projectId),
      warehouseId: oid(warehouseId),
      version: 1,
      lines: lines
        .filter((line) => line.orderId === order.orderId)
        .map(({ orderLineId, orderId, claimedQuantity, requisitionLineId, siteRequestLineId, materialId, ...line }) => {
          void orderId;
          void claimedQuantity;
          return {
            ...line,
            _id: oid(orderLineId),
            requisitionLineId: oid(requisitionLineId),
            siteRequestLineId: oid(siteRequestLineId),
            materialId: oid(materialId),
            material: { code: 'MAT-0001', name: 'Cement', unit: 'BAG', decimals: 0 },
          };
        }),
    })),
  );
  await database.save('requisitions', 'requisitionId', [
    {
      requisitionId: REQUISITION,
      version: 1,
      status: 'ORDERED',
      lines: lines.map((line) => ({
        _id: oid(line.requisitionLineId),
        claimedQuantity: line.claimedQuantity,
        allocationEnded: false,
      })),
    },
  ]);
};

const implementations = [
  ['fake', async (records) => asFake(new FakeOrderRecords(records))],
  [
    'real',
    async (records) => {
      await saveReal(records);
      return database.real(new OrderRecords({ connection: database.connection }));
    },
  ],
];

const order = (more) => ({
  orderId: ORDER, status: 'ISSUED', supplierId: SUPPLIER, projectId: PROJECT, warehouseId: WAREHOUSE,
  deliveryChargeCents: 5000, billedDeliveryCents: 0, ...more,
});
const line = (more) => ({
  orderLineId: LINE, orderId: ORDER, requisitionLineId: REQUISITION_LINE, siteRequestLineId: REQUEST_LINE,
  materialId: MATERIAL, netUnitPriceCents: 192_000, orderedQuantity: 120_000, acceptedQuantity: 0,
  billedQuantity: 0, closedQuantity: 0, claimedQuantity: 100_000, ...more,
});

describe.each(implementations)('OrderRecords (%s)', (_name, make) => {
  const given = async (orderFields, lineFields) => {
    const made = await make({ orders: [order(orderFields)], lines: [line(lineFields)] });
    const call = (method, ...args) => made.write((session) => made.service[method](...args, session));
    return { ...made, call };
  };

  it('getLine gives price, quantities, request line and project', async () => {
    const { service } = await given();
    expect(await service.getLine(LINE)).toEqual({
      orderLineId: LINE, orderId: ORDER, orderStatus: 'ISSUED', supplierId: SUPPLIER, projectId: PROJECT,
      warehouseId: WAREHOUSE, requisitionLineId: REQUISITION_LINE, siteRequestLineId: REQUEST_LINE,
      materialId: MATERIAL, netUnitPriceCents: 192_000, orderedQuantity: 120_000, acceptedQuantity: 0,
      billedQuantity: 0, closedQuantity: 0,
    });
    await expect(service.getLine(NOTHING)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('addAccepted releases no more than is still claimed', async () => {
    const { call } = await given();
    expect(await call('addAccepted', LINE, 70_000)).toEqual({ acceptedQuantity: 70_000, released: 70_000 });
    expect(await call('addAccepted', LINE, 50_000)).toEqual({ acceptedQuantity: 120_000, released: 30_000 });
    await expect(call('addAccepted', LINE, 1000)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it('addAccepted refuses more than is left, and an order that is not issued', async () => {
    await expect((await given()).call('addAccepted', LINE, 121_000)).rejects.toMatchObject({ code: 'EXCEEDS_ORDER' });
    await expect((await given({ status: 'APPROVED' })).call('addAccepted', LINE, 1000)).rejects.toMatchObject({
      code: 'WRONG_STATUS',
    });
  });

  it('removeAccepted gives back exactly what was released, once, and never what is billed', async () => {
    const { call, service } = await given();
    await call('addAccepted', LINE, 70_000);
    await call('addBilled', LINE, 10_000);
    await expect(call('removeAccepted', LINE, 70_000, 70_000)).rejects.toMatchObject({
      code: 'HAS_DEPENDENT_RECORDS',
    });
    expect(await call('removeAccepted', LINE, 60_000, 60_000)).toEqual({ acceptedQuantity: 10_000, restored: 60_000 });
    expect(await service.getLine(LINE)).toMatchObject({ orderStatus: 'PARTLY_RECEIVED' });
    await expect(call('removeAccepted', LINE, 20_000, 0)).rejects.toMatchObject({ code: 'EXCEEDS_ACCEPTED' });
  });

  it('removeAccepted restores nothing for a line that was closed short', async () => {
    const { call, service } = await given(
      { status: 'CLOSED_SHORT' },
      { acceptedQuantity: 70_000, closedQuantity: 50_000, claimedQuantity: 0 },
    );
    expect(await call('removeAccepted', LINE, 20_000, 20_000)).toEqual({ acceptedQuantity: 50_000, restored: 0 });
    expect(await service.getLine(LINE)).toMatchObject({ orderStatus: 'CLOSED_SHORT', closedQuantity: 70_000 });
  });

  it('addBilled never passes what was accepted, and removeBilled never what was billed', async () => {
    const { call } = await given({}, { acceptedQuantity: 120_000 });
    await expect(call('addBilled', LINE, 121_000)).rejects.toMatchObject({ code: 'EXCEEDS_ACCEPTED' });
    expect(await call('addBilled', LINE, 120_000)).toEqual({ billedQuantity: 120_000 });
    expect(await call('removeBilled', LINE, 20_000)).toEqual({ billedQuantity: 100_000 });
    await expect(call('removeBilled', LINE, 100_001)).rejects.toMatchObject({ code: 'EXCEEDS_ACCEPTED' });
  });

  it('keeps the delivery charge: unbilled until billed, never billed twice', async () => {
    const { call, service } = await given({}, { acceptedQuantity: 120_000 });
    expect(await service.getUnbilledDelivery(PROJECT)).toEqual({ unbilledCents: 5000 });
    await expect(call('addBilledDelivery', ORDER, 5001)).rejects.toMatchObject({ code: 'MATCH_FAILED' });
    expect(await call('addBilledDelivery', ORDER, 3000)).toEqual({ unbilledCents: 2000 });
    expect(await service.getUnbilledDelivery(PROJECT)).toEqual({ unbilledCents: 2000 });
    expect(await call('removeBilledDelivery', ORDER, 3000)).toEqual({ unbilledCents: 5000 });
    await expect(call('removeBilledDelivery', ORDER, 1)).rejects.toMatchObject({ code: 'MATCH_FAILED' });
  });

  it('counts no charge for a cancelled order, or when nothing more can be billed', async () => {
    const none = { unbilledCents: 0 };
    expect(await (await given({ status: 'CANCELLED' })).service.getUnbilledDelivery(PROJECT)).toEqual(none);
    expect(await (await given({ status: 'APPROVED' })).service.getUnbilledDelivery(PROJECT)).toEqual(none);
    const done = await given({ status: 'RECEIVED' }, { acceptedQuantity: 120_000, billedQuantity: 120_000 });
    expect(await done.service.getUnbilledDelivery(PROJECT)).toEqual(none);
  });

  it('getOrderedPrices gives what issued orders still have to deliver for a site request', async () => {
    const { service } = await given();
    expect(await service.getOrderedPrices(PROJECT)).toEqual({
      lines: [{ siteRequestLineId: REQUEST_LINE, quantity: 100_000, netUnitPriceCents: 192_000 }],
    });
    expect(await (await given({ status: 'APPROVED' })).service.getOrderedPrices(PROJECT)).toEqual({ lines: [] });
    // Never more than is outstanding, even when more is claimed.
    const most = await given({ status: 'PARTLY_RECEIVED' }, { acceptedQuantity: 50_000 });
    expect((await most.service.getOrderedPrices(PROJECT)).lines).toMatchObject([{ quantity: 70_000 }]);
  });

  it('getOrderedPrices keeps what was accepted for the request, until it is reversed', async () => {
    const { call, service } = await given({}, { claimedQuantity: 120_000 });
    const priced = async () => (await service.getOrderedPrices(PROJECT)).lines.map((entry) => entry.quantity);
    await call('addAccepted', LINE, 120_000);
    // Also when the order is complete.
    expect(await priced()).toEqual([120_000]);
    await call('removeAccepted', LINE, 120_000, 120_000);
    expect(await priced()).toEqual([120_000]);
    await call('addAccepted', LINE, 70_000);
    expect(await priced()).toEqual([120_000]);
  });

  it('getForReceipt gives quantities and no price; lockForReceipt needs an open order', async () => {
    const { call, service } = await given({}, { acceptedQuantity: 50_000 });
    const found = await service.getForReceipt(ORDER);
    expect(found).toMatchObject({
      orderId: ORDER, status: 'ISSUED', warehouseId: WAREHOUSE,
      lines: [{ orderLineId: LINE, orderedQuantity: 120_000, acceptedQuantity: 50_000, outstandingQuantity: 70_000 }],
    });
    expect(JSON.stringify(found)).not.toMatch(/cents|price/i);
    expect((await call('lockForReceipt', ORDER)).orderId).toBe(ORDER);
    await expect(service.getForReceipt(NOTHING)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const closed = await given({ status: 'CLOSED_SHORT' });
    await expect(closed.call('lockForReceipt', ORDER)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await refusesWithoutSession((session) => service.lockForReceipt(ORDER, session));
  });

  it('getOpenRefill is what is outstanding and not for a site request', async () => {
    const { service } = await given({}, { acceptedQuantity: 5000 });
    expect(await service.getOpenRefill(WAREHOUSE, MATERIAL)).toEqual({ openQuantity: 15_000 });
    expect(await service.getOpenRefill(WAREHOUSE, NOTHING)).toEqual({ openQuantity: 0 });
  });

  it('projectOf gives the project, or null', async () => {
    const { service } = await given();
    expect(await service.projectOf(ORDER)).toBe(PROJECT);
    expect(await service.projectOf(NOTHING)).toBeNull();
  });

  it('getCheckFigures gives accepted and billed for each line', async () => {
    const { service } = await given({}, { acceptedQuantity: 5000, billedQuantity: 2000 });
    expect(await service.getCheckFigures()).toEqual({
      orderLines: [{ orderLineId: LINE, acceptedQuantity: 5000, billedQuantity: 2000 }],
    });
  });

  it.each([
    ['addAccepted', [LINE, 1000]],
    ['removeAccepted', [LINE, 0, 0]],
    ['addBilled', [LINE, 0]],
    ['removeBilled', [LINE, 0]],
    ['addBilledDelivery', [ORDER, 1]],
    ['removeBilledDelivery', [ORDER, 0]],
  ])('%s refuses to write without a session', async (method, args) => {
    const { service } = await given();
    await refusesWithoutSession((session) => service[method](...args, session));
  });
});
