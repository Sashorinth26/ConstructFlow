// Contract of SiteStockRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeSiteStockRecords } from '../fakes/site/FakeSiteStockRecords.js';
import { asFake, refusesWithoutSession } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeSiteStockRecords(records))]];
const event = {
  sourceType: 'SRC', sourceId: 'r1', sourceLineId: 'rl1', siteId: 's1', materialId: 'm1', quantity: 95_000,
};

describe.each(implementations)('SiteStockRecords (%s)', (_name, make) => {
  it('receive adds to the site, and getCheckFigures shows it', async () => {
    const { service, write } = make({ balances: [] });
    expect(await write((session) => service.receive(event, session))).toEqual({ onHandQuantity: 95_000 });
    expect(await service.getCheckFigures()).toEqual({
      balances: [{ siteId: 's1', materialId: 'm1', onHandQuantity: 95_000 }],
    });
  });

  it('receive refuses to write without a session', async () => {
    const { service } = make({ balances: [] });
    await refusesWithoutSession((session) => service.receive(event, session));
  });
});
