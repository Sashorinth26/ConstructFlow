// A material plan and a site request from draft to closed in a real browser, on a computer
// and at phone width. Owner: M3.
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

async function open(browser, who, address, viewport = COMPUTER) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto(`${origin()}${address}`);
  await page.getByLabel('Email').fill(userFor(who).email);
  await page.getByLabel('Password').fill(userFor(who).password);
  await page.getByRole('button', { name: 'Log in' }).click();
  return page;
}

const fits = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const confirm = (page, name) => button(page.getByRole('dialog'), name).click();
const choose = async (scope, label, text) => {
  const select = scope.getByLabel(label);
  await select.selectOption(await select.locator('option', { hasText: text }).first().getAttribute('value'));
};

test('plans and requests: prepared by the engineer, approved and closed by the project manager', async ({ browser }, testInfo) => {
  const title = testInfo.project.name === 'chrome' ? 'Chrome' : 'Edge';
  const material = `Paving block ${title}`;

  // The engineer works on a phone.
  const engineer = await open(browser, `planner.${testInfo.project.name}`, '/material-plans', PHONE);
  await button(engineer, 'Add plan').click();
  await expect(engineer.getByRole('heading', { name: 'New material plan' })).toBeVisible();
  await choose(engineer, 'Site', `Block ${title}`);
  await choose(engineer, 'Phase', 'Foundation');
  await choose(engineer, 'Material', material);
  await engineer.getByLabel('Planned quantity').fill('500');
  await engineer.getByLabel('Waste limit (%)').fill('5');
  await fits(engineer);
  await picture(engineer, testInfo, 'plan-new-phone');
  await button(engineer, 'Save plan').click();
  await expect(engineer.getByRole('heading', { name: /Material plan MP-/ })).toBeVisible();
  await button(engineer, 'Submit').click();
  await confirm(engineer, 'Submit');
  await expect(engineer.getByText('Submitted.')).toBeVisible();
  await fits(engineer);

  const lead = await open(browser, `lead.${testInfo.project.name}`, new URL(engineer.url()).pathname);
  await button(lead, 'Approve').click();
  await confirm(lead, 'Approve');
  await expect(lead.getByText('Approved.')).toBeVisible();
  await picture(lead, testInfo, 'plan-computer');

  await engineer.goto(`${origin()}/site-requests/new`);
  await choose(engineer, 'Material plan', `Block ${title}`);
  await choose(engineer, 'From warehouse', 'Central store');
  await engineer.getByLabel('Needed by').fill('2027-01-15');
  await choose(engineer, 'Plan line', material);
  await engineer.getByLabel('Quantity').fill('600');
  await button(engineer, 'Save request').click();
  await expect(engineer.getByText('The plan has only 500 left.').first()).toBeVisible();
  await engineer.getByLabel('Quantity').fill('200');
  await fits(engineer);
  await picture(engineer, testInfo, 'request-new-phone');
  await button(engineer, 'Save request').click();
  await expect(engineer.getByRole('heading', { name: /Site request SR-/ })).toBeVisible();
  await button(engineer, 'Submit').click();
  await confirm(engineer, 'Submit');
  await expect(engineer.getByText('Submitted.')).toBeVisible();
  const address = new URL(engineer.url()).pathname;

  await lead.goto(`${origin()}${address}`);
  await expect(lead.getByLabel('Details')).toContainText('LKR 380,000.00');
  await expect(lead.getByLabel('Details')).toContainText('LKR 1,000,000.00');
  await picture(lead, testInfo, 'request-waiting-computer');
  await button(lead, 'Approve').click();
  await confirm(lead, 'Approve');
  await expect(lead.getByText('Approved.')).toBeVisible();
  const row = lead.getByRole('row', { name: new RegExp(material) });
  await expect(row).toContainText('80 BAG');
  await expect(row).toContainText('120 BAG');
  await picture(lead, testInfo, 'request-computer');
  await lead.setViewportSize(PHONE);
  await fits(lead);
  await picture(lead, testInfo, 'request-phone');

  // The engineer gets no price, on the page or from the address behind it.
  await engineer.reload();
  await expect(engineer.getByRole('row', { name: new RegExp(material) })).toContainText('120 BAG');
  await expect(engineer.getByRole('main')).not.toContainText('LKR');
  const answer = await engineer.evaluate(async (id) => (await fetch(`/api/v1/site-requests/${id}`)).text(), address.split('/').pop());
  expect(answer).not.toMatch(/expected|1900|380000/);

  await lead.setViewportSize(COMPUTER);
  await button(lead, 'Close request').click();
  await lead.getByRole('dialog').getByLabel('Reason').fill('Work stopped');
  await confirm(lead, 'Close request');
  await expect(lead.getByText('Closed.', { exact: true })).toBeVisible();
  await expect(lead.getByRole('row', { name: new RegExp(material) })).toContainText('200 BAG');
  await lead.getByRole('link', { name: 'Back to site requests' }).click();
  await expect(lead.getByRole('row', { name: /SR-/ })).toContainText('Closed');
  await picture(lead, testInfo, 'requests-computer');
  await lead.setViewportSize(PHONE);
  await fits(lead);

  for (const page of [engineer, lead]) await page.context().close();
});
