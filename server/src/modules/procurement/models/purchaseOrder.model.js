// Purchase orders (M1.5, design/04). Owner: M1.
import { ACTIVE_ORDER_STATUSES, ORDER_STATUSES } from '@constructflow/shared/src/procurement/statuses.js';
import mongoose from 'mongoose';

const { ObjectId, Mixed } = mongoose.Schema.Types;
// Whole thousandths, never below zero.
const running = { type: Number, default: 0, min: 0 };
// The material as it was on the quotation line.
const material = { _id: false, code: String, name: String, unit: String, decimals: Number };

const line = new mongoose.Schema(
  {
    quotationLineId: { type: ObjectId, required: true },
    requisitionLineId: { type: ObjectId, required: true },
    // Only for a site request.
    siteRequestLineId: ObjectId,
    materialId: { type: ObjectId, required: true },
    material,
    orderedQuantity: { type: Number, required: true, min: 1 },
    netUnitPriceCents: { type: Number, required: true, min: 1 },
    lineTotalCents: { type: Number, required: true, min: 0 },
    acceptedQuantity: running,
    billedQuantity: running,
    closedQuantity: running,
    // Of what was accepted, how much went to the site request (D58). The budget keeps it
    // at the order price until it reaches the site. Changed with acceptedQuantity.
    receivedForRequestQuantity: running,
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    // Everything down to the lines is copied from the saved records and never changes.
    quotationId: { type: ObjectId, required: true, immutable: true },
    requisitionId: { type: ObjectId, required: true, immutable: true },
    supplierId: { type: ObjectId, required: true, immutable: true },
    // Not for a refill (D13).
    projectId: { type: ObjectId, immutable: true },
    warehouseId: { type: ObjectId, required: true, immutable: true },
    deliveryChargeCents: { type: Number, required: true, min: 0, immutable: true },
    billedDeliveryCents: { type: Number, default: 0, min: 0 },
    totalCents: { type: Number, required: true, min: 1, immutable: true },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    promisedDate: { type: Date, required: true },
    status: { type: String, enum: Object.keys(ORDER_STATUSES), default: 'DRAFT' },
    issuedAt: Date,
    issuedBy: ObjectId,
    // Typed at issue when the quotation had expired: the supplier confirmed the price.
    priceConfirmation: { by: ObjectId, at: Date, note: String },
    version: { type: Number, default: 1 },
    // Raised by every goods receipt that is posted, also one that accepts nothing, so that
    // it cannot pass at the same moment as cancelling or closing short.
    receiptLock: Number,
    createdBy: ObjectId,
    updatedBy: ObjectId,
    editedBy: [ObjectId],
    submissionCount: { type: Number, default: 0 },
    submittedAt: Date,
    submittedBy: ObjectId,
    approval: Mixed,
    lastRejection: Mixed,
  },
  { collection: 'purchaseOrders', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ supplierId: 1, status: 1 });
schema.index({ projectId: 1, status: 1 });
schema.index({ requisitionId: 1 });
// One order for each quotation, apart from cancelled ones.
schema.index(
  { quotationId: 1 },
  {
    name: 'oneActiveOrderForAQuotation',
    unique: true,
    partialFilterExpression: { status: { $in: [...ACTIVE_ORDER_STATUSES] } },
  },
);

export const purchaseOrderModel = (connection) => connection.model('PurchaseOrder', schema);
