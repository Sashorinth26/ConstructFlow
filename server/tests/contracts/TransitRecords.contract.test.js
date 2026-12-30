// Contract of TransitRecords: the fake and the real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { TransitRecords } from '../../src/modules/inventory/index.js';
import { FakeTransitRecords } from '../fakes/inventory/FakeTransitRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';

const [ISSUE, LINE, MATERIAL, REQUEST, REQUEST_LINE, SITE, PROJECT, WAREHOUSE, OTHER] =
  ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => digit.repeat(24));
const id = (value) => new mongoose.Types.ObjectId(value);
const database = contractDatabase();

// The same dispatch, as the real service keeps it.
async function real({ issues: [issue] }) {
  await database.save('materialIssues', 'issueId', [
    {
      issueId: issue.issueId,
      number: 'ISS-2026-0001',
      status: issue.status,
      version: 1,
      siteRequestId: id(REQUEST),
      siteId: id(SITE),
      projectId: id(PROJECT),
      warehouseId: id(WAREHOUSE),
      lines: issue.lines.map((line) => ({
        _id: id(line.issueLineId),
        requestLineId: id(REQUEST_LINE),
        materialId: id(line.materialId),
        material: { code: 'MAT-0001', name: 'Cement', unit: 'BAG', decimals: 0 },
        dispatchedQuantity: line.dispatchedQuantity,
      })),
    },
  ]);
  await database.connection.db.collection('transitDiscrepancies').deleteMany({});
  let taken = 0;
  const numbers = { nextInside: async () => `TD-2026-${(taken += 1)}` };
  const service = new TransitRecords({ connection: database.connection, numbers });
  await service.prepare();
  return database.real(service);
}

const implementations = [
  ['fake', async (records) => asFake(new FakeTransitRecords(records))],
  ['real', real],
];
const issue = {
  issueId: ISSUE,
  status: 'DISPATCHED',
  lines: [{ issueLineId: LINE, materialId: MATERIAL, dispatchedQuantity: 100_000 }],
};
const got = (acceptedQuantity, missingQuantity, missingReason) => [
  { issueLineId: LINE, acceptedQuantity, missingQuantity, missingReason },
];

describe.each(implementations)('TransitRecords (%s)', (_name, make) => {
  const given = async () => {
    const made = await make({ issues: [issue] });
    const confirm = (lines) => made.write((session) => made.service.confirmIssue(ISSUE, lines, session));
    return { ...made, confirm };
  };

  it('confirmIssue opens a discrepancy for what is missing, once', async () => {
    const { service, confirm } = await given();
    expect(await service.getCheckFigures()).toEqual({ onTheWay: [{ materialId: MATERIAL, quantity: 100_000 }] });
    expect(await confirm(got(95_000, 5000, 'Not on the vehicle'))).toEqual({
      discrepancies: [{ issueLineId: LINE, materialId: MATERIAL, missingQuantity: 5000 }],
    });
    expect(await service.getCheckFigures()).toEqual({ onTheWay: [{ materialId: MATERIAL, quantity: 5000 }] });
    await expect(confirm(got(100_000, 0))).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it.each([
    ['more than was sent', got(101_000, 0), 'EXCEEDS_REQUEST'],
    ['less than was sent', got(99_000, 0), 'INVALID_INPUT'],
    ['missing goods without a reason', got(95_000, 5000), 'INVALID_INPUT'],
    ['a line left out', [], 'INVALID_INPUT'],
    ['a line of another delivery', [{ issueLineId: OTHER, acceptedQuantity: 1, missingQuantity: 0 }], 'NOT_FOUND'],
  ])('confirmIssue refuses %s', async (_case, lines, code) => {
    await expect((await given()).confirm(lines)).rejects.toMatchObject({ code });
  });

  it('confirmIssue refuses to write without a session', async () => {
    const { service } = await given();
    await refusesWithoutSession((session) => service.confirmIssue(ISSUE, got(100_000, 0), session));
  });
});
