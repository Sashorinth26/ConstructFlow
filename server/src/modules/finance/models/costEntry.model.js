// Every movement of value (design/04). Added to, never edited. Owner: M4.
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// "type" is here a field of its own, so it needs the long form.
const place = new mongoose.Schema({ type: { type: String }, id: ObjectId }, { _id: false, strict: 'throw' });

const schema = new mongoose.Schema(
  {
    entryNumber: { type: Number, required: true, unique: true },
    type: { type: String, enum: ['OPENING_STOCK', 'OPENING_REVERSAL', 'GOODS_RECEIPT', 'GOODS_RECEIPT_REVERSAL', 'ISSUE_SENT', 'ISSUE_SENT_REVERSAL', 'SITE_RECEIPT', 'SITE_RECEIPT_REVERSAL', 'TRANSIT_LOSS', 'TRANSIT_LOSS_REVERSAL', 'TRANSIT_RETURN'], required: true },
    sourceType: { type: String, required: true },
    sourceId: { type: ObjectId, required: true },
    sourceLineId: { type: ObjectId, required: true },
    materialId: { type: ObjectId, required: true },
    from: { type: place, required: true },
    to: { type: place, required: true },
    quantity: { type: Number, required: true },
    // The price of one unit, where one was given: for the expected price (D119).
    unitPriceCents: Number,
    valueCents: { type: Number, required: true },
    projectId: ObjectId,
    orderLineId: ObjectId,
    reversesId: ObjectId,
    differenceCents: Number,
  },
  { collection: 'costEntries', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ sourceType: 1, sourceId: 1, sourceLineId: 1, type: 1 }, { unique: true });
schema.index({ orderLineId: 1 });
schema.index({ reversesId: 1 }, { unique: true, partialFilterExpression: { reversesId: { $exists: true } } });

export const costEntryModel = (connection) => connection.model('CostEntry', schema);
