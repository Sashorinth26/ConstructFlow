// User management and the audit log (05_API_CONTRACT.md). Owner: M1.
import { emailField } from '@constructflow/shared/src/authSchemas.js';
import { ROLES } from '@constructflow/shared/src/roles.js';
import { z } from 'zod';

import { answer } from '../http/answer.js';
import { validate } from '../http/validate.js';
import { noPlace, permission } from './access.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const idParams = z.strictObject({ id });

const fields = {
  name: z.string().trim().min(1).max(100),
  email: emailField,
  roles: z.array(z.enum(ROLES)).min(1).max(ROLES.length),
  projectIds: z.array(id).max(200),
  siteIds: z.array(id).max(200),
  warehouseIds: z.array(id).max(200),
};
const createBody = z.strictObject({
  ...fields,
  projectIds: fields.projectIds.optional(),
  siteIds: fields.siteIds.optional(),
  warehouseIds: fields.warehouseIds.optional(),
});
const updateBody = z.strictObject({
  version: z.int().positive(),
  ...Object.fromEntries(Object.entries(fields).map(([name, schema]) => [name, schema.optional()])),
});
const reasonBody = z.strictObject({ reason: z.string().trim().min(1).max(500) });

const page = {
  page: z.coerce.number().int().positive().max(100_000).optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
};
const userQuery = z.strictObject({
  ...page,
  sort: z.enum(['name', '-name', 'email', '-email']).optional(),
  search: z.string().max(100).optional(),
  role: z.enum(ROLES).optional(),
  active: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});
const auditQuery = z.strictObject({
  ...page,
  userId: id.optional(),
  recordId: id.optional(),
  recordType: z.string().max(50).optional(),
  action: z.string().max(100).optional(),
  result: z.enum(['SUCCESS', 'REFUSED', 'FAILED']).optional(),
});

const answerList = (req, res, { items, ...counts }) =>
  res.json({ data: items, meta: { requestId: req.id, ...counts } });

export function userRoutes({ userActions, audit }) {
  const manage = {
    access: permission('shared.user.manage'),
    places: noPlace('A user account belongs to no project, site or warehouse.'),
  };
  // One action on one user.
  const action = (path, schema, work) => ({
    ...manage,
    method: 'post',
    path: `/users/:id/${path}`,
    middleware: [validate({ params: idParams, body: schema })],
    async handler(req, res) {
      answer(req, res, await work(req.actor, req.valid.params.id, req.valid.body, req.id));
    },
  });
  const noBody = z.strictObject({}).optional();

  return [
    {
      ...manage,
      method: 'get',
      path: '/users',
      middleware: [validate({ query: userQuery })],
      async handler(req, res) {
        answerList(req, res, await userActions.list(req.valid.query));
      },
    },
    {
      ...manage,
      method: 'get',
      path: '/users/:id',
      middleware: [validate({ params: idParams })],
      async handler(req, res) {
        answer(req, res, await userActions.get(req.valid.params.id));
      },
    },
    {
      ...manage,
      method: 'post',
      path: '/users',
      middleware: [validate({ body: createBody })],
      async handler(req, res) {
        answer(req, res, await userActions.create(req.actor, req.valid.body, req.id), 201);
      },
    },
    {
      ...manage,
      method: 'patch',
      path: '/users/:id',
      middleware: [validate({ params: idParams, body: updateBody })],
      async handler(req, res) {
        answer(req, res, await userActions.update(req.actor, req.valid.params.id, req.valid.body, req.id));
      },
    },
    action('reset-password', noBody, (actor, userId, body, requestId) =>
      userActions.resetPassword(actor, userId, requestId),
    ),
    action('deactivate', reasonBody, (actor, userId, body, requestId) =>
      userActions.deactivate(actor, userId, body.reason, requestId),
    ),
    action('activate', noBody, (actor, userId, body, requestId) =>
      userActions.activate(actor, userId, requestId),
    ),
    {
      access: permission('shared.audit.read'),
      places: noPlace('The administrator and the auditor read the whole log (design/03).'),
      method: 'get',
      path: '/audit-logs',
      middleware: [validate({ query: auditQuery })],
      async handler(req, res) {
        answerList(req, res, await audit.list(req.valid.query));
      },
    },
  ];
}
