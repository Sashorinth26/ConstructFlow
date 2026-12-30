// Which input the project and site forms allow. Owner: M3.
import { z } from 'zod';

import { PHASE_STATUSES, PROJECT_STATUSES, REQUEST_PRIORITIES } from './statuses.js';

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

// Material plans (M3.2) and site requests (M3.3). Quantities, percentages and prices
// travel as text; the server reads them with the unit of the material.
const amount = (message) => z.string().trim().min(1, message).max(30, 'This is too long.');
const lines = (line) => z.array(line).min(1, 'Add at least one line.').max(20, 'At most 20 lines.');

export const planSchema = z.strictObject({
  siteId: id,
  lines: lines(
    z.strictObject({
      phaseId: id,
      materialId: id,
      quantity: amount('Enter the quantity.'),
      wasteLimit: amount('Enter the waste limit, or 0.'),
    }),
  ),
});
export const planChangeSchema = z.strictObject({ lines: planSchema.shape.lines });

export const requestSchema = z.strictObject({
  materialPlanId: id,
  warehouseId: id,
  priority: z.enum(Object.keys(REQUEST_PRIORITIES), 'Choose a priority.'),
  requiredDate: day,
  lines: lines(z.strictObject({ planLineId: id, quantity: amount('Enter the quantity.') })),
});
// The plan of a request does not change.
export const requestChangeSchema = z.strictObject({
  warehouseId: requestSchema.shape.warehouseId,
  priority: requestSchema.shape.priority,
  requiredDate: day,
  lines: requestSchema.shape.lines,
});
// D54: a price for a material that was never bought.
export const estimatesSchema = z
  .array(z.strictObject({ lineId: id, price: amount('Enter the estimated price.') }))
  .max(20);


// Confirming a delivery (M3.4). One entry for every line of the dispatch; accepted plus
// missing is what was sent. The server checks the totals.
export const siteReceiptSchema = z.strictObject({
  materialIssueId: id,
  receivedDate: day,
  lines: lines(
    z.strictObject({
      issueLineId: id,
      accepted: amount('Enter the accepted quantity, or 0.'),
      missing: amount('Enter the missing quantity, or 0.'),
      reason: z.string().trim().max(500, 'Use at most 500 characters.').optional(),
    }),
  ),
});
