// Hashing and rules for passwords. Owner: M1.
import { randomInt } from 'node:crypto';

import {
  PASSWORD_MAX_LENGTH as MAX_LENGTH,
  PASSWORD_MIN_LENGTH as MIN_LENGTH,
} from '@constructflow/shared/src/authSchemas.js';
import argon2 from 'argon2';

import { ValidationError } from '../errors/errors.js';
import { COMMON_PASSWORDS, COMMON_WORDS } from './commonPasswords.js';

export { MAX_LENGTH, MIN_LENGTH };

// Argon2id is slow on purpose, so a stolen database does not give up the passwords.
export const hashPassword = (password) => argon2.hash(password, { type: argon2.argon2id });
export const verifyPassword = (hash, password) => argon2.verify(hash, password);

const LOOKALIKES = { '@': 'a', 0: 'o', 1: 'i', 3: 'e', $: 's' };
const RUNS = ['01234567890123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm'];
const reversed = (text) => [...text].reverse().join('');

function isCommon(lower) {
  if (COMMON_PASSWORDS.has(lower)) return true;
  // A short piece repeated, such as "aaaaaaaaaaaa" or "abcabcabcabc".
  if (/^(.{1,4})\1+$/.test(lower)) return true;
  if (RUNS.some((run) => run.includes(lower) || reversed(run).includes(lower))) return true;
  // "p@ssw0rd2026!" is still "password".
  const word = lower
    .replace(/[^a-z]+$/, '')
    .replace(/[@013$]/g, (c) => LOOKALIKES[c])
    .replace(/[^a-z]/g, '');
  return COMMON_WORDS.has(word);
}

function containsOwnDetails(lower, { name = '', email = '' }) {
  const own = [email.split('@')[0], name.replace(/\s+/g, '')];
  return own.some((part) => part.length >= 4 && lower.includes(part.toLowerCase()));
}

// Throws ValidationError when a new password is too weak. field: the input to mark.
export function checkNewPassword(password, owner, field = 'password') {
  const refuse = (message) => {
    throw new ValidationError(message, [{ field, message }]);
  };
  const length = [...password].length;
  if (length < MIN_LENGTH) refuse(`Use at least ${MIN_LENGTH} characters.`);
  if (length > MAX_LENGTH) refuse(`Use at most ${MAX_LENGTH} characters.`);
  const lower = password.toLowerCase();
  if (isCommon(lower)) refuse('This password is too common. Choose another one.');
  if (containsOwnDetails(lower, owner)) refuse('Do not use your name or email in the password.');
}

// Without letters and digits that look alike (0 o, 1 l i).
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

// For example "k7mf-q2xd-9wpa-hj4r". Shown to the administrator once.
export function temporaryPassword() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return Array.from({ length: 4 }, group).join('-');
}
