// Stock held for a line of a site request (design/04). Owner: M2.
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    stockBalanceId: { type: ObjectId, required: true, immutable: true },
    siteRequestId: { type: ObjectId, required: true, immutable: true },
    siteRequestLineId: { type: ObjectId, required: true, immutable: true },
    // Whole thousandths still held. 0 once all of it was used or released.
    quantity: { type: Number, required: true, min: 0 },
  },
  { collection: 'reservations', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ siteRequestLineId: 1, stockBalanceId: 1 }, { unique: true });

export const reservationModel = (connection) =>
  connection.model('Reservation', schema);
