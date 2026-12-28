// /quotations and the comparison of a request (05_API_CONTRACT.md, M1.3, M1.4). Owner: M1.
import { quotationChangeSchema, quotationSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { QUOTATION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import { z } from 'zod';

import { noPlace, permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const version = z.int().positive();
const reason = z.string().trim().max(500);

export function quotationRoutes({ quotationActions: actions }) {
  const scope = noPlace('Only roles that see all purchasing have access to quotations.');
  const route = (method, path, name, input, handler) => ({
    method,
    path,
    access: permission(`procurement.quotation.${name}`),
    places: scope,
    middleware: [validate(input)],
    handler,
  });
  const step = (action, name, more = {}) =>
    route('post', `/quotations/:id/${action}`, name, { params, body: z.strictObject({ version, ...more }) }, async (req, res) => {
      answer(req, res, await actions.changeStatus(req.actor, req.valid.params.id, action, req.valid.body, req.id));
    });
  return [
    ...crudRoutes({
      path: '/quotations',
      permissions: { read: 'procurement.quotation.read', write: 'procurement.quotation.record' },
      scope,
      schemas: {
        create: quotationSchema,
        update: quotationChangeSchema,
        filters: { status: z.enum(Object.keys(QUOTATION_STATUSES)).optional(), rfqId: id.optional() },
      },
      actions: {
        list: (actor, query) => actions.list(actor, query),
        get: (actor, recordId) => actions.get(actor, recordId),
        create: (actor, input, requestId) => actions.create(actor, input, requestId),
        update: (actor, recordId, input, requestId) => actions.update(actor, recordId, input, requestId),
        remove: (actor, recordId, input, requestId) => actions.remove(actor, recordId, input, requestId),
      },
    }),
    step('record', 'record'),
    step('withdraw', 'record', { reason: reason.min(1, 'Give a reason.') }),
    // A reason is needed only for an offer that is not ranked first: the action decides.
    step('select', 'select', { reason: reason.optional() }),
    route('get', '/rfqs/:id/comparison', 'read', { params }, async (req, res) => {
      answer(req, res, await actions.comparison(req.actor, req.valid.params.id));
    }),
  ];
}
