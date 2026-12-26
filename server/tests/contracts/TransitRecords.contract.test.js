// Contract of TransitRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeTransitRecords } from '../fakes/inventory/FakeTransitRecords.js';
import { asFake, refusesWithoutSession } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeTransitRecords(records))]];
const issue = {
  issueId: 'i1',
  status: 'DISPATCHED',
  lines: [{ issueLineId: 'il1', materialId: 'm1', dispatchedQuantity: 100_000 }],
};
const got = (acceptedQuantity, missingQuantity, missingReason) => [
  { issueLineId: 'il1', acceptedQuantity, missingQuantity, missingReason },
];

describe.each(implementations)('TransitRecords (%s)', (_name, make) => {
  const given = () => {
    const made = make({ issues: [issue] });
    const confirm = (lines) => made.write((session) => made.service.confirmIssue('i1', lines, session));
    return { ...made, confirm };
  };

  it('confirmIssue opens a discrepancy for what is missing, once', async () => {
    const { service, confirm } = given();
    expect(await service.getCheckFigures()).toEqual({ onTheWay: [{ materialId: 'm1', quantity: 100_000 }] });
    expect(await confirm(got(95_000, 5000, 'Not on the vehicle'))).toEqual({
      discrepancies: [{ issueLineId: 'il1', materialId: 'm1', missingQuantity: 5000 }],
    });
    expect(await service.getCheckFigures()).toEqual({ onTheWay: [{ materialId: 'm1', quantity: 5000 }] });
    await expect(confirm(got(100_000, 0))).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it.each([
    ['more than was sent', got(101_000, 0), 'EXCEEDS_REQUEST'],
    ['less than was sent', got(99_000, 0), 'INVALID_INPUT'],
    ['missing goods without a reason', got(95_000, 5000), 'INVALID_INPUT'],
    ['a line left out', [], 'INVALID_INPUT'],
    ['a line of another delivery', [{ issueLineId: 'x', acceptedQuantity: 1, missingQuantity: 0 }], 'NOT_FOUND'],
  ])('confirmIssue refuses %s', async (_case, lines, code) => {
    await expect(given().confirm(lines)).rejects.toMatchObject({ code });
  });

  it('confirmIssue refuses to write without a session', async () => {
    const { service } = given();
    await refusesWithoutSession((session) => service.confirmIssue('i1', got(100_000, 0), session));
  });
});
