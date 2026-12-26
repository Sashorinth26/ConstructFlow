// What other modules may ask about budgets (05_API_CONTRACT.md, section 5). Owner: M4.
// NOT BUILT: overrides. Unbilled delivery charges are 0 until purchase orders exist: then
// M1's service is given as orderRecords.
import { Money } from '@constructflow/shared/src/money.js';
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError } from '../../../common/errors/errors.js';
import { budgetModel } from '../models/budget.model.js';

export class BudgetRecords {
  #budgets;

  #costing;
  #requests;
  #orders;

  constructor({ connection, costing, requestRecords, orderRecords }) {
    this.#budgets = budgetModel(connection);
    this.#costing = costing;
    this.#requests = requestRecords;
    this.#orders = orderRecords;
  }

  // In: budget. Out: its project's ID, or null when there is no such budget.
  async projectOf(budgetId) {
    const budget =
      isObjectIdOrHexString(budgetId) && (await this.#budgets.findById(budgetId).select('projectId').lean());
    return budget ? String(budget.projectId) : null;
  }

  // In: project, and the session of the caller's transaction when it has one.
  // Out: { budgetId, totalCents } of the APPROVED budget.
  // Errors: WRONG_STATUS without an approved budget (D64).
  async requireApprovedBudget(projectId, session) {
    const budget =
      isObjectIdOrHexString(projectId) &&
      (await this.#budgets.findOne({ projectId, status: 'APPROVED' }).session(session ?? null).lean());
    if (!budget) throw new ConflictError('WRONG_STATUS', 'This project has no approved budget.');
    return { budgetId: String(budget._id), totalCents: budget.totalCents };
  }

  // In: project. Out: { budgetId, totalCents, committedCents, usedCents, availableCents }
  // of the APPROVED budget (design/08, section 13). "used" is cost, expenses, commitments
  // and delivery charges. Read only. Errors: WRONG_STATUS without an approved budget.
  async getPosition(projectId, session) {
    const { budgetId, totalCents } = await this.requireApprovedBudget(projectId, session);
    const figures = await this.#costing.getProjectFigures(projectId, session);
    const { committedCents } = await this.#requests.getCommitted(projectId, session);
    const unbilled = (await this.#orders?.getUnbilledDelivery(projectId, session))?.unbilledCents ?? 0;
    const usedCents = figures.projectTotalCostCents + committedCents + unbilled;
    return { budgetId, totalCents, committedCents, usedCents, availableCents: totalCents - usedCents };
  }

  // In: project, the cents about to be committed, source { sourceType, sourceId }.
  // Out: { availableCents } left after them. Never called for a refill order (D64).
  // Errors: BUDGET_EXCEEDED, with error.shortfallCents; WRONG_STATUS without an approved budget.
  async checkAndHold(projectId, extraCents, source, session) {
    if (!session?.inTransaction()) throw new Error('checkAndHold needs the session of an open transaction.');
    // First: another check of the same budget at the same moment now has to wait and repeat.
    await this.#budgets.updateOne({ projectId, status: 'APPROVED' }, { $inc: { checkNumber: 1 } }, { session });
    const { availableCents } = await this.getPosition(projectId, session);
    const left = availableCents - extraCents;
    if (left < 0) {
      const error = new ConflictError(
        'BUDGET_EXCEEDED',
        `This is more than the budget has left. Short by LKR ${Money.fromCents(-left).toText()}.`,
      );
      error.shortfallCents = -left;
      throw error;
    }
    return { availableCents: left };
  }
}
