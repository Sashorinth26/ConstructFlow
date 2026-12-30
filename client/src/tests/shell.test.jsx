// The frame of the website, its states, the menu and the two account pages.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { QueryClientProvider } from '@tanstack/react-query';

import { MENU, visibleItems } from '../app/menu.js';
import { createQueryClient } from '../app/providers.jsx';
import { PermissionGuard } from '../auth/PermissionGuard.jsx';
import { ME } from '../auth/useCurrentUser.js';
import { deviceName } from '../shared/format/deviceName.js';
import { ErrorState } from '../shared/ui/states.jsx';
import { fail, fakeServer, loggedOut, ok, openApp, USER } from './fakeServer.jsx';

const me = () => ok({ user: USER, csrfToken: 't1' });

const labels = (roles) => visibleItems(roles).map((item) => item.label);

describe('menu and permissions', () => {
  it.each([
    ['SE', ['Materials', 'Warehouses', 'Material issues', 'Missing deliveries', 'Projects', 'Material plans', 'Site requests', 'Site receipts', 'Site stock']],
    ['WM', ['Requisitions', 'Purchase orders', 'Suppliers', 'Materials', 'Warehouses', 'Goods receipts', 'Material issues', 'Missing deliveries', 'Stock', 'Stock movements', 'Projects', 'Site requests', 'Site receipts']],
    ['FO', ['Purchase orders', 'Suppliers', 'Materials', 'Goods receipts', 'Projects', 'Budgets', 'Stock value']],
    ['AD', ['Warehouses', 'Projects', 'Users']],
  ])('shows %s only the pages it may open', (role, pages) => {
    expect(labels([role])).toEqual(['Overview', 'My profile', ...pages]);
  });

  it('adds up the roles of a user, and lists every page once', () => {
    expect(labels(['WM', 'FO', 'AD', 'AU'])).toEqual(MENU.map((item) => item.label));
  });

  it('hides an item whose permission name is unknown', () => {
    const items = [{ to: '/x', label: 'X', permission: 'no.such.permission' }];
    expect(visibleItems(['AD'], items)).toEqual([]);
  });

  it.each([
    [['AD'], 'Secret'],
    [['SE'], 'Not allowed'],
  ])('PermissionGuard with the roles %s shows "%s"', (roles, expected) => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(ME, { ...USER, roles });
    render(
      <QueryClientProvider client={queryClient}>
        <PermissionGuard permission="shared.user.manage">Secret</PermissionGuard>
      </QueryClientProvider>,
    );
    expect(screen.getByText(expected)).toBeTruthy();
    if (expected !== 'Secret') expect(screen.queryByText('Secret')).toBeNull();
  });

  it('has only pages that exist in the menu', async () => {
    fakeServer({ 'GET /auth/me': me });
    openApp('/');
    const menu = await screen.findByRole('navigation', { name: 'Main menu' });
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Overview',
      'My profile',
      'Materials',
      'Warehouses',
      'Material issues',
      'Missing deliveries',
      'Projects',
      'Material plans',
      'Site requests',
      'Site receipts',
      'Site stock',
    ]);
  });
});

describe('overview', () => {
  it('shows the name, role and assigned places, and no figures', async () => {
    fakeServer({ 'GET /auth/me': me });
    openApp('/');
    await screen.findByRole('heading', { name: 'Overview' });
    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { name: USER.name })).toBeTruthy();
    expect(within(main).getByText('Site engineer')).toBeTruthy();
    expect(within(main).getByText(USER.siteIds[0])).toBeTruthy();
    expect(within(main).getAllByText('None assigned')).toHaveLength(2);
    expect(main.textContent).not.toMatch(/LKR|%/);
  });
});

describe('logo (provided by the owner)', () => {
  it('is on the login page with its words, named for a screen reader', async () => {
    fakeServer({ 'GET /auth/me': loggedOut });
    openApp('/login');
    const logo = await screen.findByRole('img', { name: 'ConstructFlow' });
    expect(logo.getAttribute('src')).toContain('logo-full');
    // The words are in the picture, so they are not written a second time.
    expect(screen.queryByText('ConstructFlow')).toBeNull();
  });

  it('is in the sidebar and the phone header as a symbol beside the written name', async () => {
    fakeServer({ 'GET /auth/me': me });
    openApp('/');
    await screen.findByRole('heading', { name: 'Overview' });
    const symbols = document.querySelectorAll('img[src*="logo-symbol"]');
    expect(symbols).toHaveLength(2);
    // Decorative: a screen reader hears the name from the text, not twice.
    for (const image of symbols) expect(image.getAttribute('alt')).toBe('');
    expect(screen.getAllByText('ConstructFlow')).toHaveLength(2);
  });

  it('has website files below 60 kB, and a tab icon', () => {
    const client = path.resolve(import.meta.dirname, '../..');
    const files = readdirSync(path.join(client, 'src/assets'));
    expect(files.sort()).toEqual(['favicon.png', 'logo-full.webp', 'logo-symbol.png']);
    for (const file of files) {
      expect(statSync(path.join(client, 'src/assets', file)).size, file).toBeLessThan(60_000);
    }
    expect(readFileSync(path.join(client, 'index.html'), 'utf8')).toContain('/src/assets/favicon.png');
  });
});

