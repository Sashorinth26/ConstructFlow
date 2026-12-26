// /stock-balances, /opening-stock and /stock-movements (05_API_CONTRACT.md, M2.2). Owner: M2.
import { levelsSchema, openingStockSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { validate } from '../../../common/http/validate.js';
import { stockController } from '../controllers/stock.controller.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const reason = z.strictObject({ reason: z.string().trim().min(1, 'Give a reason.').max(500) });
const query = z.strictObject({
  page: z.coerce.number().int().positive().max(100_000).optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
  warehouseId: id.optional(),
  materialId: id.optional(),
});

export function stockRoutes({ stockActions }) {
  const controller = stockController(stockActions);
  const route = (method, path, name, handler, input, more) => ({
    method,
    path,
    access: permission(`inventory.stock.${name}`),
    places: ['warehouse'],
    middleware: [validate(input)],
    handler: controller[handler],
    ...more,
  });
  // "key": the Idempotency-Key makes a repeated request count once.
  return [
    route('get', '/stock-balances', 'read', 'list', { query }),
    route('put', '/stock-balances/settings', 'configure', 'levels', { body: levelsSchema }),
    route('get', '/stock-balances/:id', 'read', 'get', { params }),
    route('get', '/stock-movements', 'read', 'movements', { query }),
    route('post', '/opening-stock', 'configure', 'opening', { body: openingStockSchema }, { key: true }),
    route('post', '/opening-stock/:id/reverse', 'configure', 'reverseOpening', { params, body: reason }, { key: true }),
  ];
}
