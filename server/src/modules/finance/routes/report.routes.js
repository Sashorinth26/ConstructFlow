// /reports/finance (05_API_CONTRACT.md, M4). Owner: M4.
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { answer } from '../../../common/http/answer.js';
import { validate } from '../../../common/http/validate.js';

export function financeReportRoutes({ stockValueReport }) {
  return [
    {
      method: 'get',
      path: '/reports/finance/stock-value',
      access: permission('finance.cost.read'),
      places: ['warehouse'],
      middleware: [validate({ query: z.strictObject({}) })],
      async handler(req, res) {
        answer(req, res, await stockValueReport.run(req.actor));
      },
    },
  ];
}