describe('phone menu', () => {
  it('opens, moves the keyboard into it, and closes with Escape, a link or the button', async () => {
    fakeServer({ 'GET /auth/me': me, 'GET /auth/sessions': () => ok([]) });
    const user = userEvent.setup();
    openApp('/');
    const button = await screen.findByRole('button', { name: 'Menu' });
    const expanded = () => button.getAttribute('aria-expanded');
    expect(expanded()).toBe('false');

    await user.click(button);
    expect(expanded()).toBe('true');
    expect(document.activeElement.textContent).toBe('Close menu');
    expect(screen.getByRole('main').parentElement.hasAttribute('inert')).toBe(true);

    await user.keyboard('{Escape}');
    expect(expanded()).toBe('false');
    expect(document.activeElement).toBe(button);

    await user.click(button);
    await user.click(screen.getByRole('link', { name: 'My profile' }));
    expect(expanded()).toBe('false');

    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(expanded()).toBe('false');
  });
});

describe('page states', () => {
  it('shows loading, then an unexpected error with its reference, and tries again', async () => {
    let answers = 0;
    fakeServer({
      'GET /auth/me': me,
      'GET /auth/sessions': () =>
        answers++ === 0 ? fail(500, 'UNEXPECTED', 'Something went wrong.') : ok([]),
    });
    const user = userEvent.setup();
    openApp('/profile');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Error reference: req-123');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No active logins.')).toBeTruthy();
  });

  it('shows loading while the server has not answered', async () => {
    fakeServer({ 'GET /auth/me': () => new Promise(() => {}) });
    openApp('/');
    expect((await screen.findByRole('status')).textContent).toBe('Loading…');
  });

  it('says that the server cannot be reached', async () => {
    fakeServer({ 'GET /auth/me': () => null });
    openApp('/');
    expect((await screen.findByRole('alert')).textContent).toContain('cannot be reached');
  });

  it.each(['WRONG_LOGIN', 'TOO_MANY_ATTEMPTS', 'INVALID_INPUT', 'NOT_ALLOWED', 'CSRF_FAILED', 'NO_CONNECTION'])(
    'shows no request ID for %s',
    (code) => {
      render(<ErrorState error={{ code, message: 'Refused.', requestId: 'req-123' }} />);
      expect(screen.getByRole('alert').textContent).not.toContain('req-123');
    },
  );

  it('shows "not allowed" for a 403', () => {
    render(<ErrorState error={{ code: 'NOT_ALLOWED', message: 'Your role does not allow this.' }} />);
    expect(screen.getByRole('heading', { name: 'Not allowed' })).toBeTruthy();
  });
});

describe('my logins', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/159.0 Safari/537.36', 'Chrome on Windows'],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/159.0 Safari/537.36 Edg/159.0', 'Microsoft Edge on Windows'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Version/19.0 Safari/604.1', 'Safari on iPhone or iPad'],
    ['Old phone', 'Old phone'],
    ['', 'Unknown device'],
  ])('names the device of "%s"', (description, name) => {
    expect(deviceName(description)).toBe(name);
  });

  it('marks this device and logs another one out with the CSRF token', async () => {
    const login = { lastUsedAt: '2026-12-25T10:00:00Z', expiresAt: '2026-12-25T18:00:00Z' };
    let sessions = [
      { ...login, id: 'c'.repeat(24), device: 'This browser', current: true },
      { ...login, id: 'd'.repeat(24), device: 'Old phone', current: false },
    ];
    const requests = fakeServer({
      'GET /auth/me': me,
      'GET /auth/sessions': () => ok(sessions),
      [`DELETE /auth/sessions/${'d'.repeat(24)}`]: () => {
        sessions = sessions.slice(0, 1);
        return ok({});
      },
    });
    const user = userEvent.setup();
    openApp('/profile');

    await screen.findByText('This device');
    // Sri Lanka time: 10:00 UTC is 15:30.
    expect(screen.getAllByText(/25 Dec 2026, 15:30/)).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: /Log out the login/ }));

    await waitFor(() => expect(screen.queryByText('Old phone')).toBeNull());
    expect(requests.find((r) => r.method === 'DELETE').headers['x-csrf-token']).toBe('t1');
  });
});
