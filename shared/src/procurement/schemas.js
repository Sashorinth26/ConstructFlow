// Which input the supplier form allows (D100, D102). Owner: M1.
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
