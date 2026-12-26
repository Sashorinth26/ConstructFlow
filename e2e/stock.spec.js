// Suppliers, opening stock and stock value in a real browser. Owner: M3.
import path from 'node:path';

import { expect, test } from '@playwright/test';

const origin = () => process.env.E2E_ORIGIN;
const userFor = (name) => JSON.parse(process.env.E2E_USERS)[name];
const COMPUTER = { width: 1440, height: 900 };
const PHONE = { width: 360, height: 740 };
// Both browsers share one database, so each posts its own material.
const materialOf = (testInfo) => (testInfo.project.name === 'chrome' ? 'Cement OPC 43' : 'River sand');
// A cost that cannot appear by chance.
const COST = '9137264.53';
const SECRET = /9137264|913726453|63960851|6396085171|unitCostCents|valueCents|averageCost|totalValue/;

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

const fits = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const panel = (page) => page.locator('section[aria-labelledby="panel-title"]');
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

// Every answer of the server while the page is used.
function collectAnswers(page) {
  const answers = [];
  page.on('response', async (response) => {
    if (response.url().includes('/api/')) answers.push(response.text().catch(() => ''));
  });
  return async () => (await Promise.all(answers)).join('\n');
}

async function choose(select, text) {
  const value = await select.locator('option', { hasText: text }).first().getAttribute('value');
  await select.selectOption(value);
}

test('suppliers: a procurement manager adds, edits and deactivates one', async ({ page }, testInfo) => {
  const name = testInfo.project.name === 'chrome' ? 'Lanka Cement' : 'Steel House';
  await page.setViewportSize(COMPUTER);
  await open(page, 'buyer', '/suppliers');
  await button(page, 'Add supplier').click();
  await panel(page).getByLabel('Supplier name').fill(name);
  await panel(page).getByLabel('Contact person').fill('Saman Perera');
  await panel(page).getByLabel('Phone').fill('011 234 5678');
  await panel(page).getByRole('checkbox', { name: 'Cement and concrete' }).check();
  await button(panel(page), 'Save').click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByLabel('Supplier details')).toContainText('New');
  await button(page, 'Edit supplier').click();
  await panel(page).getByLabel('Address (optional)').fill('12 Harbour Road');
  await button(panel(page), 'Save').click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await button(panel(page), 'Close').click();
  await picture(page, testInfo, 'supplier-computer');
  await button(page, 'Deactivate').click();
  await page.getByRole('dialog').getByLabel('Reason').fill('Slow deliveries');
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Reason: Slow deliveries')).toBeVisible();

  await page.getByRole('link', { name: 'Back to suppliers' }).click();
  await expect(button(page, name)).toBeVisible();
  await picture(page, testInfo, 'suppliers-computer');
  await page.setViewportSize(PHONE);
  await fits(page);
  await picture(page, testInfo, 'suppliers-phone');
});

test('stock: post, set levels, reverse by another, and no cost on the way', async ({ page, browser }, testInfo) => {
  const material = materialOf(testInfo);
  const answers = collectAnswers(page);
  await page.setViewportSize(COMPUTER);
  await open(page, 'manager', '/stock');
  await button(page, 'Post opening stock').click();
  await choose(panel(page).getByLabel('Warehouse'), 'Central store');
  await choose(panel(page).getByLabel('Material'), material);
  await panel(page).getByLabel('Quantity').fill('7');
  await panel(page).getByLabel('Cost of one unit (LKR)').fill(COST);
  await picture(page, testInfo, 'opening-computer');
  await button(panel(page), 'Post opening stock').click();
  await expect(page.getByRole('dialog')).toContainText(`Post 7 `);
  await expect(page.getByRole('dialog')).toContainText('LKR 9,137,264.53 each to Central store?');
  await picture(page, testInfo, 'opening-question');
  await button(page.getByRole('dialog'), 'Post').dblclick();
  await expect(page.getByText('Opening stock posted.')).toBeVisible();
  await expect(panel(page).getByText('Another warehouse manager can reverse it')).toBeVisible();

  await panel(page).getByLabel('Reorder level').fill('2');
  await panel(page).getByLabel('Target level').fill('20');
  await button(panel(page), 'Save levels').click();
  await expect(page.getByText('Levels saved.')).toBeVisible();
  await picture(page, testInfo, 'stock-computer');
  await page.goto(`${origin()}/stock/movements`);
  await expect(page.getByRole('row', { name: new RegExp(material) })).toContainText('+7');
  await picture(page, testInfo, 'movements-computer');
  await page.setViewportSize(PHONE);
  await fits(page);
  await page.goto(`${origin()}/stock`);
  await expect(button(page, material)).toBeVisible();
  await fits(page);
  await picture(page, testInfo, 'stock-phone');
  await button(page, material).click();
  await expect(panel(page).getByText('Opening stock posted')).toBeVisible();
  await fits(page);
  await picture(page, testInfo, 'stock-phone-panel');

  // The warehouse manager asks for the report past the menu.
  const report = await page.evaluate(async () => (await fetch('/api/v1/reports/finance/stock-value')).status);
  expect(report).toBe(403);
  expect(await answers()).not.toMatch(SECRET);

  const finance = await browser.newContext();
  const reader = await finance.newPage();
  await reader.setViewportSize(COMPUTER);
  await open(reader, 'finance', '/stock-value');
  await expect(reader.getByText('LKR 63,960,851.71').first()).toBeVisible();
  await picture(reader, testInfo, 'value-computer');
  await reader.setViewportSize(PHONE);
  await fits(reader);
  await picture(reader, testInfo, 'value-phone');
  await finance.close();

  const other = await browser.newContext();
  const checker = await other.newPage();
  await open(checker, 'checker', '/stock');
  await button(checker, material).click();
  await button(panel(checker), 'Reverse opening stock').click();
  await checker.getByRole('dialog').getByLabel('Reason').fill('Counted wrongly');
  await checker.getByRole('dialog').getByRole('button', { name: 'Reverse' }).click();
  await expect(checker.getByText('Opening stock reversed.')).toBeVisible();
  await other.close();
});
