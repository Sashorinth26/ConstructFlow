// The users, materials and warehouses pages in a real browser. Owner: M3.
import path from 'node:path';

import { expect, test } from '@playwright/test';

const origin = () => process.env.E2E_ORIGIN;
const userFor = (name) => JSON.parse(process.env.E2E_USERS)[name];
const COMPUTER = { width: 1440, height: 900 };
const PHONE = { width: 360, height: 740 };

async function picture(page, testInfo, name) {
  const folder = process.env.E2E_SCREENSHOTS;
  if (folder) {
    await page.screenshot({ path: path.join(folder, `${testInfo.project.name}-${name}.png`), fullPage: true });
  }
}

async function open(page, who, address) {
  await page.goto(`${origin()}${address}`);
  await page.getByLabel('Email').fill(userFor(who).email);
  await page.getByLabel('Password').fill(userFor(who).password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

// Nothing is wider than the screen.
const fits = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const panel = (page) => page.locator('section[aria-labelledby="panel-title"]');

// The page at phone width: the list fits, and the open panel takes the screen.
async function onPhone(page, testInfo, name, row) {
  await page.setViewportSize(PHONE);
  await expect(page.getByRole('button', { name: row, exact: true })).toBeVisible();
  await fits(page);
  await picture(page, testInfo, `${name}-phone`);
  await page.getByRole('button', { name: row, exact: true }).click();
  await expect(panel(page).getByText('History')).toBeVisible();
  await expect(page.getByRole('table')).toBeHidden();
  await fits(page);
  await picture(page, testInfo, `${name}-phone-panel`);
  await panel(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('table')).toBeVisible();
}

test('materials: add, edit, keep unsaved changes, deactivate', async ({ page }, testInfo) => {
  const name = `Roof tile ${testInfo.project.name}`;
  await page.setViewportSize(COMPUTER);
  await open(page, 'manager', '/materials');

  await page.getByRole('button', { name: 'Add material' }).click();
  await panel(page).getByLabel('Name').fill(name);
  await panel(page).getByLabel('Category').selectOption('FINISHES');
  await panel(page).getByLabel('Unit').selectOption('NOS');
  await panel(page).getByRole('button', { name: 'Save' }).click();
  await expect(panel(page).getByText('Created by Wasana Manager')).toBeVisible();
  await expect(page).toHaveURL(/\?id=[0-9a-f]{24}$/);

  await panel(page).getByLabel('Name').fill(`${name} large`);
  await panel(page).getByRole('button', { name: 'Close', exact: true }).click();
  const leaving = page.getByRole('dialog', { name: 'Leave without saving?' });
  await expect(leaving).toBeVisible();
  // Escape closes the dialog and keeps the text.
  await page.keyboard.press('Escape');
  await expect(leaving).toBeHidden();
  await panel(page).getByRole('button', { name: 'Save' }).click();
  await expect(panel(page).getByText('Saved.')).toBeVisible();
  await picture(page, testInfo, 'materials-computer');

  await panel(page).getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog').getByLabel('Reason').fill('No longer bought');
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(panel(page).getByText('Reason: No longer bought')).toBeVisible();

  // The link in the address opens the same record again.
  await page.reload();
  await expect(panel(page).getByLabel('Name')).toHaveValue(`${name} large`);
  await panel(page).getByRole('button', { name: 'Close', exact: true }).click();

  // A name that is taken, in other capital letters and with spaces, is refused at the field.
  await page.getByRole('button', { name: 'Add material' }).click();
  await panel(page).getByLabel('Name').fill('  cement opc 43 ');
  await panel(page).getByLabel('Category').selectOption('CEMENT_CONCRETE');
  await panel(page).getByRole('button', { name: 'Save' }).click();
  await expect(panel(page).getByLabel('Name')).toHaveAccessibleDescription(
    'Another material already has this name (MAT-0001).',
  );
  await picture(page, testInfo, 'materials-same-name');
  await panel(page).getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await onPhone(page, testInfo, 'materials', 'Cement OPC 43');
});

test('materials: a site engineer reads and cannot change, also past the page', async ({ page }) => {
  await open(page, 'engineer', '/materials');
  await page.getByRole('button', { name: 'Cement OPC 43' }).click();
  await expect(panel(page).getByText('History')).toBeVisible();
  await expect(panel(page).getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add material' })).toHaveCount(0);
  // The server itself refuses, with the CSRF token of this session.
  const status = await page.evaluate(async () => {
    const me = await (await fetch('/api/v1/auth/me')).json();
    const answer = await fetch('/api/v1/materials', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': me.data.csrfToken },
      body: JSON.stringify({ name: 'X', category: 'OTHER', unit: 'BAG', decimals: 0 }),
    });
    return answer.status;
  });
  expect(status).toBe(403);
});

test('warehouses: the administrator adds and edits', async ({ page }, testInfo) => {
  const name = `Port store ${testInfo.project.name}`;
  await page.setViewportSize(COMPUTER);
  await open(page, 'admin', '/warehouses');
  await page.getByRole('button', { name: 'Add warehouse' }).click();
  await panel(page).getByLabel('Name').fill(name);
  await panel(page).getByLabel('Address').fill('1 Dock Street, Galle');
  await panel(page).getByRole('button', { name: 'Save' }).click();
  await expect(panel(page).getByText('Created by Test Administrator')).toBeVisible();
  await picture(page, testInfo, 'warehouses-computer');
  await panel(page).getByRole('button', { name: 'Close', exact: true }).click();
  await onPhone(page, testInfo, 'warehouses', 'Central store');
});

test('users: add with a temporary password, then log in with it', async ({ page, browser }, testInfo) => {
  // Both browsers share one database, so each adds its own person.
  const email = `keeper.${testInfo.project.name}@example.test`;
  const name = testInfo.project.name === 'chrome' ? 'Kamal Keeper' : 'Ruwan Keeper';
  await page.setViewportSize(COMPUTER);
  await open(page, 'admin', '/users');
  await page.getByRole('button', { name: 'Add user' }).click();
  await panel(page).getByLabel('Name').fill(name);
  await panel(page).getByLabel('Email').fill(email);
  await panel(page).getByRole('checkbox', { name: 'Storekeeper' }).check();
  await panel(page).getByRole('checkbox', { name: 'Central store (WH-0001)' }).check();
  await panel(page).getByRole('button', { name: 'Save' }).click();

  const dialog = page.getByRole('dialog', { name: `Temporary password for ${name}` });
  const password = (await dialog.locator('p.font-mono').textContent()).trim();
  await dialog.getByRole('button', { name: 'I have noted it' }).click();
  await expect(page.getByText(password)).toHaveCount(0);
  await expect(panel(page).getByText('Created by Test Administrator')).toBeVisible();
  await picture(page, testInfo, 'users-computer');

  const other = await browser.newContext();
  const newcomer = await other.newPage();
  await newcomer.goto(origin());
  await newcomer.getByLabel('Email').fill(email);
  await newcomer.getByLabel('Password').fill(password);
  await newcomer.getByRole('button', { name: 'Log in' }).click();
  await expect(newcomer.getByRole('heading', { name: 'Change your temporary password' })).toBeVisible();
  await other.close();

  await panel(page).getByRole('button', { name: 'Close', exact: true }).click();
  await onPhone(page, testInfo, 'users', name);
});
