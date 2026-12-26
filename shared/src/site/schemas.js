// Which input the project and site forms allow. Owner: M3.
import { z } from 'zod';

import { PHASE_STATUSES, PROJECT_STATUSES } from './statuses.js';

const text = (most, message) => z.string().trim().min(1, message).max(most, `Use at most ${most} characters.`);
const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
// A day as "2026-12-31".
const day = z.iso.date('Enter a date.');

export const siteSchema = z.strictObject({
  name: text(100, 'Enter the site name.'),
  address: text(200, 'Enter the address.'),
});

export const phaseSchema = z.strictObject({
  // Missing for a new phase.
  id: id.optional(),
  name: text(100, 'Enter the phase name.'),
  status: z.enum(Object.keys(PHASE_STATUSES), 'Choose a status.'),
  progress: z.int('Enter a whole number from 0 to 100.').min(0, 'At least 0.').max(100, 'At most 100.'),
});

export const siteUpdateSchema = z.strictObject({
  version: z.int().positive(),
  name: siteSchema.shape.name.optional(),
  address: siteSchema.shape.address.optional(),
  phases: z.array(phaseSchema).max(50).optional(),
});

const projectFields = {
  name: text(100, 'Enter the project name.'),
  clientName: text(100, 'Enter the client.'),
  location: text(200, 'Enter the location.'),
  startDate: day,
  // null: no end date.
  endDate: day.nullable(),
};

export const projectCreateSchema = z.strictObject({
  ...projectFields,
  endDate: projectFields.endDate.optional(),
  site: siteSchema,
});

export const projectUpdateSchema = z.strictObject({
  version: z.int().positive(),
  ...Object.fromEntries(Object.entries(projectFields).map(([name, schema]) => [name, schema.optional()])),
});

export const changeStatusSchema = z.strictObject({
  status: z.enum(Object.keys(PROJECT_STATUSES), 'Choose a status.'),
  reason: text(500, 'Give a reason.'),
});
