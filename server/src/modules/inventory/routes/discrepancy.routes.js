// /transit-discrepancies (05_API_CONTRACT.md, M2.4). Owner: M2.
import { decisionSchema, foundSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { DISCREPANCY_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const params = z.strictObject({ id });
const PLACES = ['project', 'site', 'warehouse'];
const reverseSchema = z.strictObject({
  version: z.int().positive(),
  reason: z.string().trim().min(1, 'Give a reason.').max(500),
});

export function discrepancyRoutes({ discrepancyActions: actions }) {
  // Every step moves stock, a request or value: an Idempotency-Key.
  const step = (address, name, body, method) => ({
    method: 'post',
    path: `/transit-discrepancies/:id/${address}`,
    access: permission(`inventory.discrepancy.${name}`),
    places: PLACES,
    middleware: [validate({ params, body })],
    key: true,
    handler: async (req, res) => {
      answer(req, res, await actions[method](req.actor, req.valid.params.id, req.valid.body, req.id, req.repeat));
    },
  });
  return [
    ...crudRoutes({
      path: '/transit-discrepancies',
      permissions: { read: 'inventory.discrepancy.read', write: 'inventory.discrepancy.decide' },
      scope: {
        places: PLACES,
        of: (record) => ({ project: record.projectId, site: record.siteId, warehouse: record.warehouseId }),
        fields: { project: 'projectId', site: 'siteId', warehouse: 'warehouseId' },
      },
      schemas: { filters: { status: z.enum(Object.keys(DISCREPANCY_STATUSES)).optional() } },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, recordId) => actions.get(actor, recordId),
      },
    }),
    step('confirm-found', 'confirmFound', foundSchema, 'confirmFound'),
    step('decide', 'decide', decisionSchema, 'decide'),
    step('reverse', 'reverse', reverseSchema, 'reverse'),
  ];
}
