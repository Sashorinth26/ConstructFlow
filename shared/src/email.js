// The one rule for an email address (login, user management and create-admin). Owner: M1.
// An address that can create a user must always be able to log in.
// Plain JavaScript, so that the website can use it too.

// Letters, digits and . _ ' + - before the @ (no dot first, last or twice), then a
// domain with at least one dot and an ending of two or more letters.
const EMAIL = /^(?!\.)(?!.*\.\.)[a-z0-9_'+.-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/;

export const EMAIL_MESSAGE = 'Use a full email address, such as name@company.lk.';

// Without spaces around it and in small letters: the way it is saved and searched.
export const cleanEmail = (text) => String(text).trim().toLowerCase();

export function isEmail(text) {
  const email = cleanEmail(text);
  return email.length <= 254 && EMAIL.test(email);
}
