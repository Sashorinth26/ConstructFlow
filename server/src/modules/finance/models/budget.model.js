// Project budgets (design/04). Owner: M4.
import mongoose from 'mongoose';

import { MATERIAL_CATEGORIES } from '@constructflow/shared/src/inventory/categories.js';
import { BUDGET_STATUSES } from '@constructflow/shared/src/finance/statuses.js';

const { ObjectId, Mixed } = mongoose.Schema.Types;

const line = new mongoose.Schema(
  {
    category: { type: String, enum: Object.keys(MATERIAL_CATEGORIES), required: true },
    amountCents: { type: Number, required: true },
  },
  { _id: false, strict: 'throw' },
);

const schema = new mongoose.Schema(
  {
    projectId: { type: ObjectId, required: true, immutable: true },
    categories: [line],
    // Raised at every budget check, so that two approvals never use the same money.
    checkNumber: Number,
    totalCents: { type: Number, required: true },
    status: { type: String, enum: Object.keys(BUDGET_STATUSES), default: 'DRAFT' },
    // False once cancelled: only then may the project get another budget (D108).
    open: { type: Boolean, default: true },
    version: { type: Number, default: 1 },
    createdBy: ObjectId,
    updatedBy: ObjectId,
    // Everybody who changed the amounts: none of them may approve (D108).
    editedBy: [ObjectId],
    submissionCount: { type: Number, default: 0 },
    submittedAt: Date,
    submittedBy: ObjectId,
    approval: Mixed,
    lastRejection: Mixed,
  },
  { collection: 'budgets', timestamps: true, versionKey: false, strict: 'throw' },
);
schema.index({ projectId: 1 }, { unique: true, partialFilterExpression: { open: true }, name: 'one_open_budget' });

export const budgetModel = (connection) => connection.model('Budget', schema);
