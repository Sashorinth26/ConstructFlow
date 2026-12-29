// Goods received for a purchase order (M2.3, design/04). Owner: M2.
// A receipt holds no price: the value belongs to finance (design/08).
import { RECEIPT_STATUSES } from '@constructflow/shared/src/inventory/statuses.js';
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
// Whole thousandths, never below zero.
const quantity = { type: Number, required: true, min: 0 };
// The material as it was on the order line.
const material = { _id: false, code: String, name: String, unit: String, decimals: Number };

const line = new mongoose.Schema(
  {
    orderLineId: { type: ObjectId, required: true },
    // Only for a site request.
    siteRequestLineId: ObjectId,
    materialId: { type: ObjectId, required: true },
    material,
    deliveredQuantity: quantity,
    acceptedQuantity: quantity,
    rejectedQuantity: quantity,
    rejectReason: String,
    // Of what was accepted, how much was reserved for the site request when it was posted
    // (D58). A reversal gives back exactly this, never more.
    releasedQuantity: { type: Number, default: 0, min: 0 },
  },
  { strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, immutable: true },
    purchaseOrderId: { type: ObjectId, required: true, immutable: true },
    warehouseId: { type: ObjectId, required: true, immutable: true },
    deliveryNoteNumber: { type: String, required: true },
    // The number without case and extra spaces, for the unique index.
    noteKey: { type: String, required: true },
    // False once the receipt is reversed: the number may then be used again.
    noteActive: { type: Boolean, default: true },
    receivedDate: { type: Date, required: true },
    lines: { type: [line], validate: (list) => list.length >= 1 && list.length <= 20 },
    status: { type: String, enum: Object.keys(RECEIPT_STATUSES), default: 'DRAFT' },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    editedBy: [ObjectId],
    postedBy: ObjectId,
    postedAt: Date,
    reversedBy: ObjectId,
    reversedAt: Date,
  },
  { collection: 'goodsReceipts', timestamps: true, versionKey: false, strict: 'throw' },
);
// One delivery note for one order, counted until its receipt is reversed.
schema.index(
  { purchaseOrderId: 1, noteKey: 1 },
  { name: 'oneDeliveryNoteForAnOrder', unique: true, partialFilterExpression: { noteActive: true } },
);
schema.index({ warehouseId: 1, status: 1 });

export const goodsReceiptModel = (connection) => connection.model('GoodsReceipt', schema);
