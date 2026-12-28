// Requests for quotation (M1.3, design/04). Owner: M1.
import { DEFAULT_WEIGHTS, OPEN_RFQ_STATUSES, RFQ_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
// The material as it was on the requisition line.
const material = { _id: false, code: String, name: String, unit: String, decimals: Number };
const weight = (name) => ({ type: Number, required: true, min: 0, max: 100, default: DEFAULT_WEIGHTS[name] });

const line = new mongoose.Schema(
  {
    requisitionLineId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    material,
    // Always the full quantity of the requisition line (design/09).
    quantity: { type: Number, required: true, min: 1 },
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    requisitionId: { type: ObjectId, required: true, immutable: true },
    supplierIds: { type: [ObjectId], validate: (list) => list.length >= 1 && list.length <= 20 },
    dueDate: { type: Date, required: true },
    weights: { price: weight('price'), delivery: weight('delivery'), quality: weight('quality') },
    // Set when the first quotation is recorded (D25).
    weightsLockedAt: Date,
    // Written by every change of its quotations, so that it cannot pass a change of the
    // request made at the same moment. It is not the version a person looks at.
    quoteLock: { type: Number, default: 0 },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    status: { type: String, enum: Object.keys(RFQ_STATUSES), default: 'DRAFT' },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    editedBy: [ObjectId],
  },
  { collection: 'rfqs', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ requisitionId: 1 });
// The database itself keeps a requisition line in one open request for quotation (D127).
schema.index(
  { 'lines.requisitionLineId': 1 },
  {
    name: 'oneOpenRfqForALine',
    unique: true,
    partialFilterExpression: { status: { $in: [...OPEN_RFQ_STATUSES] } },
  },
);

export const rfqModel = (connection) => connection.model('Rfq', schema);
