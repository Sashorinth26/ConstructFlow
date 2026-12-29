// Fake of BudgetRecords (05_API_CONTRACT.md, section 5). Owner: M4. Deleted at IC2.
import { ConflictError } from '../../../src/common/errors/errors.js';
import { requireSession } from '../fake.js';

export class FakeBudgetRecords {
  // costingService, requestRecords, orderRecords: what the budget position is made of
  // (design/08, section 13). budgets: { projectId, totalCents } of APPROVED budgets.
  constructor({ costingService, requestRecords, orderRecords, budgets = [] }) {
    this.costing = costingService;
    this.requests = requestRecords;
    this.orders = orderRecords;
    this.budgets = budgets;
  }

  // In: project. Out: { budgetId, totalCents } of the APPROVED budget.
  // Errors: WRONG_STATUS without one.
  async requireApprovedBudget(projectId) {
    const budget = this.budgets.find((b) => b.projectId === projectId);
    if (!budget) throw new ConflictError('WRONG_STATUS', 'This project has no approved budget.');
    return { budgetId: budget.budgetId, totalCents: budget.totalCents };
  }

  // In: project, the cents about to be committed, source { sourceType, sourceId }.
  // Out: { availableCents } left after them. Never called for a refill order (D64).
  // Errors: BUDGET_EXCEEDED, with error.shortfallCents; WRONG_STATUS without an approved budget.
  async checkAndHold(projectId, extraCents, source, session) {
    requireSession(session);
    const budget = this.budgets.find((b) => b.projectId === projectId);
    if (!budget) throw new ConflictError('WRONG_STATUS', 'This project has no approved budget.');
    const figures = await this.costing.getProjectFigures(projectId, session);
    const ordered = (await this.orders.getOrderedPrices(projectId, session)).lines;
    const committed = await this.requests.getCommitted(projectId, session, ordered);
    const delivery = await this.orders.getUnbilledDelivery(projectId, session);
    const left =
      budget.totalCents - figures.projectTotalCostCents - committed.committedCents - delivery.unbilledCents - extraCents;
    if (left < 0) {
      const error = new ConflictError('BUDGET_EXCEEDED', 'This is more than the budget has left.');
      error.shortfallCents = -left;
      throw error;
    }
    return { availableCents: left };
  }
}
