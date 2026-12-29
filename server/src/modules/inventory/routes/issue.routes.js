// /material-issues and /reservations (05_API_CONTRACT.md, M2.4). Owner: M2.
import { issueChangeSchema, issueSchema, reserveSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { ISSUE_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const version = z.int().positive();
const PLACES = ['project', 'site', 'warehouse'];

export function issueRoutes({ issueActions: actions, reservationActions: reservations }) {
  const post = (path, name, input, handler, more) => ({
    method: 'post',
    path,
    access: permission(name),
    places: PLACES,
    middleware: [validate(input)],
    handler,
    ...more,
  });
  // Dispatching and reversing move stock and money: an Idempotency-Key.
  const keyed = (action, more) =>
    post(
      `/material-issues/:id/${action}`,
      `inventory.issue.${action}`,
      { params, body: z.strictObject({ version, ...more }) },
      async (req, res) => {
        answer(req, res, await actions[action](req.actor, req.valid.params.id, req.valid.body, req.id, req.repeat));
      },
      { key: true },
    );
  return [
    ...crudRoutes({
      path: '/material-issues',
      permissions: { read: 'inventory.issue.read', write: 'inventory.issue.prepare' },
      scope: {
        places: PLACES,
        of: (record) => ({ project: record.projectId, site: record.siteId, warehouse: record.warehouseId }),
        fields: { project: 'projectId', site: 'siteId', warehouse: 'warehouseId' },
      },
      schemas: {
        update: issueChangeSchema,
        filters: { status: z.enum(Object.keys(ISSUE_STATUSES)).optional(), siteRequestId: id.optional() },
      },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, recordId) => actions.get(actor, recordId),
        update: (actor, recordId, input, requestId) => actions.update(actor, recordId, input, requestId),
        remove: (actor, recordId, input, requestId) => actions.remove(actor, recordId, input, requestId),
      },
    }),
    // Not by crudRoutes: the places come from the site request.
    post('/material-issues', 'inventory.issue.prepare', { body: issueSchema }, async (req, res) => {
      answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
    }),
    keyed('dispatch'),
    keyed('reverse', { reason: z.string().trim().max(500).min(1, 'Give a reason.') }),
    {
      method: 'get',
      path: '/reservations/requests/:id',
      access: permission('inventory.stock.read'),
      places: PLACES,
      middleware: [validate({ params })],
      handler: async (req, res) => {
        answer(req, res, await reservations.view(req.actor, req.valid.params.id));
      },
    },
    post(
      '/reservations',
      'inventory.stock.reserve',
      { body: reserveSchema },
      async (req, res) => {
        answer(req, res, await reservations.reserve(req.actor, req.valid.body, req.id, req.repeat));
      },
      { key: true },
    ),
  ];
}
