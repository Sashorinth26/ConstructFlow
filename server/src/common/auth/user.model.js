// The users collection (design/04). Owner: M1. Assignments are kept only here (D33).
import { ROLES } from '@constructflow/shared/src/roles.js';
import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Never returned by a query unless asked for by name.
    passwordHash: { type: String, required: true, select: false },
    roles: [{ type: String, enum: ROLES }],
    projectIds: [ObjectId],
    siteIds: [ObjectId],
    warehouseIds: [ObjectId],
    mustChangePassword: { type: Boolean, default: false },
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    active: { type: Boolean, default: true },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
  },
  { timestamps: true, versionKey: false, strict: 'throw' },
);

export const userModel = (connection) => connection.models.User ?? connection.model('User', schema);

// What may leave the server about a user.
export function userView(user) {
  const ids = (list = []) => list.map(String);
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    roles: [...user.roles],
    projectIds: ids(user.projectIds),
    siteIds: ids(user.siteIds),
    warehouseIds: ids(user.warehouseIds),
    mustChangePassword: user.mustChangePassword,
    active: user.active,
    version: user.version,
  };
}
