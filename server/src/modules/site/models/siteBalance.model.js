// What each site holds of each material (design/04). Owner: M3.
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    siteId: { type: ObjectId, required: true },
    projectId: ObjectId,
    materialId: { type: ObjectId, required: true },
    material: { _id: false, code: String, name: String, unit: String, decimals: Number },
    // Whole thousandths, never below zero.
    onHandQuantity: { type: Number, default: 0, min: 0 },
  },
  { collection: 'siteBalances', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ siteId: 1, materialId: 1 }, { unique: true });

export const siteBalanceModel = (connection) => connection.model('SiteBalance', schema);
