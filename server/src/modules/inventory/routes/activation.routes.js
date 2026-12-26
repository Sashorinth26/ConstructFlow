// The two addresses that switch a record off and on. Owner: M2.
import { deactivateSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { z } from 'zod';

import { permission } from '../../../common/auth/access.js';
import { validate } from '../../../common/http/validate.js';

const params = z.strictObject({ id: z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.') });

export function activationRoutes({ path, manage, places, controller }) {
  const route = (action, body) => ({
    method: 'post',
    path: `${path}/:id/${action}`,
    access: permission(manage),
    places,
    middleware: [validate({ params, body })],
    handler: controller[action],
  });
  return [route('deactivate', deactivateSchema), route('activate', z.strictObject({}).optional())];
}
