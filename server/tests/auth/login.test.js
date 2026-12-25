// F8: login, sessions, CSRF, lock, address limit and temporary passwords. Needs Docker.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ADMIN, ORIGIN, PASSWORD, startAuthApp } from '../setup/authApp.js';

const MINUTE = 60 * 1000;

let t;
let admin;

beforeAll(async () => {
  t = await startAuthApp();
}, 300_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);
beforeEach(async () => {
  await t.reset();
  admin = await t.addFirstAdmin();
}, 60_000);

const tryLogin = (email, password, headers) => t.call('POST', '/auth/login', { body: { email, password }, headers });
const me = (as) => t.call('GET', '/auth/me', { as });
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

describe('login and session', () => {
  it('gives a Secure, HttpOnly, SameSite cookie and saves only hashes', async () => {
    const answer = await tryLogin(ADMIN.email.toUpperCase(), ADMIN.password);
    expect(answer.status).toBe(200);
    expect(answer.setCookie).toMatch(/^__Host-cf_session=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/);
    const token = answer.setCookie.split(';')[0].split('=')[1];
    const saved = JSON.stringify([await t.sessions().find().toArray(), await t.users().find().toArray()]);
    for (const secret of [token, answer.data.csrfToken, ADMIN.password]) expect(saved).not.toContain(secret);
    expect(await t.sessions().countDocuments({ tokenHash: sha256(token) })).toBe(1);
    expect((await t.users().findOne()).passwordHash).toMatch(/^\$argon2id\$/);
    expect(answer.text).not.toContain('passwordHash');
  });

  it('starts a new session at every login and ends the one that was sent', async () => {
    const again = await tryLogin(ADMIN.email, ADMIN.password, { cookie: admin.cookie });
    expect(again.setCookie.split(';')[0]).not.toBe(admin.cookie);
    expect((await me(admin)).status).toBe(401);
  });

  it('logout ends the session on the server', async () => {
    const out = await t.call('POST', '/auth/logout', { as: admin });
    expect(out.status).toBe(200);
    expect(out.setCookie).toContain('Max-Age=0');
    expect((await me(admin)).status).toBe(401);
    expect((await me()).error.code).toBe('NOT_LOGGED_IN');
    expect((await me({ cookie: '__Host-cf_session=made-up', csrf: 'x' })).status).toBe(401);
  });

  it('ends after 30 minutes without activity', async () => {
    t.clock.advance(29 * MINUTE);
    expect((await me(admin)).status).toBe(200);
    t.clock.advance(29 * MINUTE);
    expect((await me(admin)).status).toBe(200); // activity started the 30 minutes again
    t.clock.advance(30 * MINUTE);
    expect((await me(admin)).status).toBe(401);
    expect(await t.sessions().countDocuments()).toBe(0);
  });

  it('ends 8 hours after login, also when used all the time', async () => {
    for (let i = 0; i < 16; i += 1) {
      t.clock.advance(29 * MINUTE);
      expect((await me(admin)).status).toBe(200); // the last one is at 7 h 44 min
    }
    t.clock.advance(15 * MINUTE);
    expect((await me(admin)).status).toBe(200); // 7 h 59 min
    t.clock.advance(MINUTE);
    expect((await me(admin)).status).toBe(401); // used a minute ago, but 8 hours old
  });

  it('lists own sessions and ends one, never somebody else’s', async () => {
    const second = await t.login(ADMIN.email, ADMIN.password);
    const list = (await t.call('GET', '/auth/sessions', { as: admin })).data;
    expect(list.map((s) => s.current).sort()).toEqual([false, true]);
    const other = await t.addUser(admin, { email: 'po@example.test', roles: ['PO'] });
    const otherId = (await t.call('GET', '/auth/sessions', { as: other })).data.find((s) => s.current).id;
    expect((await t.call('DELETE', `/auth/sessions/${otherId}`, { as: admin })).status).toBe(404);
    expect((await me(other)).status).toBe(200);
    const id = list.find((s) => !s.current).id;
    expect((await t.call('DELETE', `/auth/sessions/${id}`, { as: admin })).status).toBe(200);
    expect((await me(second)).status).toBe(401);
  });
});

