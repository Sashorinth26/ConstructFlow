// Contract of BudgetRecords: the fake and the real service must both pass (T-A06).
import { describe, expect, it } from 'vitest';

import { FakeBudgetRecords } from '../fakes/finance/FakeBudgetRecords.js';
import { asFake, refusesWithoutSession } from './harness.js';


// The other services as BudgetRecords sees them: the cost so far and the commitments.
const position = {
  costingService: { getProjectFigures: async () => ({ projectTotalCostCents: 300_000 }) },
  requestRecords: { getCommitted: async () => ({ committedCents: 200_000 }) },
  orderRecords: { getUnbilledDelivery: async () => ({ unbilledCents: 100_000 }) },
};
const implementations = [['fake', (budgets) => asFake(new FakeBudgetRecords({ ...position, budgets }))]];
const source = { sourceType: 'SR', sourceId: 'sr1' };

describe.each(implementations)('BudgetRecords (%s)', (_name, make) => {
  const given = () => {
    const made = make([{ projectId: 'p1', totalCents: 1_000_000 }]);
    const check = (project, cents) => made.write((s) => made.service.checkAndHold(project, cents, source, s));
    return { ...made, check };
  };

  it('allows up to exactly what is left after cost, commitments and delivery charges', async () => {
    const { check } = given();
    expect(await check('p1', 400_000)).toEqual({ availableCents: 0 });
    await expect(check('p1', 400_001)).rejects.toMatchObject({ code: 'BUDGET_EXCEEDED', shortfallCents: 1 });
  });

  it('refuses a project without an approved budget', async () => {
    await expect(given().check('p2', 1)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it('checkAndHold refuses to write without a session', async () => {
    const { service } = given();
    await refusesWithoutSession((session) => service.checkAndHold('p1', 1, source, session));
  });
});
