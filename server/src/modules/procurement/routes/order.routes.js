// /purchase-orders (05_API_CONTRACT.md, M1.5). Owner: M1.
import { orderChangeSchema, orderSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { ORDER_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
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

export function orderRoutes({ orderActions: actions }) {
  const post = (path, name, input, handler, more) => ({
    method: 'post',
    path,
    access: permission(`procurement.order.${name}`),
    places: PLACES,
    middleware: [validate(input)],
    handler,
    ...more,
  });
  const step = (action, name, more = {}) =>
    post(`/purchase-orders/:id/${action}`, name, { params, body: z.strictObject({ version, ...more }) }, async (req, res) => {
      answer(req, res, await actions.changeStatus(req.actor, req.valid.params.id, action, req.valid.body, req.id));
    });
  // issue, close-short and cancel change quantities and commitments: an Idempotency-Key.
  const keyed = (action, name, more, method) =>
    post(
      `/purchase-orders/:id/${action}`,
      name,
      { params, body: z.strictObject({ version, ...more }) },
      async (req, res) => {
        answer(req, res, await actions[method](req.actor, req.valid.params.id, req.valid.body, req.id, req.repeat));
      },
      { key: true },
    );
  return [
    ...crudRoutes({
      path: '/purchase-orders',
      permissions: { read: 'procurement.order.read', write: 'procurement.order.prepare' },
      scope: {
        places: PLACES,
        // A refill has no project.
        of: (record) => ({ project: record.projectId ?? [], warehouse: record.warehouseId }),
        fields: { project: 'projectId', warehouse: 'warehouseId' },
      },
      schemas: {
        update: orderChangeSchema,
        filters: {
          status: z.enum(Object.keys(ORDER_STATUSES)).optional(),
          requisitionId: id.optional(),
          quotationId: id.optional(),
        },
      },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, recordId) => actions.get(actor, recordId),
        update: (actor, recordId, input, requestId) => actions.update(actor, recordId, input, requestId),
        remove: (actor, recordId, input, requestId) => actions.remove(actor, recordId, input, requestId),
      },
    }),
    // Not by crudRoutes: the places come from the quotation's requisition.
    post('/purchase-orders', 'prepare', { body: orderSchema }, async (req, res) => {
      answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
    }),
    step('submit', 'prepare'),
    step('approve', 'approve'),
    step('reject', 'approve', { reason }),
    // The note is needed only when the quotation has expired: the action decides.
    keyed('issue', 'issue', { priceNote: z.string().trim().max(500).optional() }, 'issue'),
    keyed('close-short', 'close', { reason, lineIds: z.array(id).min(1, 'Choose a line.').max(20) }, 'closeShort'),
    keyed('cancel', 'close', { reason }, 'cancel'),
  ];
}