describe('CSRF token and origin', () => {
  const logout = (options) => t.call('POST', '/auth/logout', options);

  it.each([
    ['no token', { csrf: '' }, {}],
    ['a wrong token', { csrf: 'wrong' }, {}],
    ['another website', {}, { origin: 'https://evil.example.test' }],
    ['no origin', {}, { origin: '' }],
    ['an origin that only starts alike', {}, { origin: `${ORIGIN}.evil.test` }],
  ])('refuses a change with %s', async (_label, change, headers) => {
    const answer = await logout({ as: { ...admin, ...change }, headers });
    expect(answer.status).toBe(403);
    expect(answer.error.code).toBe('CSRF_FAILED');
    expect((await me(admin)).status).toBe(200);
    expect(await t.audits().countDocuments({ result: 'REFUSED' })).toBe(1);
  });

  it('also checks the origin of the login itself', async () => {
    const answer = await tryLogin(ADMIN.email, ADMIN.password, { origin: 'https://evil.example.test' });
    expect(answer.status).toBe(403);
    expect(answer.setCookie).toBeNull();
  });

  it('gives the same token again after a page reload', async () => {
    expect((await me(admin)).data.csrfToken).toBe(admin.csrf);
  });

  it('sends security headers', async () => {
    const { headers } = await me(admin);
    expect(headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(headers.get('strict-transport-security')).toBeTruthy();
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-powered-by')).toBeNull();
  });
});

describe('wrong passwords', () => {
  const wrong = () => tryLogin(ADMIN.email, 'not-the-password-99');
  const shape = ({ status, error }) => ({ status, code: error?.code, message: error?.message });

  it('answer the same for a wrong password, no account, a locked and an inactive account', async () => {
    const answers = [shape(await wrong()), shape(await tryLogin('nobody@example.test', PASSWORD))];
    for (let i = 0; i < 5; i += 1) await wrong();
    answers.push(shape(await tryLogin(ADMIN.email, ADMIN.password))); // locked now
    await t.users().updateOne({}, { $set: { lockedUntil: null, active: false } });
    answers.push(shape(await tryLogin(ADMIN.email, ADMIN.password)));
    expect(answers[0]).toMatchObject({ status: 401, code: 'WRONG_LOGIN' });
    for (const answer of answers) expect(answer).toEqual(answers[0]);
  });

  it('lock the login for 15 minutes after 5 tries', async () => {
    for (let i = 0; i < 4; i += 1) await wrong();
    await t.login(ADMIN.email, ADMIN.password); // a success starts the count again
    for (let i = 0; i < 5; i += 1) await wrong();
    expect((await tryLogin(ADMIN.email, ADMIN.password)).status).toBe(401);
    t.clock.advance(14 * MINUTE);
    expect((await tryLogin(ADMIN.email, ADMIN.password)).status).toBe(401);
    t.clock.advance(MINUTE);
    expect((await tryLogin(ADMIN.email, ADMIN.password)).status).toBe(200);
  }, 30_000);

  it('allow at most 5 tries when 15 arrive at the same moment', async () => {
    await Promise.all(Array.from({ length: 15 }, wrong));
    const refused = await t.audits().find({ action: 'auth.login', result: 'REFUSED' }).toArray();
    const reasons = refused.map((entry) => entry.reason);
    expect(reasons.filter((r) => r === 'Wrong password')).toHaveLength(5);
    expect(reasons.filter((r) => r === 'Login is locked')).toHaveLength(10);
  }, 30_000);

  it('limit one address to 20 wrong logins in 15 minutes, correct ones not counted', async () => {
    for (let i = 0; i < 25; i += 1) await t.login(ADMIN.email, ADMIN.password);
    const tries = await Promise.all(
      Array.from({ length: 30 }, (_, i) => tryLogin(`nobody${i}@example.test`, PASSWORD)),
    );
    expect(tries.filter((a) => a.status === 401)).toHaveLength(20);
    expect(tries.filter((a) => a.status === 429)).toHaveLength(10);
    expect((await tryLogin(ADMIN.email, ADMIN.password)).error.code).toBe('TOO_MANY_ATTEMPTS');
    t.clock.advance(15 * MINUTE);
    expect((await tryLogin(ADMIN.email, ADMIN.password)).status).toBe(200);
  }, 60_000);

  it('are logged without the password or the typed email', async () => {
    await tryLogin('typed-secret@example.test', 'typed-password-999');
    await wrong();
    const written = JSON.stringify([await t.audits().find().toArray(), t.logged]);
    for (const word of ['typed-secret', 'typed-password', 'not-the-password']) {
      expect(written).not.toContain(word);
    }
  });
});

describe('temporary password', () => {
  let temporary;
  let first;

  beforeEach(async () => {
    const made = await t.services.userActions.create(
      { id: admin.id },
      { name: 'Nimal Perera', email: 'nimal@example.test', roles: ['PO'] },
    );
    temporary = made.temporaryPassword;
    first = await t.login('nimal@example.test', temporary);
  });

  const change = (newPassword, currentPassword = temporary) =>
    t.call('POST', '/auth/change-password', { as: first, body: { currentPassword, newPassword } });

  it('allows only changing it, logging out and seeing oneself', async () => {
    expect(first.user.mustChangePassword).toBe(true);
    expect((await me(first)).status).toBe(200);
    const refused = await t.call('GET', '/auth/sessions', { as: first });
    expect(refused.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await t.call('POST', '/auth/logout', { as: first })).status).toBe(200);
  });

  it('is replaced: new session, old password and old session stop working', async () => {
    const second = await t.login('nimal@example.test', temporary);
    const answer = await change(PASSWORD);
    expect(answer.status).toBe(200);
    expect((await me(first)).status).toBe(401);
    expect((await me(second)).status).toBe(401);
    expect((await tryLogin('nimal@example.test', temporary)).status).toBe(401);
    const fresh = await t.login('nimal@example.test', PASSWORD);
    expect((await t.call('GET', '/auth/sessions', { as: fresh })).status).toBe(200);
  });

  it.each([
    ['short', 'Ab1-short'],
    ['11 characters', 'k7m-f2q-9wp'],
    ['a common word with numbers', 'Password123456!'],
    ['a common word with look-alikes', 'p@ssw0rd2026!'],
    ['one repeated character', 'aaaaaaaaaaaa'],
    ['a run', '123456789012'],
    ['the own name', 'xx-nimalperera-77'],
    ['the own email name', 'Green-nimal-4410'],
    ['the same as before', null],
  ])('refuses a new password: %s', async (_label, value) => {
    const answer = await change(value ?? temporary);
    expect(answer.status).toBe(422);
    expect(answer.error.fieldErrors[0].field).toBe('newPassword');
    expect((await me(first)).data.user.mustChangePassword).toBe(true);
  });

  it('counts wrong current passwords and locks', async () => {
    for (let i = 0; i < 5; i += 1) expect((await change(PASSWORD, 'wrong-current-pw-1')).status).toBe(422);
    expect((await change(PASSWORD)).status).toBe(422);
    expect((await me(first)).data.user.mustChangePassword).toBe(true);
  }, 30_000);

  it('is never written to the audit log or the server output', async () => {
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error')];
    await change(PASSWORD);
    const written = JSON.stringify([await t.audits().find().toArray(), t.logged]);
    expect(written).not.toContain(temporary);
    expect(written).not.toContain(PASSWORD);
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });
});

describe('a change to the user works at once', () => {
  it('ends the sessions when the password is reset, and lifts a lock', async () => {
    const user = await t.addUser(admin, { email: 'sk@example.test', roles: ['SK'] });
    for (let i = 0; i < 5; i += 1) await tryLogin('sk@example.test', 'not-the-password-99');
    const reset = await t.services.userActions.resetPassword({ id: admin.id }, user.id);
    expect((await me(user)).status).toBe(401);
    expect((await t.login('sk@example.test', reset.temporaryPassword)).user.mustChangePassword).toBe(true);
  }, 30_000);

  it('ends a session of a user deactivated directly in the database', async () => {
    await t.users().updateOne({}, { $set: { active: false } });
    expect((await me(admin)).status).toBe(401);
  });
});
