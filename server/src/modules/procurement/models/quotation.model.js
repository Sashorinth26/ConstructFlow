// Supplier quotations (M1.4, design/04). Owner: M1.
import { ACTIVE_QUOTATION_STATUSES, QUOTATION_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
// The material as it was on the request line.
const material = { _id: false, code: String, name: String, unit: String, decimals: Number };

const line = new mongoose.Schema(
  {
    rfqLineId: { type: ObjectId, required: true },
    requisitionLineId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    material,
    quantity: { type: Number, required: true, min: 1 },
    unitPriceCents: { type: Number, required: true, min: 1 },
    discountHundredths: { type: Number, required: true, min: 0, max: 9999 },
    // Calculated by the server.
    netUnitPriceCents: { type: Number, required: true, min: 1 },
    lineTotalCents: { type: Number, required: true, min: 0 },
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    rfqId: { type: ObjectId, required: true, immutable: true },
    requisitionId: { type: ObjectId, required: true, immutable: true },
    supplierId: { type: ObjectId, required: true, immutable: true },
    supplierReference: String,
    validUntil: { type: Date, required: true },
    deliveryDays: { type: Number, required: true, min: 1, max: 365 },
    deliveryChargeCents: { type: Number, required: true, min: 0 },
    // Lines after discount, plus the delivery charge. Calculated by the server.
    totalCents: { type: Number, required: true, min: 1 },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    status: { type: String, enum: Object.keys(QUOTATION_STATUSES), default: 'DRAFT' },
    // The supplier's rating on the day of recording (D34). No count: "New" (D51).
    ratingHundredths: Number,
    ratingCount: Number,
    // Recording is the "submit" of a quotation: it is kept in full in the audit log.
    submissionCount: Number,
    submittedAt: Date,
    submittedBy: ObjectId,
    withdrawal: { by: ObjectId, at: Date, reason: String },
    // Saved by the selection; never calculated again.
    selection: {
      score: Number,
      priceScore: Number,
      deliveryScore: Number,
      qualityScore: Number,
      rank: Number,
      compared: Number,
      by: ObjectId,
      at: Date,
      reason: String,
    },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    editedBy: [ObjectId],
  },
  { collection: 'quotations', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ rfqId: 1 });
// One quotation for each supplier of a request, apart from withdrawn ones.
schema.index(
  { rfqId: 1, supplierId: 1 },
  {
    name: 'oneQuotationForASupplier',
    unique: true,
    partialFilterExpression: { status: { $in: [...ACTIVE_QUOTATION_STATUSES] } },
  },
);
// A requisition line has at most one selected quotation (D138).
schema.index(
  { 'lines.requisitionLineId': 1 },
  { name: 'oneSelectionForALine', unique: true, partialFilterExpression: { status: 'SELECTED' } },
);

export const quotationModel = (connection) => connection.model('Quotation', schema);
