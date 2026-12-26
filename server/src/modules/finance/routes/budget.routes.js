// /budgets (05_API_CONTRACT.md, M4.1). Owner: M4.
import { budgetChangeSchema, budgetSchema } from '@constructflow/shared/src/finance/schemas.js';
import { BUDGET_STATUSES } from '@constructflow/shared/src/finance/statuses.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const text = z.string().trim().max(500);
const PROJECT = ['project'];
// The version of the budget the person was looking at (D112).
const version = z.int().positive();

export function budgetRoutes({ budgetActions: actions }) {
  // POST /budgets/:id/<action>. Each sends the version; reject and cancel also a reason.
  const change = (action, name, reason) => ({
    method: 'post',
    path: `/budgets/:id/${action}`,
    access: permission(`finance.budget.${name}`),
    places: PROJECT,
    middleware: [validate({ params, body: z.strictObject(reason ? { version, reason } : { version }) })],
    async handler(req, res) {
      const { id: budgetId } = req.valid.params;
      answer(req, res, await actions.changeStatus(req.actor, budgetId, action, req.valid.body, req.id));
    },
  });
  return [
    ...crudRoutes({
      path: '/budgets',
      permissions: { read: 'finance.budget.read', write: 'finance.budget.prepare' },
      scope: {
        places: PROJECT,
        of: (budget) => ({ project: budget.projectId }),
        fields: { project: 'projectId' },
      },
      schemas: {
        create: budgetSchema,
        update: budgetChangeSchema,
        filters: { status: z.enum(Object.keys(BUDGET_STATUSES)).optional(), projectId: id.optional() },
      },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, budgetId) => actions.get(actor, budgetId),
        create: (actor, input, requestId) => actions.create(actor, input, requestId),
        update: (actor, budgetId, input, requestId) => actions.update(actor, budgetId, input, requestId),
        remove: (actor, budgetId, input, requestId) => actions.remove(actor, budgetId, input, requestId),
      },
    }),
    change('submit', 'prepare'),
    change('approve', 'approve'),
    change('reject', 'approve', text.min(1, 'Give a reason.')),
    change('cancel', 'prepare', text.min(1, 'Give a reason.')),
  ];
}
