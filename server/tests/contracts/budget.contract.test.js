// The part of BudgetRecords that is built: reading the approved budget. The fake and the
// real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { BudgetRecords } from '../../src/modules/finance/index.js';
import { FakeBudgetRecords } from '../fakes/finance/FakeBudgetRecords.js';
import { contractDatabase } from './database.js';

const [B1, B2, P1, P2, P3] = ['1', '2', '3', '4', '5'].map((digit) => digit.repeat(24));
const database = contractDatabase();
const approved = { budgetId: B1, projectId: P1, totalCents: 1_000_000, status: 'APPROVED' };
const draft = { budgetId: B2, projectId: P2, totalCents: 500, status: 'DRAFT' };

describe.each([
  ['fake', async () => new FakeBudgetRecords({ budgets: [approved] })],
  [
    'real',
    async () => {
      const asStored = (budget) => ({ ...budget, projectId: new mongoose.Types.ObjectId(budget.projectId) });
      await database.save('budgets', 'budgetId', [approved, draft].map(asStored));
      return new BudgetRecords({ connection: database.connection });
    },
  ],
])('BudgetRecords.requireApprovedBudget (%s)', (_name, make) => {
  it('gives the approved budget, and refuses a project without one', async () => {
    const service = await make();
    expect(await service.requireApprovedBudget(P1)).toEqual({ budgetId: B1, totalCents: 1_000_000 });
    for (const project of [P2, P3]) {
      await expect(service.requireApprovedBudget(project)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
    }
  });
});
