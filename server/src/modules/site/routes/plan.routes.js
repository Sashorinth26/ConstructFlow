// /material-plans (05_API_CONTRACT.md, M3.2). Owner: M3.
import { planChangeSchema, planSchema } from '@constructflow/shared/src/site/schemas.js';
import { PLAN_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const version = z.int().positive();
const reason = z.string().trim().max(500).min(1, 'Give a reason.');
const PLACES = ['project', 'site'];

export function planRoutes({ materialPlanActions: actions }) {
  const post = (path, name, input, handler) => ({
    method: 'post',
    path,
    access: permission(`site.plan.${name}`),
    places: PLACES,
    middleware: [validate(input)],
    handler,
  });
  const change = (action, name, more = {}) =>
    post(`/material-plans/:id/${action}`, name, { params, body: z.strictObject({ version, ...more }) }, async (req, res) => {
      answer(req, res, await actions.changeStatus(req.actor, req.valid.params.id, action, req.valid.body, req.id));
    });
  return [
    ...crudRoutes({
      path: '/material-plans',
      permissions: { read: 'site.plan.read', write: 'site.plan.prepare' },
      scope: {
        places: PLACES,
        of: (plan) => ({ project: plan.projectId, site: plan.siteId }),
        fields: { project: 'projectId', site: 'siteId' },
      },
      schemas: {
        update: planChangeSchema,
        filters: { status: z.enum(Object.keys(PLAN_STATUSES)).optional(), siteId: id.optional() },
      },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, planId) => actions.get(actor, planId),
        update: (actor, planId, input, requestId) => actions.update(actor, planId, input, requestId),
        remove: (actor, planId, input, requestId) => actions.remove(actor, planId, input, requestId),
      },
    }),
    // Not by crudRoutes: the body names the site only; the action checks the place.
    post('/material-plans', 'prepare', { body: planSchema }, async (req, res) => {
      answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
    }),
    change('submit', 'prepare'),
    change('approve', 'approve'),
    change('reject', 'approve', { reason }),
    change('cancel', 'prepare', { reason }),
  ];
}
