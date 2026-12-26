// Site requests (M3.3, design/04). Owner: M3.
import mongoose from 'mongoose';

import { snapshot } from './materialPlan.model.js';

const { ObjectId, Mixed } = mongoose.Schema.Types;
// Whole thousandths, never below zero.
const running = { type: Number, default: 0, min: 0 };

const line = new mongoose.Schema(
  {
    planLineId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    material: snapshot,
    requestedQuantity: { type: Number, required: true, min: 1 },
    // What this line holds of the plan now; 0 once given back (D57, D117).
    planHeldQuantity: running,
    // Set at approval.
    expectedUnitPriceCents: { type: Number, min: 0 },
    requisitionedQuantity: running,
    reservedQuantity: running,
    dispatchedQuantity: running,
    receivedQuantity: running,
    lostQuantity: running,
    broughtBackQuantity: running,
    closedQuantity: running,
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    materialPlanId: { type: ObjectId, required: true, immutable: true },
    siteId: { type: ObjectId, required: true, immutable: true },
    projectId: { type: ObjectId, required: true, immutable: true },
    warehouseId: { type: ObjectId, required: true },
    priority: { type: String, enum: ['NORMAL', 'URGENT'], required: true },
    requiredDate: { type: Date, required: true },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    status: {
      type: String,
      enum: ['DRAFT', 'SUBMITTED', 'APPROVED', 'PARTLY_DELIVERED', 'DELIVERED', 'CLOSED', 'CANCELLED'],
      default: 'DRAFT',
    },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    editedBy: [ObjectId],
    submissionCount: { type: Number, default: 0 },
    submittedAt: Date,
    submittedBy: ObjectId,
    approval: Mixed,
    lastRejection: Mixed,
  },
  { collection: 'siteRequests', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ siteId: 1, status: 1 });
schema.index({ projectId: 1, status: 1 });
schema.index({ 'lines._id': 1 });

export const siteRequestModel = (connection) =>
  connection.model('SiteRequest', schema);
