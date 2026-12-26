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
