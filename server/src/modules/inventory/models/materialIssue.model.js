// Material sent to a site for a site request (M2.4, design/04). Owner: M2.
// An issue holds no cost: the value belongs to finance (design/08).
import { ISSUE_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
// Whole thousandths, never below zero.
const quantity = { type: Number, required: true, min: 0 };
// The material as it was on the request line.
const material = { _id: false, code: String, name: String, unit: String, decimals: Number };

const line = new mongoose.Schema(
  {
    requestLineId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    material,
    // What is, or was, sent. A draft has sent nothing yet.
    dispatchedQuantity: quantity,
    // Written when the site confirms the delivery.
    receivedQuantity: { type: Number, default: 0, min: 0 },
    missingQuantity: { type: Number, default: 0, min: 0 },
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    siteRequestId: { type: ObjectId, required: true, immutable: true },
    siteId: { type: ObjectId, required: true, immutable: true },
    projectId: { type: ObjectId, required: true, immutable: true },
    warehouseId: { type: ObjectId, required: true, immutable: true },
    vehicleNumber: { type: String, required: true },
    // The reversed dispatch this one enters correctly (D62).
    correctsId: { type: ObjectId, immutable: true },
    // The missing delivery this dispatch replaces (D166).
    replacesDiscrepancyId: { type: ObjectId, immutable: true },
    // False once this issue is reversed: its original may then be corrected again.
    active: { type: Boolean, default: true },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    status: { type: String, enum: Object.keys(ISSUE_STATUSES), default: 'DRAFT' },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    editedBy: [ObjectId],
    // Who dispatched it.
    postedBy: ObjectId,
    postedAt: Date,
    reversedBy: ObjectId,
    reversedAt: Date,
  },
  { collection: 'materialIssues', timestamps: true, versionKey: false, strict: 'throw' },
);
// One record that counts may correct a reversed dispatch.
schema.index(
  { correctsId: 1 },
  { name: 'oneCorrection', unique: true, partialFilterExpression: { correctsId: { $exists: true }, active: true } },
);
// One replacement that counts for each missing delivery (D166).
schema.index(
  { replacesDiscrepancyId: 1 },
  { name: 'oneReplacement', unique: true, partialFilterExpression: { replacesDiscrepancyId: { $exists: true }, active: true } },
);
schema.index({ siteRequestId: 1 });
schema.index({ siteId: 1, status: 1 });

export const materialIssueModel = (connection) => connection.model('MaterialIssue', schema);
