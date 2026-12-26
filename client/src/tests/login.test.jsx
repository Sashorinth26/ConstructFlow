// Login, the temporary password, logout and an ended session.
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fail, fakeServer, loggedOut, ok, openApp, USER } from './fakeServer.jsx';

const type = async (user, label, text) => user.type(await screen.findByLabelText(label), text);

describe('login page', () => {
  it('sends a visitor to the login page and marks empty fields without asking the server', async () => {
    const requests = fakeServer({ 'GET /auth/me': loggedOut });
    const user = userEvent.setup();
    const router = openApp('/profile');

    await user.click(await screen.findByRole('button', { name: 'Log in' }));

    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(screen.queryByText(/session has ended/i)).toBeNull();
    expect(requests).toHaveLength(1);
  });

  it('shows the answer to a wrong password without a request ID (D80)', async () => {
    fakeServer({
      'GET /auth/me': loggedOut,
      'POST /auth/login': () => fail(401, 'WRONG_LOGIN', 'Wrong email or password.'),
    });
    const user = userEvent.setup();
    openApp('/login');

    await type(user, 'Email', 'nimal@example.test');
    await type(user, 'Password', 'wrong password{Enter}');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Wrong email or password.');
    expect(document.body.textContent).not.toMatch(/req-123|Error reference|Request ID/);
  });

  it('shows the error reference for an unexpected error (D80)', async () => {
    fakeServer({
      'GET /auth/me': loggedOut,
      'POST /auth/login': () => fail(500, 'UNEXPECTED', 'Something went wrong.'),
    });
    const user = userEvent.setup();
    openApp('/login');

    await type(user, 'Email', 'nimal@example.test');
    await type(user, 'Password', 'any password{Enter}');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Give the error reference to your administrator.');
    expect(alert.textContent).toContain('Error reference: req-123');
  });

  it('keeps a user with a temporary password on the change page until it is changed', async () => {
    const requests = fakeServer({
      'GET /auth/me': loggedOut,
      'POST /auth/login': () => ok({ user: { ...USER, mustChangePassword: true }, csrfToken: 't1' }),
      'POST /auth/change-password': () => ok({ csrfToken: 't2' }),
    });
    const user = userEvent.setup();
    const router = openApp('/login');

    await type(user, 'Email', 'nimal@example.test');
    await type(user, 'Password', 'temporary-one{Enter}');
    await screen.findByRole('heading', { name: 'Change your temporary password' });
    await router.navigate('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/change-password'));
    expect(await screen.findByRole('heading', { name: 'Change your temporary password' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Overview' })).toBeNull();

    await type(user, 'Temporary password', 'temporary-one');
    await type(user, 'New password', 'Quiet-harbour-27-lamp');
    await type(user, 'New password again', 'Quiet-harbour-27-lamq{Enter}');
    expect(await screen.findByText('The two new passwords are not the same.')).toBeTruthy();
    expect(requests.some((r) => r.path === '/auth/change-password')).toBe(false);

    await user.clear(screen.getByLabelText('New password again'));
    await type(user, 'New password again', 'Quiet-harbour-27-lamp{Enter}');
    await screen.findByRole('heading', { name: 'Overview' });
    const sent = requests.find((r) => r.path === '/auth/change-password');
    expect(sent.body).toEqual({ currentPassword: 'temporary-one', newPassword: 'Quiet-harbour-27-lamp' });
    expect(sent.headers['x-csrf-token']).toBe('t1');
  });

  it("puts the server's field error next to its input", async () => {
    fakeServer({
      'GET /auth/me': () => ok({ user: USER, csrfToken: 't1' }),
      'POST /auth/change-password': () =>
        fail(422, 'INVALID_INPUT', 'This password is too common.', [
          { field: 'newPassword', message: 'This password is too common.' },
        ]),
    });
    const user = userEvent.setup();
    openApp('/change-password');

    await type(user, 'Current password', 'Quiet-harbour-27-lamp');
    await type(user, 'New password', 'password12345');
    await type(user, 'New password again', 'password12345{Enter}');

    await screen.findByText('This password is too common.');
    const input = screen.getByLabelText('New password');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('leaving', () => {
  it('logs out with the CSRF token and says so', async () => {
    const requests = fakeServer({
      'GET /auth/me': () => ok({ user: USER, csrfToken: 't1' }),
      'POST /auth/logout': () => ok({}),
    });
    const user = userEvent.setup();
    const router = openApp('/');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('You are logged out.')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/login');
    expect(requests.at(-1).headers['x-csrf-token']).toBe('t1');
    expect(screen.queryByText(USER.name)).toBeNull();
  });

  it('stays logged in and says why when the logout did not reach the server', async () => {
    fakeServer({
      'GET /auth/me': () => ok({ user: USER, csrfToken: 't1' }),
      'POST /auth/logout': () => null,
    });
    const user = userEvent.setup();
    const router = openApp('/');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect((await screen.findByRole('alert')).textContent).toContain('cannot be reached');
    expect(router.state.location.pathname).toBe('/');
  });

  it('says that the session ended, and goes back to the same page after login', async () => {
    let session = true;
    fakeServer({
      'GET /auth/me': () => ok({ user: USER, csrfToken: 't1' }),
      'GET /auth/sessions': () => (session ? ok([]) : loggedOut()),
      'POST /auth/login': () => {
        session = true;
        return ok({ user: USER, csrfToken: 't2' });
      },
    });
    const user = userEvent.setup();
    session = false;
    const router = openApp('/profile');

    expect(await screen.findByText(/Your session has ended/)).toBeTruthy();
    await type(user, 'Email', 'nimal@example.test');
    await type(user, 'Password', 'Quiet-harbour-27-lamp{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'));
    expect(await screen.findByText('No active logins.')).toBeTruthy();
  });
});
