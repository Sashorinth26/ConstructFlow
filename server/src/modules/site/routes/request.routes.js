// /site-requests (05_API_CONTRACT.md, M3.3). Owner: M3.
import { estimatesSchema, requestChangeSchema, requestSchema } from '@constructflow/shared/src/site/schemas.js';
import { REQUEST_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const version = z.int().positive();
const reason = z.string().trim().max(500).min(1, 'Give a reason.');
const PLACES = ['project', 'site', 'warehouse'];

export function requestRoutes({ siteRequestActions: actions }) {
  const post = (path, name, input, handler, more) => ({
    method: 'post',
    path,
    access: permission(`site.request.${name}`),
    places: PLACES,
    middleware: [validate(input)],
    handler,
    ...more,
  });
  const change = (action, name, more = {}) =>
    post(`/site-requests/:id/${action}`, name, { params, body: z.strictObject({ version, ...more }) }, async (req, res) => {
      answer(req, res, await actions.changeStatus(req.actor, req.valid.params.id, action, req.valid.body, req.id));
    });
  // approve and close take an Idempotency-Key: they change stock or release it.
  const keyed = (action, name, more) =>
    post(
      `/site-requests/:id/${action}`,
      name,
      { params, body: z.strictObject({ version, ...more }) },
      async (req, res) => {
        answer(req, res, await actions[action](req.actor, req.valid.params.id, req.valid.body, req.id, req.repeat));
      },
      { key: true },
    );
  return [
    ...crudRoutes({
      path: '/site-requests',
      permissions: { read: 'site.request.read', write: 'site.request.prepare' },
      scope: {
        places: PLACES,
        of: (request) => ({ project: request.projectId, site: request.siteId, warehouse: request.warehouseId }),
        fields: { project: 'projectId', site: 'siteId', warehouse: 'warehouseId' },
      },
      schemas: {
        update: requestChangeSchema,
        filters: { status: z.enum(Object.keys(REQUEST_STATUSES)).optional(), siteId: id.optional() },
      },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, requestId_) => actions.get(actor, requestId_),
        update: (actor, recordId, input, requestId) => actions.update(actor, recordId, input, requestId),
        remove: (actor, recordId, input, requestId) => actions.remove(actor, recordId, input, requestId),
      },
    }),
    // Not by crudRoutes: the body names the plan; the action checks the places.
    post('/site-requests', 'prepare', { body: requestSchema }, async (req, res) => {
      answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
    }),
    change('submit', 'prepare'),
    keyed('approve', 'approve', { estimates: estimatesSchema.optional() }),
    change('reject', 'approve', { reason }),
    keyed('close', 'close', { reason }),
    change('cancel', 'prepare', { reason }),
  ];
}
