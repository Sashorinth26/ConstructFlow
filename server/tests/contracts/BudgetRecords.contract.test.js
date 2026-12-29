// Contract of BudgetRecords: the fake and the real service must both pass (T-A06).
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

import { BudgetRecords } from '../../src/modules/finance/index.js';

import { FakeBudgetRecords } from '../fakes/finance/FakeBudgetRecords.js';
import { contractDatabase } from './database.js';
import { asFake, refusesWithoutSession } from './harness.js';


// The other services as BudgetRecords sees them: the cost so far and the commitments.
const position = {
  costingService: { getProjectFigures: async () => ({ projectTotalCostCents: 300_000 }) },
  requestRecords: { getCommitted: async () => ({ committedCents: 200_000 }) },
  orderRecords: {
    getUnbilledDelivery: async () => ({ unbilledCents: 100_000 }),
    getOrderedPrices: async () => ({ lines: [] }),
  },
};
const [PROJECT, OTHER, BUDGET] = ['1', '2', '3'].map((digit) => digit.repeat(24));
const database = contractDatabase();
const implementations = [
  ['fake', async (budgets) => asFake(new FakeBudgetRecords({ ...position, budgets }))],
  [
    'real',
    async ([{ projectId, totalCents }]) => {
      await database.save('budgets', 'budgetId', [
        { budgetId: BUDGET, projectId: new mongoose.Types.ObjectId(projectId), totalCents, status: 'APPROVED' },
      ]);
      const services = { costing: position.costingService, ...position };
      return database.real(new BudgetRecords({ connection: database.connection, ...services }));
    },
  ],
];
const source = { sourceType: 'SR', sourceId: 'sr1' };

describe.each(implementations)('BudgetRecords (%s)', (_name, make) => {
  const given = async () => {
    const made = await make([{ projectId: PROJECT, totalCents: 1_000_000 }]);
    const check = (project, cents) => made.write((s) => made.service.checkAndHold(project, cents, source, s));
    return { ...made, check };
  };

  it('allows up to exactly what is left after cost, commitments and delivery charges', async () => {
    const { check } = await given();
    expect(await check(PROJECT, 400_000)).toEqual({ availableCents: 0 });
    await expect(check(PROJECT, 400_001)).rejects.toMatchObject({ code: 'BUDGET_EXCEEDED', shortfallCents: 1 });
  });

  it('refuses a project without an approved budget', async () => {
    await expect((await given()).check(OTHER, 1)).rejects.toMatchObject({ code: 'WRONG_STATUS' });
  });

  it('checkAndHold refuses to write without a session', async () => {
    const { service } = await given();
    await refusesWithoutSession((session) => service.checkAndHold(PROJECT, 1, source, session));
  });
});

// Only the real service: the fake saves in memory, where nothing happens at the same moment.
describe('BudgetRecords (real), two checks at the same moment', () => {
  it('lets only one of them use the last of the budget', async () => {
    const [, make] = implementations[1];
    await make([{ projectId: PROJECT, totalCents: 1_000_000 }]);
    const commitments = database.connection.db.collection('contractCommitments');
    // Made before the transactions: making a collection inside them is a clash of its own.
    await commitments.insertOne({});
    await commitments.deleteMany({});
    // The commitments are read and saved in the caller's transaction, as for site requests.
    const service = new BudgetRecords({
      connection: database.connection,
      costing: position.costingService,
      orderRecords: position.orderRecords,
      requestRecords: {
        getCommitted: async (projectId, session) => ({
          committedCents: 200_000 + 400_000 * (await commitments.countDocuments({}, { session })),
        }),
      },
    });
    // The first check waits until the second has started, so that the two always overlap.
    let started;
    const bothStarted = new Promise((done) => (started = done));
    let waiting = 2;
    const approve = () =>
      database.connection.transaction(async (session) => {
        await commitments.findOne({}, { session });
        if ((waiting -= 1) === 0) started();
        await bothStarted;
        await service.checkAndHold(PROJECT, 400_000, source, session);
        await commitments.insertOne({}, { session });
      });
    const answers = await Promise.allSettled([approve(), approve()]);
    expect(answers.map((answer) => answer.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(answers.find((answer) => answer.status === 'rejected').reason.code).toBe('BUDGET_EXCEEDED');
    expect(await commitments.countDocuments()).toBe(1);
  });
});
