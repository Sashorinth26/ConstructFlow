// The value of the stock in each place (design/04). Owner: M4.
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    locationType: { type: String, enum: ['WAREHOUSE', 'IN_TRANSIT', 'SITE'], required: true },
    locationId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    quantity: { type: Number, default: 0, min: 0 },
    valueCents: { type: Number, default: 0, min: 0 },
    lastUnitCostCents: Number,
    lastOutNumber: Number,
  },
  { collection: 'materialCostBalances', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ locationType: 1, locationId: 1, materialId: 1 }, { unique: true });

export const materialCostBalanceModel = (connection) => connection.model('MaterialCostBalance', schema);
