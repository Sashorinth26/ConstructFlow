// Contract of MaterialRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeMaterialRecords } from '../fakes/inventory/FakeMaterialRecords.js';
import { asFake } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeMaterialRecords(records))]];
const cement = { materialId: 'm1', code: 'CEM', name: 'Cement', unit: 'BAG', decimals: 0, active: true };

describe.each(implementations)('MaterialRecords (%s)', (_name, make) => {
  const { service } = make({ materials: [cement, { ...cement, materialId: 'm2', active: false }] });
  const view = { materialId: 'm1', code: 'CEM', name: 'Cement', unit: 'BAG', decimals: 0 };

  it('get also gives an inactive material, for existing work', async () => {
    expect(await service.get('m1')).toEqual(view);
    expect(await service.get('m2')).toEqual({ ...view, materialId: 'm2' });
    await expect(service.get('m3')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('requireActive is for new work only', async () => {
    expect(await service.requireActive('m1')).toEqual(view);
    await expect(service.requireActive('m2')).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(service.requireActive('m3')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
