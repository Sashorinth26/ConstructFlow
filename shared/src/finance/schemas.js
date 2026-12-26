// Input rules of finance records. Owner: M4.
// Amounts are text; the server reads them with the Money helper. There is no field for a
// total or a status: the server decides both.
import { z } from 'zod';

import { MATERIAL_CATEGORIES } from '../inventory/categories.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Choose a project.');

// A category left out is not budgeted; "0" is a budget of nothing for it (D109).
const categories = z
  .array(z.strictObject({ category: z.enum(Object.keys(MATERIAL_CATEGORIES)), amount: z.string().max(30) }))
  .max(Object.keys(MATERIAL_CATEGORIES).length)
  .refine((list) => new Set(list.map((line) => line.category)).size === list.length, 'Give each category once.');

export const budgetSchema = z.strictObject({ projectId: id, categories });
export const budgetChangeSchema = z.strictObject({ categories });
