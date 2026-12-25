// The shared email rule as a request field. Owner: M1.
import { cleanEmail, EMAIL_MESSAGE, isEmail } from '@constructflow/shared/src/email.js';
import { z } from 'zod';

export const emailField = z.string().transform(cleanEmail).refine(isEmail, EMAIL_MESSAGE);
