// Which input the material and warehouse forms allow. Owner: M2.
// The server checks with these, and the website uses the same ones.
import { z } from 'zod';

import { UNIT_DECIMALS } from '../quantity.js';
import { MATERIAL_CATEGORIES } from './categories.js';

const text = (most, message) => z.string().trim().min(1, message).max(most, `Use at most ${most} characters.`);

// Whether the decimals fit the unit is checked by the server with the whole record.
export const materialSchema = z.strictObject({
  name: text(100, 'Enter the name.'),
  category: z.enum(Object.keys(MATERIAL_CATEGORIES), 'Choose a category.'),
  unit: z.enum(Object.keys(UNIT_DECIMALS), 'Choose a unit.'),
  decimals: z.int('Choose the decimals.').min(0).max(3),
});

export const warehouseSchema = z.strictObject({
  name: text(100, 'Enter the name.'),
  address: text(200, 'Enter the address.'),
});

export const deactivateSchema = z.strictObject({ reason: text(500, 'Give a reason.') });

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Choose one.');
// Quantities and money travel as text (05_API_CONTRACT.md, section 1). The server reads
// them with the shared helpers, which refuse zero, negative and too many decimals.
const amountText = (message) => z.string().trim().min(1, message).max(30, 'This is too long.');

export const openingStockSchema = z.strictObject({
  warehouseId: id,
  materialId: id,
  quantity: amountText('Enter the quantity.'),
  unitCost: amountText('Enter the cost of one unit.'),
});

export const levelsSchema = z.strictObject({
  warehouseId: id,
  materialId: id,
  reorderLevel: amountText('Enter the reorder level, or 0.'),
  targetLevel: amountText('Enter the target level, or 0.'),
  // 0: no level and no stock yet for this pair.
  version: z.int().min(0),
});

// Goods receipts (M2.3). The server copies the order's material and warehouse.
const note = text(50, 'Enter the delivery note number.');
const receiptDay = z.iso.date('Enter a date.');
const count = amountText('Enter a number, or 0.');
const receiptLine = z.strictObject({
  orderLineId: id,
  delivered: count,
  accepted: count,
  rejected: count,
  reason: z.string().trim().max(500, 'Use at most 500 characters.').optional(),
});
const receiptLineList = z.array(receiptLine).min(1, 'Add at least one line.').max(20, 'At most 20 lines.');

export const receiptSchema = z.strictObject({
  purchaseOrderId: id,
  deliveryNoteNumber: note,
  receivedDate: receiptDay,
  lines: receiptLineList,
});
export const receiptChangeSchema = z.strictObject({
  deliveryNoteNumber: note,
  receivedDate: receiptDay,
  lines: receiptLineList,
});

// Material issues (M2.4). The warehouse and the materials come from the site request.
const vehicle = text(20, 'Enter the vehicle number.');
const issueLines = z
  .array(z.strictObject({ requestLineId: id, quantity: amountText('Enter the quantity.') }))
  .min(1, 'Add at least one line.')
  .max(20, 'At most 20 lines.');

export const issueSchema = z.strictObject({
  siteRequestId: id,
  vehicleNumber: vehicle,
  correctsId: id.optional(),
  // The missing delivery this dispatch replaces (D166).
  replacesDiscrepancyId: id.optional(),
  lines: issueLines,
});
export const issueChangeSchema = z.strictObject({ vehicleNumber: vehicle, lines: issueLines });

// Reserving free stock for one line of a site request (D159).
export const reserveSchema = z.strictObject({
  siteRequestLineId: id,
  quantity: amountText('Enter the quantity.'),
  // The request the person was looking at (D112).
  version: z.int().positive(),
});

// Missing deliveries. The version is the record the person was looking at (D112).
const why = text(500, 'Give a note.');
export const foundSchema = z.strictObject({ version: z.int().positive(), note: why });
export const decisionSchema = z.strictObject({
  version: z.int().positive(),
  decision: z.enum(['LOSS_AUTHORIZED', 'RETURNED_TO_STOCK'], 'Choose the decision.'),
  note: why,
});
