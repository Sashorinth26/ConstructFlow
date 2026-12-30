// /site-receipts and /site-balances (05_API_CONTRACT.md, M3.4). Owner: M3.
import { SITE_RECEIPT_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import { siteReceiptSchema } from '@constructflow/shared/src/site/schemas.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer, answerList } from '../../../common/http/answer.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { validate } from '../../../common/http/validate.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const PLACES = ['project', 'site', 'warehouse'];
const paging = {
  page: z.coerce.number().int().positive().max(100_000).optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
};

export function siteReceiptRoutes({ siteReceiptActions: actions }) {
  return [
    ...crudRoutes({
      path: '/site-receipts',
      permissions: { read: 'site.receipt.read', write: 'site.receipt.confirm' },
      scope: {
        places: PLACES,
        of: (record) => ({ project: record.projectId, site: record.siteId, warehouse: record.warehouseId }),
        fields: { project: 'projectId', site: 'siteId', warehouse: 'warehouseId' },
      },
      schemas: { filters: { status: z.enum(Object.keys(SITE_RECEIPT_STATUSES)).optional(), materialIssueId: id.optional() } },
      actions: {
        list: (actor, query, places) => actions.list(actor, query, places),
        get: (actor, recordId) => actions.get(actor, recordId),
      },
    }),
    // Not by crudRoutes: the places come from the material issue.
    {
      method: 'post',
      path: '/site-receipts',
      access: permission('site.receipt.confirm'),
      places: PLACES,
      middleware: [validate({ body: siteReceiptSchema })],
      key: true,
      handler: async (req, res) => {
        answer(req, res, await actions.create(req.actor, req.valid.body, req.id, req.repeat), 201);
      },
    },
    {
      method: 'post',
      path: '/site-receipts/:id/reverse',
      access: permission('site.receipt.reverse'),
      places: PLACES,
      middleware: [
        validate({
          params: z.strictObject({ id }),
          body: z.strictObject({ version: z.int().positive(), reason: z.string().trim().min(1, 'Give a reason.').max(500) }),
        }),
      ],
      key: true,
      handler: async (req, res) => {
        answer(req, res, await actions.reverse(req.actor, req.valid.params.id, req.valid.body, req.id, req.repeat));
      },
    },
    {
      method: 'get',
      path: '/site-balances',
      access: permission('site.stock.read'),
      places: ['project', 'site'],
      middleware: [validate({ query: z.strictObject(paging) })],
      handler: async (req, res) => {
        const places = await req.scope.filter({ project: 'projectId', site: 'siteId' });
        answerList(req, res, await actions.balances(req.actor, req.valid.query, places));
      },
    },
  ];
}
