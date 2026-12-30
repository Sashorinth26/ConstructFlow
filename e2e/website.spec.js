// The website in a real browser, against the real server and a real database. Owner: M3.
import path from 'node:path';

import { expect, test } from '@playwright/test';

import { userKey } from './globalSetup.js';

const origin = () => process.env.E2E_ORIGIN;
const userFor = (name) => JSON.parse(process.env.E2E_USERS)[name];
const NEW_PASSWORD = 'Quiet-harbour-27-lamp';

test.beforeAll(({ browser }, testInfo) => {
  console.log(`Browser "${testInfo.project.name}": version ${browser.version()}`);
});

// Screenshots only when asked for: E2E_SCREENSHOTS=<folder outside the repository>.
async function picture(page, testInfo, name) {
  const folder = process.env.E2E_SCREENSHOTS;
  if (folder) {
    await page.screenshot({ path: path.join(folder, `${testInfo.project.name}-${name}.png`), fullPage: true });
  }
}

async function logIn(page, { email, password }) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

async function changePassword(page, temporary) {
  await page.getByLabel('Temporary password').fill(temporary);
  await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel('New password again').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Save new password' }).click();
}

// The picture really arrived and could be drawn, not only its place on the page.
const drawn = (image) => image.evaluate((element) => element.complete && element.naturalWidth > 0);

// A request made by the page itself, so with its cookie, but without the menu.
const request = (page, method, address, headers = {}) =>
  page.evaluate(
    async (given) => {
      const answer = await fetch(`/api/v1${given.address}`, {
        method: given.method,
        headers: { 'content-type': 'application/json', ...given.headers },
        body: given.method === 'GET' ? undefined : '{}',
      });
      const json = await answer.json();
      return { status: answer.status, code: json.error?.code, data: json.data };
    },
    { method, address, headers },
  );

const sessionCookie = async (context) =>
  (await context.cookies()).find((cookie) => cookie.name === '__Host-cf_session');

test('log in, change the temporary password, see the permitted menu, log out', async ({
  page,
  context,
}, testInfo) => {
  const user = userFor(userKey(testInfo.project.name, 'journey'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin());
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  expect(await drawn(page.getByRole('img', { name: 'ConstructFlow' }))).toBe(true);
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect((await context.request.get(`${origin()}${icon}`)).status()).toBe(200);
  await picture(page, testInfo, 'login-computer');

  // A wrong password: a plain message and no request ID (D80).
  await logIn(page, { email: user.email, password: 'not the password' });
  await expect(page.getByRole('alert')).toContainText('Wrong email or password.');
  await expect(page.locator('body')).not.toContainText(/Request ID|Error reference/);
  await picture(page, testInfo, 'wrong-password-computer');

  await logIn(page, user);
  await expect(page.getByRole('heading', { name: 'Change your temporary password' })).toBeVisible();

  // F044: the browser keeps the strict cookie on http://localhost.
  expect(await sessionCookie(context)).toMatchObject({
    secure: true,
    httpOnly: true,
    sameSite: 'Strict',
    path: '/',
    domain: 'localhost',
  });
  // No token where a script could read it.
  expect(await page.evaluate(() => [document.cookie, localStorage.length, sessionStorage.length])).toEqual(
    ['', 0, 0],
  );

  await changePassword(page, user.password);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await picture(page, testInfo, 'overview-computer');

  const menu = page.getByRole('navigation', { name: 'Main menu' });
  await expect(menu.getByRole('link')).toHaveText(['Overview', 'My profile', 'Materials', 'Warehouses', 'Material issues', 'Missing deliveries', 'Projects', 'Material plans', 'Site requests', 'Site receipts', 'Site stock']);

  // The menu only hides. The server itself refuses a site engineer.
  expect(await request(page, 'GET', '/users')).toMatchObject({ status: 403, code: 'NOT_ALLOWED' });
  const { data } = await request(page, 'GET', '/auth/me');
  const csrf = { 'x-csrf-token': data.csrfToken };
  expect(await request(page, 'POST', '/users', csrf)).toMatchObject({ status: 403, code: 'NOT_ALLOWED' });
  // And a change without the CSRF token is refused.
  expect(await request(page, 'POST', '/auth/logout')).toMatchObject({ status: 403, code: 'CSRF_FAILED' });
  // As is one from another website, even with the right token. context.request sends the
  // browser's cookie and lets the test name a false Origin, which a page cannot.
  const foreign = await context.request.post(`${origin()}/api/v1/auth/logout`, {
    headers: { ...csrf, origin: 'http://evil.example' },
  });
  expect(foreign.status()).toBe(403);
  expect((await foreign.json()).error.code).toBe('CSRF_FAILED');

  // A reload keeps the login: the cookie stays, and the CSRF token is asked for again.
  await page.reload();
  await menu.getByRole('link', { name: 'My profile' }).click();
  await expect(page.getByText('This device')).toBeVisible();
  await picture(page, testInfo, 'profile-computer');

  await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByText('You are logged out.')).toBeVisible();
  expect(await sessionCookie(context)).toBeUndefined();
  expect(await request(page, 'GET', '/auth/me')).toMatchObject({ status: 401 });
});

test('the same address is allowed for the administrator', async ({ page }) => {
  await page.goto(origin());
  await logIn(page, userFor('admin'));
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  expect(await request(page, 'GET', '/users')).toMatchObject({ status: 200 });
});

test('works at phone width and with the keyboard', async ({ page }, testInfo) => {
  const user = userFor(userKey(testInfo.project.name, 'phone'));
  await page.setViewportSize({ width: 360, height: 740 });
  const fits = async () =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

  await page.goto(origin());
  await expect(page.getByLabel('Email')).toBeFocused();
  await fits();
  await picture(page, testInfo, 'login-phone');
  await logIn(page, { email: user.email, password: 'not the password' });
  await expect(page.getByRole('alert')).toContainText('Wrong email or password.');
  await fits();
  await picture(page, testInfo, 'wrong-password-phone');
  await page.reload();
  await expect(page.getByLabel('Email')).toBeFocused();

  // Without a mouse.
  await page.keyboard.type(user.email);
  await page.keyboard.press('Tab');
  await page.keyboard.type(user.password);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Temporary password')).toBeFocused();
  await fits();
  await picture(page, testInfo, 'change-password-phone');
  await changePassword(page, user.password);
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await fits();
  expect(await drawn(page.getByRole('banner').locator('img'))).toBe(true);
  await picture(page, testInfo, 'overview-phone');

  const menu = page.getByRole('navigation', { name: 'Main menu' });
  const open = page.getByRole('button', { name: 'Menu', exact: true });
  await expect(menu).toBeHidden();
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused();
  await picture(page, testInfo, 'menu-phone');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await menu.getByRole('link', { name: 'My profile' }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByText('This device')).toBeVisible();
  await fits();
  await picture(page, testInfo, 'profile-phone');
});
