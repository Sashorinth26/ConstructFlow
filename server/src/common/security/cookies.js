// The session cookie. Owner: M1.
// "__Host-" makes the browser accept it only when Secure, for this exact host.
// HttpOnly: scripts cannot read it. SameSite=Strict: other websites cannot send it.
import { MAX_AGE_MS } from '../auth/SessionService.js';

export const SESSION_COOKIE = '__Host-cf_session';

const cookie = (value, seconds) =>
  `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${seconds}`;

export const setSessionCookie = (res, token) => res.setHeader('Set-Cookie', cookie(token, MAX_AGE_MS / 1000));
export const clearSessionCookie = (res) => res.setHeader('Set-Cookie', cookie('', 0));

export function readSessionToken(req) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === SESSION_COOKIE && value) return value;
  }
  return null;
}
