// Contract of SiteStockRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { SiteStockRecords } from '../../src/modules/site/index.js';
import { FakeSiteStockRecords } from '../fakes/site/FakeSiteStockRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';

const [SITE, MATERIAL, RECEIPT, LINE] = ['1', '2', '3', '4'].map((digit) => digit.repeat(24));
const database = contractDatabase();

async function real() {
  await database.connection.db.collection('siteBalances').deleteMany({});
  const service = new SiteStockRecords({ connection: database.connection });
  await service.prepare();
  return database.real(service);
}

const implementations = [
  ['fake', async (records) => asFake(new FakeSiteStockRecords(records))],
  ['real', real],
];
const event = {
  sourceType: 'SRC', sourceId: RECEIPT, sourceLineId: LINE, siteId: SITE, materialId: MATERIAL, quantity: 95_000,
};

describe.each(implementations)('SiteStockRecords (%s)', (_name, make) => {
  it('receive adds to the site, and getCheckFigures shows it', async () => {
    const { service, write } = await make({ balances: [] });
    expect(await write((session) => service.receive(event, session))).toEqual({ onHandQuantity: 95_000 });
    expect(await service.getCheckFigures()).toEqual({
      balances: [{ siteId: SITE, materialId: MATERIAL, onHandQuantity: 95_000 }],
    });
  });

  it('receive refuses to write without a session', async () => {
    const { service } = await make({ balances: [] });
    await refusesWithoutSession((session) => service.receive(event, session));
  });
});
