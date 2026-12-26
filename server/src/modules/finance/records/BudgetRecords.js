// What other modules may ask about budgets (05_API_CONTRACT.md, section 5). Owner: M4.
// Read only.
// NOT BUILT: checkAndHold, the over-budget check. It needs project costs, commitments and
// unbilled delivery charges, which do not exist yet (D111). Its fake remains.
import { isObjectIdOrHexString } from 'mongoose';

import { ConflictError } from '../../../common/errors/errors.js';
import { budgetModel } from '../models/budget.model.js';

export class BudgetRecords {
  #budgets;

  constructor({ connection }) {
    this.#budgets = budgetModel(connection);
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
}
