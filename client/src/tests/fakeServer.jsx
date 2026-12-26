// A pretend server and a helper that opens the whole website at an address. Owner: M3.
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';

import { Providers } from '../app/providers.jsx';
import { routes } from '../app/router.jsx';
import { forgetCsrfToken } from '../shared/api/apiClient.js';

export const USER = {
  id: 'a'.repeat(24),
  name: 'Nimal Testuser',
  email: 'nimal@example.test',
  roles: ['SE'],
  projectIds: [],
  siteIds: ['b'.repeat(24)],
  warehouseIds: [],
  mustChangePassword: false,
};

export const ok = (data) => ({ status: 200, body: { data, meta: { requestId: 'req-ok' } } });
export const fail = (status, code, message, fieldErrors = []) => ({
  status,
  body: { error: { code, message, fieldErrors, requestId: 'req-123' } },
});
export const loggedOut = () => fail(401, 'NOT_LOGGED_IN', 'Log in to continue.');

// handlers: { 'GET /auth/me': (body) => answer }. An answer of null means no connection.
export function fakeServer(handlers) {
  const requests = [];
  vi.stubGlobal('fetch', async (url, options) => {
    const path = url.replace('/api/v1', '');
    const body = options.body && JSON.parse(options.body);
    requests.push({ method: options.method, path, body, headers: options.headers });
    const handler = handlers[`${options.method} ${path}`];
    if (!handler) throw new Error(`No pretend answer for ${options.method} ${path}`);
    const answer = await handler(body);
    if (!answer) throw new TypeError('fetch failed');
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  });
  return requests;
}

export function openApp(address = '/') {
  forgetCsrfToken();
  const router = createMemoryRouter(routes, { initialEntries: [address] });
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}
