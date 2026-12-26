// The one place that talks to the server.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api, forgetCsrfToken, setSessionEndedHandler } from '../shared/api/apiClient.js';
import { fail, fakeServer, ok } from './fakeServer.jsx';

afterEach(() => {
  forgetCsrfToken();
  setSessionEndedHandler(() => {});
});

describe('API client', () => {
  it('sends the CSRF token with changes only, and keeps no token in browser storage', async () => {
    const stored = vi.spyOn(Storage.prototype, 'setItem');
    const requests = fakeServer({
      'POST /auth/login': () => ok({ csrfToken: 'token-1' }),
      'GET /auth/me': () => ok({}),
      'POST /auth/logout': () => ok({}),
    });

    await api('POST', '/auth/login', { email: 'a@b.lk', password: 'x' });
    await api('GET', '/auth/me');
    await api('POST', '/auth/logout');

    expect(requests.map((r) => r.headers['x-csrf-token'])).toEqual([undefined, undefined, 'token-1']);
    expect(stored).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    expect(document.cookie).toBe('');
  });

  it('gives the code, field errors and request ID of a refusal', async () => {
    fakeServer({
      'POST /users': () =>
        fail(422, 'INVALID_INPUT', 'Check the marked fields.', [{ field: 'name', message: 'Needed.' }]),
    });
    await expect(api('POST', '/users', {})).rejects.toMatchObject({
      status: 422,
      code: 'INVALID_INPUT',
      requestId: 'req-123',
      fieldErrors: [{ field: 'name', message: 'Needed.' }],
    });
  });

  it('says clearly that the server cannot be reached', async () => {
    fakeServer({ 'GET /auth/me': () => null });
    await expect(api('GET', '/auth/me')).rejects.toMatchObject({
      code: 'NO_CONNECTION',
      message: expect.stringContaining('cannot be reached'),
    });
  });

  it('treats an answer that is not ours as no connection (the proxy without a server)', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 502 }));
    await expect(api('GET', '/auth/me')).rejects.toMatchObject({ code: 'NO_CONNECTION' });
  });

  it('reports an ended session, but not a wrong password', async () => {
    const ended = vi.fn();
    setSessionEndedHandler(ended);
    fakeServer({
      'POST /auth/login': () => fail(401, 'WRONG_LOGIN', 'Wrong email or password.'),
      'GET /auth/sessions': () => fail(401, 'NOT_LOGGED_IN', 'Log in to continue.'),
    });
    await expect(api('POST', '/auth/login', {})).rejects.toMatchObject({ code: 'WRONG_LOGIN' });
    expect(ended).not.toHaveBeenCalled();
    await expect(api('GET', '/auth/sessions')).rejects.toMatchObject({ code: 'NOT_LOGGED_IN' });
    expect(ended).toHaveBeenCalledOnce();
  });
});
