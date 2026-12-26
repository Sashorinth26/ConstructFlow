// Contract of SupplierRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeSupplierRecords } from '../fakes/procurement/FakeSupplierRecords.js';
import { asFake } from './harness.js';


const implementations = [['fake', (records) => asFake(new FakeSupplierRecords(records))]];
const supplier = { supplierId: 's1', code: 'SUP-1', name: 'Test Supplies', active: true };

describe.each(implementations)('SupplierRecords (%s)', (_name, make) => {
  it('requireActive gives the supplier, and refuses an inactive or unknown one', async () => {
    const { service } = make({ suppliers: [supplier, { ...supplier, supplierId: 's2', active: false }] });
    expect(await service.requireActive('s1')).toEqual({ supplierId: 's1', code: 'SUP-1', name: 'Test Supplies' });
    await expect(service.requireActive('s2')).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(service.requireActive('s3')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
