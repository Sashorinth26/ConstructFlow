// /warehouses (05_API_CONTRACT.md, M2.2). Owner: M2.
import { warehouseSchema } from '@constructflow/shared/src/inventory/schemas.js';
import { z } from 'zod';

import { crudRoutes } from '../../../common/http/crudRoutes.js';
import { activationController } from '../controllers/activation.controller.js';
import { activationRoutes } from './activation.routes.js';

const yesNo = z.enum(['true', 'false']).transform((value) => value === 'true');

export function warehouseRoutes({ warehouseActions: actions }) {
  const permissions = { read: 'inventory.warehouse.read', write: 'inventory.warehouse.manage' };
  return [
    ...crudRoutes({
      path: '/warehouses',
      permissions,
      // A warehouse is itself a place: a storekeeper and a warehouse manager see their own.
      scope: {
        places: ['warehouse'],
        isPlace: true,
        of: (warehouse) => ({ warehouse: warehouse.id }),
        fields: { warehouse: '_id' },
      },
      schemas: {
        create: warehouseSchema,
        update: warehouseSchema,
        sort: ['name', '-name', 'code', '-code'],
        filters: { active: yesNo.optional() },
      },
      actions: {
        list: (actor, query, filter) => actions.list(query, filter),
        get: (actor, id) => actions.get(id),
        create: (actor, input, requestId) => actions.create(actor, input, requestId),
        update: (actor, id, input, requestId) => actions.update(actor, id, input, requestId),
      },
    }),
    ...activationRoutes({
      path: '/warehouses',
      manage: permissions.write,
      places: ['warehouse'],
      controller: activationController(actions, (req) => req.scope.require({ warehouse: req.valid.params.id })),
    }),
  ];
}
