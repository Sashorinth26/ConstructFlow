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
