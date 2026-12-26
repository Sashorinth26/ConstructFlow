// The warehouses collection (design/04). Owner: M2.
import mongoose from 'mongoose';

import { uniqueName } from '../../../common/database/uniqueName.js';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true },
    active: { type: Boolean, default: true },
    // Written by every posting of stock, so that a posting and a deactivation at the same
    // moment cannot pass each other (F054).
    stockActivity: Number,
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
  },
  { collection: 'warehouses', timestamps: true, versionKey: false, strict: 'throw' },
);
uniqueName(schema);

export const warehouseModel = (connection) => connection.model('Warehouse', schema);
