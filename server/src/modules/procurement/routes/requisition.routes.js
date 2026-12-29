// /requisitions (05_API_CONTRACT.md, M1.2). Owner: M1.
import { requisitionChangeSchema, requisitionSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { REQUISITION_SOURCES, REQUISITION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const version = z.int().positive();
const reason = z.string().trim().max(500).min(1, 'Give a reason.');
const PLACES = ['project', 'warehouse'];

export function requisitionRoutes({ requisitionActions: actions }) {
  const post = (path, name, input, handler, more) => ({
    method: 'post',
    path,
    access: permission(`procurement.requisition.${name}`),
    places: PLACES,
    middleware: [validate(input)],
    handler,
    ...more,
  });
  // submit, reject, cancel and release take an Idempotency-Key: they claim or release quantity.
  const keyed = (action, name, more = {}) =>
    post(
      `/requisitions/:id/${action}`,
      name,
      { params, body: z.strictObject({ version, ...more }) },
      async (req, res) => {
        const { id: recordId } = req.valid.params;
        answer(req, res, await actions.changeStatus(req.actor, recordId, action, req.valid.body, req.id, req.repeat));
      },
      { key: true },
    );
  return [
    ...crudRoutes({
      path: '/requisitions',
      permissions: { read: 'procurement.requisition.read', write: 'procurement.requisition.prepare' },
      scope: {
        places: PLACES,
        // A refill has no project.
        of: (record) => ({ project: record.projectId ?? [], warehouse: record.warehouseId }),
        fields: { project: 'projectId', warehouse: 'warehouseId' },
      },
      schemas: {
        update: requisitionChangeSchema,
        filters: {
          status: z.enum(Object.keys(REQUISITION_STATUSES)).optional(),
          sourceType: z.enum(Object.keys(REQUISITION_SOURCES)).optional(),
        },
      },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, recordId) => actions.get(actor, recordId),
        update: (actor, recordId, input, requestId) => actions.update(actor, recordId, input, requestId),
        remove: (actor, recordId, input, requestId) => actions.remove(actor, recordId, input, requestId),
      },
    }),
    // Not by crudRoutes: the places come from the source; the action checks them.
    post('/requisitions', 'prepare', { body: requisitionSchema }, async (req, res) => {
      answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
    }),
    keyed('submit', 'prepare'),
    post('/requisitions/:id/approve', 'approve', { params, body: z.strictObject({ version }) }, async (req, res) => {
      answer(req, res, await actions.approve(req.actor, req.valid.params.id, req.valid.body, req.id));
    }),
    keyed('reject', 'approve', { reason }),
    keyed('cancel', 'approve', { reason }),
    keyed('release', 'approve', {
      reason,
      lineIds: z
        .array(id)
        .min(1, 'Choose at least one line.')
        .max(20)
        .refine((list) => new Set(list).size === list.length, 'A line appears once.'),
    }),
  ];
}
