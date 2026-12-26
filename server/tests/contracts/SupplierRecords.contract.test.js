// Contract of SupplierRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { SupplierRecords } from '../../src/modules/procurement/index.js';
import { FakeSupplierRecords } from '../fakes/procurement/FakeSupplierRecords.js';
import { contractDatabase } from './database.js';

const [S1, S2, S3] = ['1', '2', '3'].map((digit) => digit.repeat(24));
const database = contractDatabase();
const supplier = { supplierId: S1, code: 'SUP-1', name: 'Test Supplies', active: true };

const implementations = [
  ['fake', async (records) => new FakeSupplierRecords(records)],
  [
    'real',
    async ({ suppliers }) => {
      await database.save('suppliers', 'supplierId', suppliers);
      return new SupplierRecords({ connection: database.connection });
    },
  ],
];

describe.each(implementations)('SupplierRecords (%s)', (_name, make) => {
  it('requireActive gives the supplier, and refuses an inactive or unknown one', async () => {
    const service = await make({
      suppliers: [supplier, { ...supplier, supplierId: S2, code: 'SUP-2', name: 'Old Supplies', active: false }],
    });
    expect(await service.requireActive(S1)).toEqual({ supplierId: S1, code: 'SUP-1', name: 'Test Supplies' });
    await expect(service.requireActive(S2)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    await expect(service.requireActive(S3)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
