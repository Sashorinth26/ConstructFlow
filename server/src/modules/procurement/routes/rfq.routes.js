// /rfqs (05_API_CONTRACT.md, M1.3). Owner: M1.
import { rfqChangeSchema, rfqSchema, weightsSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { z } from 'zod';

import { noPlace, permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const version = z.int().positive();
const reason = z.string().trim().max(500).min(1, 'Give a reason.');

export function rfqRoutes({ rfqActions: actions }) {
  const scope = noPlace('Only roles that see all purchasing have access to requests for quotation.');
  const route = (method, path, name, input, handler) => ({
    method,
    path,
    access: permission(`procurement.rfq.${name}`),
    places: scope,
    middleware: [validate(input)],
    handler,
  });
  const step = (action, more = {}) =>
    route('post', `/rfqs/:id/${action}`, 'manage', { params, body: z.strictObject({ version, ...more }) }, async (req, res) => {
      answer(req, res, await actions.changeStatus(req.actor, req.valid.params.id, action, req.valid.body, req.id));
    });
  return [
    ...crudRoutes({
      path: '/rfqs',
      permissions: { read: 'procurement.rfq.read', write: 'procurement.rfq.manage' },
      scope,
      schemas: {
        create: rfqSchema,
        update: rfqChangeSchema,
        filters: { status: z.enum(Object.keys(RFQ_STATUSES)).optional(), requisitionId: id.optional() },
      },
      actions: {
        list: (actor, query) => actions.list(actor, query),
        get: (actor, recordId) => actions.get(actor, recordId),
        create: (actor, input, requestId) => actions.create(actor, input, requestId),
        update: (actor, recordId, input, requestId) => actions.update(actor, recordId, input, requestId),
        remove: (actor, recordId, input, requestId) => actions.remove(actor, recordId, input, requestId),
      },
    }),
    step('send'),
    step('close', { reason }),
    step('cancel', { reason }),
    route('put', '/rfqs/:id/weights', 'setWeights', { params, body: weightsSchema }, async (req, res) => {
      answer(req, res, await actions.setWeights(req.actor, req.valid.params.id, req.valid.body, req.id));
    }),
  ];
}
