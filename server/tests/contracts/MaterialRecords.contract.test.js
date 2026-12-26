// Contract of MaterialRecords: the fake and the real service must both pass (T-A06).
import { beforeAll, describe, expect, it } from 'vitest';

import { MaterialRecords } from '../../src/modules/inventory/index.js';
import { FakeMaterialRecords } from '../fakes/inventory/FakeMaterialRecords.js';
import { contractDatabase } from './database.js';
import { asFake } from './harness.js';

const [M1, M2, M3] = ['1', '2', '3'].map((digit) => digit.repeat(24));
const database = contractDatabase();

const implementations = [
  ['fake', async (records) => asFake(new FakeMaterialRecords(records))],
  [
    'real',
    async ({ materials }) => {
      await database.save('materials', 'materialId', materials);
      return { service: new MaterialRecords({ connection: database.connection }) };
    },
  ],
];

const cement = { materialId: M1, code: 'CEM', name: 'Cement', unit: 'BAG', decimals: 0, active: true };

describe.each(implementations)('MaterialRecords (%s)', (_name, make) => {
  let service;
  beforeAll(async () => {
    ({ service } = await make({ materials: [cement, { ...cement, materialId: M2, code: 'OLD', name: 'Old cement', active: false }] }));
  });
  const view = { materialId: M1, code: 'CEM', name: 'Cement', unit: 'BAG', decimals: 0 };

  it('get also gives an inactive material, for existing work', async () => {
    expect(await service.get(M1)).toEqual(view);
    expect(await service.get(M2)).toEqual({ ...view, materialId: M2, code: 'OLD', name: 'Old cement' });
    await expect(service.get(M3)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(service.get('not-an-id')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('requireActive is for new work only', async () => {
    expect(await service.requireActive(M1)).toEqual(view);
    await expect(service.requireActive(M2)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(service.requireActive(M3)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
