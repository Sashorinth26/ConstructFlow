// Which input the supplier (D100, D102) and requisition forms allow. Owner: M1.
import { z } from 'zod';

import { cleanEmail, EMAIL_MESSAGE, isEmail } from '../email.js';
import { MATERIAL_CATEGORIES } from '../inventory/categories.js';

const text = (most, message) => z.string().trim().min(1, message).max(most, `Use at most ${most} characters.`);

export const supplierSchema = z.strictObject({
  name: text(100, 'Enter the name.'),
  contactName: text(100, 'Enter the contact person.'),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+() -]{7,20}$/, 'Enter a phone number, for example 011 234 5678.'),
  // Optional: an empty box is saved as no email.
  email: z
    .string()
    .transform(cleanEmail)
    .refine((value) => value === '' || isEmail(value), EMAIL_MESSAGE)
    .optional(),
  address: z.string().trim().max(200, 'Use at most 200 characters.').optional(),
  categories: z
    .array(z.enum(Object.keys(MATERIAL_CATEGORIES)))
    .min(1, 'Choose at least one category.')
    .refine((list) => new Set(list).size === list.length, 'Choose each category once.'),
});

// Requisitions (M1.2). Quantities travel as text; the server reads them with the unit of
// the material.
const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const chosen = (message) => z.string().regex(/^[0-9a-f]{24}$/, message);
const quantity = z.string().trim().min(1, 'Enter the quantity.').max(30, 'This is too long.');
const day = z.iso.date('Enter a date.');
const lines = (line) => z.array(line).min(1, 'Add at least one line.').max(20, 'At most 20 lines.');

// The material of a line comes from its request line; if it is sent, it must be the same.
const siteLine = z.strictObject({
  siteRequestLineId: chosen('Choose a line of the request.'),
  materialId: id.optional(),
  quantity,
});
const refillLine = z.strictObject({ materialId: chosen('Choose a material.'), quantity });

// No warehouse: the server takes the supply warehouse of the site request (D122).
export const siteRequisitionSchema = z.strictObject({
  sourceType: z.literal('SITE_REQUEST'),
  siteRequestId: chosen('Choose a site request.'),
  requiredDate: day,
  lines: lines(siteLine),
});
export const refillRequisitionSchema = z.strictObject({
  sourceType: z.literal('REPLENISHMENT'),
  warehouseId: chosen('Choose a warehouse.'),
  requiredDate: day,
  lines: lines(refillLine),
});
export const requisitionSchema = z.discriminatedUnion('sourceType', [siteRequisitionSchema, refillRequisitionSchema]);
// The source and its site request do not change. The warehouse only of a refill.
export const requisitionChangeSchema = z.strictObject({
  warehouseId: id.optional(),
  requiredDate: day,
  lines: lines(z.union([siteLine, refillLine])),
});
