// Every change of a quantity in a warehouse (design/04). Owner: M2.
// Posted movements are never edited or deleted. A wrong one is reversed by another (D10);
// the only thing the original then gets is the link to its reversal.
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

export const MOVEMENT_TYPES = ['OPENING', 'OPENING_REVERSAL', 'GOODS_RECEIPT', 'GOODS_RECEIPT_REVERSAL', 'ISSUE', 'ISSUE_REVERSAL', 'TRANSIT_RETURN'];

const schema = new mongoose.Schema(
  {
    stockBalanceId: { type: ObjectId, required: true, immutable: true },
    type: { type: String, enum: MOVEMENT_TYPES, required: true, immutable: true },
    signedQuantity: { type: Number, required: true, immutable: true },
    quantityAfter: { type: Number, required: true, immutable: true },
    sourceType: { type: String, required: true, immutable: true },
    sourceId: { type: ObjectId, required: true, immutable: true },
    sourceLineId: { type: ObjectId, required: true, immutable: true },
    occurredAt: { type: Date, required: true, immutable: true },
    postedBy: ObjectId,
    // False for a reversal, and for a movement that was reversed.
    active: { type: Boolean, default: true },
    reversesId: ObjectId,
    reversedById: ObjectId,
  },
  { collection: 'stockMovements', versionKey: false, strict: 'throw' },
);
schema.index({ sourceType: 1, sourceId: 1, sourceLineId: 1, type: 1, stockBalanceId: 1 }, { unique: true });
schema.index({ stockBalanceId: 1, occurredAt: 1 });
// One opening stock that counts for each warehouse and material (D15).
schema.index(
  { stockBalanceId: 1 },
  { unique: true, partialFilterExpression: { type: 'OPENING', active: true }, name: 'one_opening' },
);
schema.index({ reversesId: 1 }, { unique: true, partialFilterExpression: { reversesId: { $exists: true } } });

export const stockMovementModel = (connection) => connection.model('StockMovement', schema);
