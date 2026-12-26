// A test record with a warehouse, a status and a simple service, to try the shared
// helpers with. It stands for no business record. Owner: M3.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';
import mongoose from 'mongoose';
import { z } from 'zod';

import { NotFoundError } from '../../src/common/errors/errors.js';
import { crudRoutes } from '../../src/common/http/crudRoutes.js';

export const TABLE = {
  ...PERMISSIONS,
  'test.item.read': ['SK', 'WM', 'AU'],
  'test.item.manage': ['SK'],
  'test.item.approve': ['SK', 'WM'],
};

export const W1 = '1'.repeat(24);
export const W2 = '2'.repeat(24);

const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema(
  {
    name: String,
    code: String,
    // Two fields whose input has a default, to check that an edit does not apply it.
    count: Number,
    flag: Boolean,
    warehouseId: ObjectId,
    status: { type: String, default: 'DRAFT' },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    submissionCount: Number,
    submittedAt: Date,
    submittedBy: ObjectId,
    lastRejection: mongoose.Schema.Types.Mixed,
    approval: mongoose.Schema.Types.Mixed,
  },
  { versionKey: false, strict: 'throw' },
);

export const itemModel = (connection) =>
  connection.models.TestItem ?? connection.model('TestItem', schema, 'testItems');

const warehouseId = z.string().regex(/^[0-9a-f]{24}$/);
const fields = z.strictObject({
  name: z.string().min(1),
  warehouseId,
  count: z.number().int().min(0).default(7),
  flag: z.boolean().default(true),
});

export const BY_WAREHOUSE = {
  places: ['warehouse'],
  of: (item) => ({ warehouse: item.warehouseId }),
  fields: { warehouse: 'warehouseId' },
};

// The addresses of /test-items, made by crudRoutes.
export function itemRoutes(connection) {
  const items = itemModel(connection);
  const get = async (actor, id) => {
    const item = await items.findById(id).lean();
    if (!item) throw new NotFoundError();
    return item;
  };
  return crudRoutes({
    path: '/test-items',
    permissions: { read: 'test.item.read', write: 'test.item.manage' },
    scope: BY_WAREHOUSE,
    table: TABLE,
    schemas: { create: fields, update: fields, sort: ['name'] },
    actions: {
      get,
      async list(actor, { page = 1, pageSize = 25 }, filter) {
        const [list, total] = await Promise.all([
          items.find(filter).sort('name').skip((page - 1) * pageSize).limit(pageSize).lean(),
          items.countDocuments(filter),
        ]);
        return { items: list, total, page, pageSize };
      },
      create: async (actor, input) => (await items.create({ ...input, createdBy: actor.id })).toObject(),
      async update(actor, id, { version, ...changes }) {
        return items.findOneAndUpdate({ _id: id, version }, { ...changes, $inc: { version: 1 } }, { returnDocument: 'after' }).lean();
      },
      async remove(actor, id) {
        await items.deleteOne({ _id: id });
      },
    },
  });
}
