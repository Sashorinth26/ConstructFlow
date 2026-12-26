// How much of each material is in each warehouse now (design/04). Owner: M2.
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    warehouseId: { type: ObjectId, required: true, immutable: true },
    materialId: { type: ObjectId, required: true, immutable: true },
    // Whole thousandths.
    onHandQuantity: { type: Number, default: 0, min: 0 },
    reservedQuantity: { type: Number, default: 0, min: 0 },
    reorderLevel: { type: Number, default: 0, min: 0 },
    targetLevel: { type: Number, default: 0, min: 0 },
    // No default: every change raises it, also the one that creates the record.
    version: Number,
  },
  { collection: 'stockBalances', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ warehouseId: 1, materialId: 1 }, { unique: true });

export const stockBalanceModel = (connection) => connection.model('StockBalance', schema);
