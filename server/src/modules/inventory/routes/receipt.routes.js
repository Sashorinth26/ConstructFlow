// /goods-receipts (05_API_CONTRACT.md, M2.3). Owner: M2.
import { receiptChangeSchema, receiptSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { RECEIPT_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const version = z.int().positive();
const PLACES = ['warehouse'];

export function receiptRoutes({ receiptActions: actions }) {
  const post = (path, name, input, handler, more) => ({
    method: 'post',
    path,
    access: permission(`inventory.receipt.${name}`),
    places: PLACES,
    middleware: [validate(input)],
    handler,
    ...more,
  });
  // Posting and reversing move stock and money: an Idempotency-Key.
  const keyed = (action, name, more) =>
    post(
      `/goods-receipts/:id/${action}`,
      name,
      { params, body: z.strictObject({ version, ...more }) },
      async (req, res) => {
        answer(req, res, await actions[action](req.actor, req.valid.params.id, req.valid.body, req.id, req.repeat));
      },
      { key: true },
    );
  return [
    ...crudRoutes({
      path: '/goods-receipts',
      permissions: { read: 'inventory.receipt.read', write: 'inventory.receipt.prepare' },
      scope: {
        places: PLACES,
        of: (record) => ({ warehouse: record.warehouseId }),
        fields: { warehouse: 'warehouseId' },
      },
      schemas: {
        update: receiptChangeSchema,
        filters: {
          status: z.enum(Object.keys(RECEIPT_STATUSES)).optional(),
          purchaseOrderId: id.optional(),
        },
      },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, recordId) => actions.get(actor, recordId),
        update: (actor, recordId, input, requestId) => actions.update(actor, recordId, input, requestId),
        remove: (actor, recordId, input, requestId) => actions.remove(actor, recordId, input, requestId),
      },
    }),
    // Not by crudRoutes: the warehouse comes from the order.
    post('/goods-receipts', 'prepare', { body: receiptSchema }, async (req, res) => {
      answer(req, res, await actions.create(req.actor, req.valid.body, req.id), 201);
    }),
    keyed('post', 'post'),
    keyed('reverse', 'reverse', { reason: z.string().trim().max(500).min(1, 'Give a reason.') }),
  ];
}
