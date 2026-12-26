// /suppliers (05_API_CONTRACT.md, M1.1). Owner: M1.
import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { supplierSchema } from '@constructflow/shared/src/procurement/schemas.js';
import { z } from 'zod';

import { noPlace } from '../../../common/auth/access.js';
import { activationRoutes } from '../../../common/http/activation.js';
import { crudRoutes } from '../../../common/http/crudRoutes.js';

const yesNo = z.enum(['true', 'false']).transform((value) => value === 'true');

export function supplierRoutes({ supplierActions: actions }) {
  const scope = noPlace('A supplier belongs to no project, site or warehouse.');
  return [
    ...crudRoutes({
      path: '/suppliers',
      permissions: { read: 'procurement.supplier.read', write: 'procurement.supplier.manage' },
      scope,
      schemas: {
        create: supplierSchema,
        update: supplierSchema,
        sort: ['name', '-name', 'code', '-code'],
        filters: {
          categories: z.enum(Object.keys(MATERIAL_CATEGORIES)).optional(),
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
    ...activationRoutes({ path: '/suppliers', manage: 'procurement.supplier.deactivate', places: scope, actions }),
  ];
}
