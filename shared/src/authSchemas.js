// Which input the login and password forms allow. Owner: M1.
// The server checks with these, and the website uses the same ones to mark a wrong field
// before sending (F045: shared/ may use zod, and nothing else from outside).
import { z } from 'zod';

import { cleanEmail, EMAIL_MESSAGE, isEmail } from './email.js';

export const PASSWORD_MIN_LENGTH = 12;
// A limit, so that a huge text cannot keep the server busy.
export const PASSWORD_MAX_LENGTH = 128;

export const emailField = z.string().transform(cleanEmail).refine(isEmail, EMAIL_MESSAGE);

// Login does not say what a password looks like: only that one was typed.
const typed = (message) => z.string().min(1, message).max(PASSWORD_MAX_LENGTH, 'This is too long.');

export const loginSchema = z.strictObject({ email: emailField, password: typed('Enter your password.') });

// The server also refuses common passwords and your own name (server/src/common/auth/passwords.js).
export const changePasswordSchema = z.strictObject({
  currentPassword: typed('Enter your current password.'),
  newPassword: z.string().max(1000, 'This is too long.'),
});
