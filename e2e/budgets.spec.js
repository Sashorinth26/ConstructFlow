// A budget from draft to approval in a real browser. Owner: M4.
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

async function open(browser, who, address) {
  const context = await browser.newContext({ viewport: COMPUTER });
  const page = await context.newPage();
  await page.goto(`${origin()}${address}`);
  await page.getByLabel('Email').fill(userFor(who).email);
  await page.getByLabel('Password').fill(userFor(who).password);
  await page.getByRole('button', { name: 'Log in' }).click();
  return page;
}

const fits = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const panel = (page) => page.locator('section[aria-labelledby="panel-title"]');
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const confirm = (page, name) => button(page.getByRole('dialog'), name).click();

test('budgets: the officer prepares, the manager returns and approves', async ({ browser }, testInfo) => {
  // Both browsers share one database, so each budgets its own project.
  const project = testInfo.project.name === 'chrome' ? 'Harbour Heights' : 'Lake View';
  const officer = await open(browser, 'officer', '/budgets');
  await button(officer, 'Add budget').click();
  const select = panel(officer).getByLabel('Project');
  await select.selectOption(await select.locator('option', { hasText: project }).getAttribute('value'));
  await panel(officer).getByLabel('Cement and concrete').fill('600000');
  await panel(officer).getByLabel('Steel').fill('400000.50');
  await panel(officer).getByLabel('Timber').fill('0');
  await picture(officer, testInfo, 'budget-new-computer');
  await button(panel(officer), 'Save').click();
  await expect(officer.getByRole('heading', { name: `Budget of ${project}` })).toBeVisible();
  await expect(officer.getByLabel('Position')).toContainText('LKR 1,000,000.50');
  // Nothing is committed or left before the budget is approved.
  await expect(officer.getByLabel('Position')).toContainText('Not shown');
  await expect(officer.getByLabel('Categories')).toContainText('Timber');
  await button(officer, 'Submit').click();
  await confirm(officer, 'Submit');
  await expect(officer.getByText('Submitted.')).toBeVisible();
  const address = new URL(officer.url()).pathname;

  const manager = await open(browser, 'finance', address);
  await button(manager, 'Return').click();
  await manager.getByRole('dialog').getByLabel('Reason').fill('Steel is too low');
  await confirm(manager, 'Return');
  await expect(manager.getByText('Returned: Steel is too low')).toBeVisible();

  await officer.reload();
  await button(officer, 'Edit amounts').click();
  await panel(officer).getByLabel('Steel').fill('500000');
  await button(panel(officer), 'Save').click();
  await expect(officer.getByText('Saved.')).toBeVisible();
  await button(officer, 'Submit').click();
  await confirm(officer, 'Submit');
  await expect(officer.getByText('Submitted.')).toBeVisible();

  await manager.reload();
  await picture(manager, testInfo, 'budget-waiting-computer');
  await button(manager, 'Approve').click();
  await confirm(manager, 'Approve');
  await expect(manager.getByText('Approved.')).toBeVisible();
  await expect(button(manager, 'Return')).toHaveCount(0);
  await picture(manager, testInfo, 'budget-computer');
  await manager.getByRole('link', { name: 'Back to budgets' }).click();
  await expect(button(manager, `${project} (${testInfo.project.name === 'chrome' ? 'PRJ-0001' : 'PRJ-0002'})`)).toBeVisible();
  await picture(manager, testInfo, 'budgets-computer');
  await manager.setViewportSize(PHONE);
  await fits(manager);
  await picture(manager, testInfo, 'budgets-phone');
  await manager.goto(`${origin()}${address}`);
  await expect(manager.getByLabel('Position')).toContainText('Approved');
  await fits(manager);
  await picture(manager, testInfo, 'budget-phone');

  // A warehouse manager asks past the menu.
  const other = await open(browser, 'manager', '/');
  await expect(other.getByRole('button', { name: 'Log out' })).toBeVisible();
  const status = await other.evaluate(async () => (await fetch('/api/v1/budgets')).status);
  expect(status).toBe(403);
  for (const page of [officer, manager, other]) await page.context().close();
});
