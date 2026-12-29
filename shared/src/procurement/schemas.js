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

// Requests for quotation (M1.3). The suppliers and requisition lines are chosen by ID; the
// server copies the materials and quantities, and sets the status and the weights.
const chosenList = (message, twice) =>
  z
    .array(chosen(message))
    .min(1, message)
    .max(20, 'At most 20.')
    .refine((list) => new Set(list).size === list.length, twice);
const rfqParts = {
  supplierIds: chosenList('Choose at least one supplier.', 'Choose each supplier once.'),
  dueDate: day,
  lineIds: chosenList('Choose at least one line.', 'Choose each line once.'),
};
export const rfqSchema = z.strictObject({ requisitionId: chosen('Choose a requisition.'), ...rfqParts });
// The requisition of a request for quotation does not change.
export const rfqChangeSchema = z.strictObject(rfqParts);

// The scoring weights (D25): whole numbers that total exactly 100.
const weight = z.int('Use a whole number.').min(0, 'At least 0.').max(100, 'At most 100.');
export const weightsSchema = z
  .strictObject({ version: z.int().positive(), price: weight, delivery: weight, quality: weight })
  .refine(({ price, delivery, quality }) => price + delivery + quality === 100, {
    path: ['price'],
    message: 'The three weights must total 100.',
  });

// Supplier quotations (M1.4). Prices travel as text. The server copies the materials and
// quantities and calculates net prices, totals and scores; none of them is accepted here.
const amount = z.string().trim().min(1, 'Enter the amount.').max(30, 'This is too long.');
// Percent, from 0 to below 100, with at most two decimals (D140).
const discount = z
  .string()
  .trim()
  .regex(/^[0-9]{1,2}(\.[0-9]{1,2})?$/, 'Enter a discount from 0 to 99.99 percent.');

const quotationParts = {
  supplierReference: z.string().trim().max(60, 'Use at most 60 characters.').optional(),
  validUntil: day,
  deliveryDays: z
    .int('Enter whole days.')
    .min(1, 'At least 1 day.')
    .max(365, 'At most 365 days.'),
  deliveryCharge: amount,
  lines: lines(z.strictObject({ rfqLineId: chosen('Choose a line.'), unitPrice: amount, discount })),
};
export const quotationSchema = z.strictObject({
  rfqId: chosen('Choose a request for quotation.'),
  supplierId: chosen('Choose a supplier.'),
  ...quotationParts,
});
// The request and the supplier of a quotation do not change.
export const quotationChangeSchema = z.strictObject(quotationParts);

// The discount text of a line as hundredths of a percent: "12.5" is 1250.
export function discountHundredths(text) {
  const [whole, fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

// Purchase orders (M1.5). The client sends only the quotation and the promised date. The
// server copies supplier, project, warehouse, lines, quantities, prices and the delivery
// charge from the saved records; anything else is refused.
export const orderSchema = z.strictObject({
  quotationId: chosen('Choose a selected quotation.'),
  promisedDate: day,
});
export const orderChangeSchema = z.strictObject({ promisedDate: day });
