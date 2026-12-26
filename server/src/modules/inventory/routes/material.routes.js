// /materials (05_API_CONTRACT.md, M2.1). Owner: M2.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { materialSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { z } from 'zod';

import { noPlace } from '../../../common/auth/access.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { activationController } from '../controllers/activation.controller.js';
import { activationRoutes } from './activation.routes.js';

const yesNo = z.enum(['true', 'false']).transform((value) => value === 'true');

export function materialRoutes({ materialActions: actions }) {
  const scope = noPlace('A material belongs to no project, site or warehouse.');
  const permissions = { read: 'inventory.material.read', write: 'inventory.material.manage' };
  return [
    ...crudRoutes({
      path: '/materials',
      permissions,
      scope,
      schemas: {
        create: materialSchema,
        update: materialSchema,
        sort: ['name', '-name', 'code', '-code'],
        filters: {
          category: z.enum(Object.keys(MATERIAL_CATEGORIES)).optional(),
          active: yesNo.optional(),
        },
      },
      actions: {
        list: (actor, query) => actions.list(query),
        get: (actor, id) => actions.get(id),
        create: (actor, input, requestId) => actions.create(actor, input, requestId),
        update: (actor, id, input, requestId) => actions.update(actor, id, input, requestId),
      },
    }),
    ...activationRoutes({
      path: '/materials',
      manage: permissions.write,
      places: scope,
      controller: activationController(actions),
    }),
  ];
}
