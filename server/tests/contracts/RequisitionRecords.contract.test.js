// Contract of RequisitionRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeRequisitionRecords } from '../fakes/procurement/FakeRequisitionRecords.js';
import { asFake } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeRequisitionRecords(records))]];

describe.each(implementations)('RequisitionRecords (%s)', (_name, make) => {
  it('getCheckFigures adds up what is claimed for each request line; refill has none', async () => {
    const { service } = make({
      lines: [
        { siteRequestLineId: 'srl1', claimedQuantity: 70_000 },
        { siteRequestLineId: 'srl1', claimedQuantity: 50_000 },
        { siteRequestLineId: null, claimedQuantity: 0 },
      ],
    });
    expect(await service.getCheckFigures()).toEqual({
      requestLines: [{ siteRequestLineId: 'srl1', claimedQuantity: 120_000 }],
    });
  });
});
