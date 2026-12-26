// The projects collection (design/04). Owner: M3.
import mongoose from 'mongoose';

import { uniqueName } from '../../../common/database/uniqueName.js';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    // Given by the server, never edited (D90).
    code: { type: String, required: true, unique: true, immutable: true },
    name: { type: String, required: true, trim: true },
    clientName: { type: String, required: true },
    location: { type: String, required: true },
    startDate: { type: Date, required: true },
    endDate: Date,
    // Raised when a budget is saved, so that it conflicts with a completion at the same moment.
    financeActivity: Number,
    status: { type: String, enum: ['PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED'], default: 'PLANNED' },
    // The number of the last site code. It only grows, so a code is never used again.
    siteCounter: { type: Number, default: 0 },
    // Raised by every change of a site, so that two such changes never pass each other.
    activityVersion: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
  },
  { collection: 'projects', timestamps: true, versionKey: false, strict: 'throw' },
);
uniqueName(schema);

export const projectModel = (connection) => connection.model('Project', schema);
