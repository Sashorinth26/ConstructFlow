// Material plans (M3.2, design/04). Owner: M3.
import mongoose from 'mongoose';

const { ObjectId, Mixed } = mongoose.Schema.Types;

// The material as it was when the line was written, so that an old record never changes.
export const snapshot = { _id: false, code: String, name: String, unit: String, decimals: Number };

const line = new mongoose.Schema(
  {
    phaseId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    material: snapshot,
    // Whole thousandths.
    plannedQuantity: { type: Number, required: true, min: 1 },
    // Hundredths of a percent.
    wasteLimitPercent: { type: Number, required: true, min: 0 },
    // Held by submitted and approved requests (D117).
    requestedQuantity: { type: Number, default: 0, min: 0 },
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    siteId: { type: ObjectId, required: true, immutable: true, index: true },
    projectId: { type: ObjectId, required: true, immutable: true },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    status: { type: String, enum: ['DRAFT', 'SUBMITTED', 'APPROVED', 'CANCELLED'], default: 'DRAFT' },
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
  { collection: 'materialPlans', timestamps: true, versionKey: false, strict: 'throw' },
);

export const materialPlanModel = (connection) =>
  connection.model('MaterialPlan', schema);
