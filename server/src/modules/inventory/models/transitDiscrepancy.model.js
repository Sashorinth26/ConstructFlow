// What a site did not receive of a dispatch (D11, design/04). Owner: M2.
// Until the finance manager decides, the goods stay in transit. It holds no cost.
import { DISCREPANCY_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    materialIssueId: { type: ObjectId, required: true, immutable: true },
    issueNumber: { type: String, immutable: true },
    // The line of the issue, and of the site request.
    sourceLineId: { type: ObjectId, required: true, immutable: true },
    requestLineId: { type: ObjectId, required: true, immutable: true },
    materialId: { type: ObjectId, required: true, immutable: true },
    material: { _id: false, code: String, name: String, unit: String, decimals: Number },
    siteRequestId: { type: ObjectId, required: true, immutable: true },
    siteId: { type: ObjectId, required: true, immutable: true },
    projectId: { type: ObjectId, required: true, immutable: true },
    warehouseId: { type: ObjectId, required: true, immutable: true },
    // The site receipt that reported it.
    siteReceiptId: { type: ObjectId, immutable: true },
    // Whole thousandths.
    missingQuantity: { type: Number, required: true, min: 1, immutable: true },
    note: { type: String, required: true, immutable: true },
    // Who dispatched and who reported: neither may decide.
    dispatchedBy: ObjectId,
    reportedBy: ObjectId,
    foundBy: ObjectId,
    foundAt: Date,
    foundNote: String,
    // The decision that counts now. "id" is its own source in finance, so that a decision
    // made again after a reversal is costed again.
    decision: { _id: false, id: ObjectId, type: { type: String }, by: ObjectId, at: Date, note: String },
    // False once cancelled with its site receipt.
    active: { type: Boolean, default: true },
    status: { type: String, enum: Object.keys(DISCREPANCY_STATUSES), default: 'OPEN' },
    version: { type: Number, default: 1 },
    updatedBy: ObjectId,
    cancelledReason: String,
  },
  { collection: 'transitDiscrepancies', timestamps: true, versionKey: false, strict: 'throw' },
);
// One record that counts for each line of a dispatch.
schema.index({ materialIssueId: 1, sourceLineId: 1 }, { unique: true, partialFilterExpression: { active: true } });
schema.index({ status: 1 });

export const transitDiscrepancyModel = (connection) => connection.model('TransitDiscrepancy', schema);
