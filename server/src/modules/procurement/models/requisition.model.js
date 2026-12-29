// Purchase requisitions (M1.2, design/04). Owner: M1.
import mongoose from 'mongoose';

const { ObjectId, Mixed } = mongoose.Schema.Types;
// Whole thousandths, never below zero.
const running = { type: Number, default: 0, min: 0 };
// The material as it was when the line was written.
const material = { _id: false, code: String, name: String, unit: String, decimals: Number };

const line = new mongoose.Schema(
  {
    // Only for a site request.
    siteRequestLineId: ObjectId,
    materialId: { type: ObjectId, required: true },
    material,
    quantity: { type: Number, required: true, min: 1 },
    // What this line holds of the request's shortage now (D57).
    claimedQuantity: running,
    // True once its site request is closed (D58).
    allocationEnded: { type: Boolean, default: false },
    // Set by purchase orders: added at issue, taken back at cancel.
    orderedQuantity: running,
    // Given up by the procurement manager while not ordered (D153). Never asked for,
    // selected or ordered again. Not allocationEnded, which means the site request is closed.
    releasedAt: Date,
    releasedBy: ObjectId,
    releaseReason: String,
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    sourceType: { type: String, enum: ['SITE_REQUEST', 'REPLENISHMENT'], required: true, immutable: true },
    // Both only for a site request. A refill has no project (D13).
    siteRequestId: { type: ObjectId, immutable: true },
    projectId: { type: ObjectId, immutable: true },
    warehouseId: { type: ObjectId, required: true },
    requiredDate: { type: Date, required: true },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    // Written by every change of its requests for quotation, so that they and a
    // cancellation of this requisition cannot pass each other.
    rfqLock: running,
    status: {
      type: String,
      enum: ['DRAFT', 'SUBMITTED', 'APPROVED', 'PARTLY_ORDERED', 'ORDERED', 'CANCELLED'],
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
  { collection: 'requisitions', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ status: 1, warehouseId: 1 });
schema.index({ 'lines.siteRequestLineId': 1 });

export const requisitionModel = (connection) => connection.model('Requisition', schema);
