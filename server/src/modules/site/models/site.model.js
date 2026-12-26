// The sites collection, with the phases of each site (design/04). Owner: M3.
import mongoose from 'mongoose';

import { uniqueName } from '../../../common/database/uniqueName.js';

const { ObjectId } = mongoose.Schema.Types;

const phase = new mongoose.Schema(
  {
    name: { type: String, required: true },
    status: { type: String, enum: ['PLANNED', 'IN_PROGRESS', 'COMPLETED'], required: true },
    progress: { type: Number, required: true, min: 0, max: 100 },
  },
  { versionKey: false, strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    projectId: { type: ObjectId, required: true, immutable: true },
    code: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true },
    status: { type: String, enum: ['ACTIVE', 'CLOSED', 'UNDER_CORRECTION'], default: 'ACTIVE' },
    phases: [phase],
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
  },
  { collection: 'sites', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ projectId: 1, code: 1 }, { unique: true });
uniqueName(schema, 'projectId');

export const siteModel = (connection) => connection.model('Site', schema);
