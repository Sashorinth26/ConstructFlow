// Contract of RequisitionRecords: the fake and the real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { RequisitionRecords } from '../../src/modules/procurement/index.js';

import { FakeRequisitionRecords } from '../fakes/procurement/FakeRequisitionRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';

const [LINE, OTHER_LINE, WAREHOUSE, ELSEWHERE, CEMENT, SAND] = ['1', '2', '3', '4', '5', '6'].map((digit) =>
  digit.repeat(24),
);
const id = (value) => new mongoose.Types.ObjectId(value);
const database = contractDatabase();

// The same lines, as the real service keeps them: one requisition for each.
async function real({ lines }) {
  await database.save(
    'requisitions',
    'requisitionId',
    lines.map(({ siteRequestLineId, sourceType, status, warehouseId, materialId, ...line }, index) => ({
      requisitionId: String(index + 1).padStart(24, 'a'),
      number: `REQ-${index}`,
      sourceType,
      status,
      version: 1,
      warehouseId: id(warehouseId),
      lines: [{ materialId: id(materialId), ...(siteRequestLineId ? { siteRequestLineId: id(siteRequestLineId) } : {}), ...line }],
    })),
  );
  return database.real(new RequisitionRecords({ connection: database.connection }));
}

const implementations = [
  ['fake', async (records) => asFake(new FakeRequisitionRecords(records))],
  ['real', real],
];
const bought = (claimedQuantity, more) => ({
  sourceType: 'SITE_REQUEST', status: 'SUBMITTED', warehouseId: WAREHOUSE, materialId: CEMENT,
  siteRequestLineId: LINE, quantity: 120_000, claimedQuantity, orderedQuantity: 0, allocationEnded: false, ...more,
});
const refill = (quantity, more) =>
  bought(0, { sourceType: 'REPLENISHMENT', status: 'APPROVED', siteRequestLineId: null, quantity, ...more });

describe.each(implementations)('RequisitionRecords (%s)', (_name, make) => {
  it('getCheckFigures adds up what is claimed for each request line; refill has none', async () => {
    const { service } = await make({ lines: [bought(70_000), bought(50_000), refill(10_000)] });
    expect(await service.getCheckFigures()).toEqual({
      requestLines: [{ siteRequestLineId: LINE, claimedQuantity: 120_000 }],
    });
  });

  it('endClaims ends what is claimed, once, and only for the lines given', async () => {
    const made = await make({ lines: [bought(70_000), bought(50_000), bought(5000, { siteRequestLineId: OTHER_LINE })] });
    const end = () => made.write((session) => made.service.endClaims([LINE], session));
    expect(await end()).toEqual({ requestLines: [{ siteRequestLineId: LINE, endedQuantity: 120_000 }] });
    expect(await end()).toEqual({ requestLines: [{ siteRequestLineId: LINE, endedQuantity: 0 }] });
    expect((await made.service.getCheckFigures()).requestLines).toContainEqual({
      siteRequestLineId: OTHER_LINE,
      claimedQuantity: 5000,
    });
  });

  it('endClaims refuses to write without a session', async () => {
    const { service } = await make({ lines: [bought(1000)] });
    await refusesWithoutSession((session) => service.endClaims([LINE], session));
  });

  it('getUnorderedRefill is approved refill of that warehouse and material, less what is ordered', async () => {
    const { service } = await make({
      lines: [
        refill(100_000, { orderedQuantity: 30_000, status: 'PARTLY_ORDERED' }),
        refill(20_000),
        refill(1000, { status: 'DRAFT' }),
        refill(2000, { status: 'SUBMITTED' }),
        refill(4000, { status: 'CANCELLED' }),
        refill(8000, { warehouseId: ELSEWHERE }),
        refill(16_000, { materialId: SAND }),
        bought(32_000, { status: 'APPROVED' }),
        refill(64_000, { status: 'PARTLY_ORDERED', releasedAt: new Date('2026-12-29') }),
      ],
    });
    expect(await service.getUnorderedRefill(WAREHOUSE, CEMENT)).toEqual({ unorderedQuantity: 90_000 });
  });
});
