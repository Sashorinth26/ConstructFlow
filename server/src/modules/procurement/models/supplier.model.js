// The suppliers collection (design/04). Owner: M1.
import mongoose from 'mongoose';

import { uniqueName } from '../../../common/database/uniqueName.js';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, immutable: true },
    name: { type: String, required: true, trim: true },
    contactName: { type: String, required: true },
    phone: { type: String, required: true },
    email: String,
    address: String,
    categories: [String],
    // Set only by supplier evaluations (D34), which are not built. No rating: "New".
    ratingHundredths: Number,
    ratingCount: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
  },
  { collection: 'suppliers', timestamps: true, versionKey: false, strict: 'throw' },
);
uniqueName(schema);

export const supplierModel = (connection) => connection.model('Supplier', schema);
