// A delivery confirmed at a site (M3.4, design/04). Owner: M3. It holds no cost.
import { SITE_RECEIPT_STATUSES } from '@constructflow/shared/src/site/statuses.js';
import mongoose from 'mongoose';

import { snapshot } from './materialPlan.model.js';

const { ObjectId } = mongoose.Schema.Types;
// Whole thousandths, never below zero.
const quantity = { type: Number, required: true, min: 0 };

const line = new mongoose.Schema(
  {
    issueLineId: { type: ObjectId, required: true },
    requestLineId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    material: snapshot,
    sentQuantity: quantity,
    acceptedQuantity: quantity,
    missingQuantity: quantity,
    missingReason: String,
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    materialIssueId: { type: ObjectId, required: true, immutable: true },
    issueNumber: { type: String, immutable: true },
    siteRequestId: { type: ObjectId, required: true, immutable: true },
    siteId: { type: ObjectId, required: true, immutable: true },
    projectId: { type: ObjectId, required: true, immutable: true },
    warehouseId: { type: ObjectId, required: true, immutable: true },
    receivedDate: { type: Date, required: true, immutable: true },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    // False once reversed: the dispatch may then be confirmed again.
    active: { type: Boolean, default: true },
    status: { type: String, enum: Object.keys(SITE_RECEIPT_STATUSES), default: 'POSTED' },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    postedBy: ObjectId,
    postedAt: Date,
    reversedBy: ObjectId,
    reversedAt: Date,
    reverseReason: String,
  },
  { collection: 'siteReceipts', timestamps: true, versionKey: false, strict: 'throw' },
);
// One receipt that counts for each dispatch.
schema.index({ materialIssueId: 1 }, { unique: true, partialFilterExpression: { active: true }, name: 'oneReceipt' });
schema.index({ siteId: 1, status: 1 });

export const siteReceiptModel = (connection) => connection.model('SiteReceipt', schema);
