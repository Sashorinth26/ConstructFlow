// Which input the user forms allow. Owner: M1.
import { z } from 'zod';

import { emailField } from './authSchemas.js';
import { ROLES } from './roles.js';

const id = z.string().regex(/^[0-9a-f]{24}$/, 'Not a valid ID.');
const places = z.array(id).max(200);

export const userFields = {
  name: z.string().trim().min(1, 'Enter the name.').max(100, 'Use at most 100 characters.'),
  email: emailField,
  roles: z.array(z.enum(ROLES)).min(1, 'Choose at least one role.').max(ROLES.length),
  projectIds: places,
  siteIds: places,
  warehouseIds: places,
};
