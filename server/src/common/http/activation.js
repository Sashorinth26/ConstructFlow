// The two addresses that switch a record off and on. Owner: M2.
import { deactivateSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { z } from 'zod';

import { permission } from '../auth/access.js';
import { answer } from './answer.js';
import { validate } from './validate.js';

const params = z.strictObject({ id: z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.') });

// manage: the permission name. check: what else must be true, for example the user's places.
export function activationRoutes({ path, manage, places, actions, check = async () => {} }) {
  const route = (action, body, work) => ({
    method: 'post',
    path: `${path}/:id/${action}`,
    access: permission(manage),
    places,
    middleware: [validate({ params, body })],
    async handler(req, res) {
      await check(req);
      answer(req, res, await work(req));
    },
  });
  return [
    route('deactivate', deactivateSchema, (req) =>
      actions.deactivate(req.actor, req.valid.params.id, req.valid.body.reason, req.id),
    ),
    route('activate', z.strictObject({}).optional(), (req) =>
      actions.activate(req.actor, req.valid.params.id, req.id),
    ),
  ];
}
