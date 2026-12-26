// The materials collection (design/04). Owner: M2.
import mongoose from 'mongoose';

import { uniqueName } from '../../../common/database/uniqueName.js';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true },
    unit: { type: String, required: true },
    decimals: { type: Number, required: true, min: 0, max: 3 },
    // Set by the first record that uses the material; unit and decimals are then locked (D14).
    firstUsedAt: Date,
    // Written by every use, so that a use and an edit at the same moment cannot pass each other.
    useCount: Number,
    active: { type: Boolean, default: true },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
  },
  { collection: 'materials', timestamps: true, versionKey: false, strict: 'throw' },
);
uniqueName(schema);

export const materialModel = (connection) => connection.model('Material', schema);
