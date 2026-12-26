// The project pages in a real browser. Owner: M3.
import path from 'node:path';

import { expect, test } from '@playwright/test';

const origin = () => process.env.E2E_ORIGIN;
const userFor = (name) => JSON.parse(process.env.E2E_USERS)[name];
const COMPUTER = { width: 1440, height: 900 };
const PHONE = { width: 360, height: 740 };
// Both browsers share one database, so each works on its own project.
const projectOf = (testInfo) => (testInfo.project.name === 'chrome' ? 'Harbour Heights' : 'Lake View');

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

// A step that needs a reason.
async function confirm(page, name) {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Reason').fill('Agreed with the client');
  await dialog.getByRole('button', { name, exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('projects: the administrator adds one with its first site', async ({ page }, testInfo) => {
  const name = `Station Mall ${testInfo.project.name}`;
  await page.setViewportSize(COMPUTER);
  await open(page, 'admin', '/projects');
  await button(page, 'Add project').click();
  await panel(page).getByLabel('Project name').fill(name);
  await panel(page).getByLabel('Client').fill('Station Estates');
  await panel(page).getByLabel('Location').fill('Kandy');
  await panel(page).getByLabel('Start date').fill('2026-12-10');
  await panel(page).getByLabel('Site name').fill('Block A');
  await panel(page).getByLabel('Site address').fill('2 Temple Street, Kandy');
  await button(panel(page), 'Save').click();

  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByRole('row', { name: /Block A/ })).toContainText('SITE-01');
  // The administrator creates; the project manager changes.
  await expect(page.getByRole('button', { name: /Edit project|Add site|Set to active/ })).toHaveCount(0);

  await page.getByRole('link', { name: 'Back to projects' }).click();
  await expect(button(page, name)).toBeVisible();
  await picture(page, testInfo, 'projects-computer');
  await page.setViewportSize(PHONE);
  await fits(page);
  await picture(page, testInfo, 'projects-phone');
});

test('projects: the manager runs a project and its sites', async ({ page }, testInfo) => {
  const name = projectOf(testInfo);
  await page.setViewportSize(COMPUTER);
  await open(page, 'director', '/projects');
  await button(page, name).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();

  await button(page, 'Set to active').click();
  await confirm(page, 'Set to active');
  await expect(button(page, 'Put on hold')).toBeVisible();

  await button(page, 'Add site').click();
  await panel(page).getByLabel('Site name').fill('Car park');
  await panel(page).getByLabel('Site address').fill('Dock Street, Colombo');
  await button(panel(page), 'Save').click();
  await expect(panel(page).getByRole('heading', { name: 'SITE-02 Car park' })).toBeVisible();

  await button(panel(page), 'Add phase').click();
  await panel(page).getByLabel('Phase name').fill('Foundation');
  await panel(page).getByLabel('Phase status').selectOption('IN_PROGRESS');
  await panel(page).getByLabel('Progress (%)').fill('40');
  await button(panel(page), 'Save').click();
  await expect(page.getByRole('row', { name: /Car park/ })).toContainText('40%');
  await picture(page, testInfo, 'project-computer');

  await button(panel(page), 'Close site').click();
  await expect(page.getByRole('dialog')).toContainText('are NOT checked yet');
  await confirm(page, 'Close site');
  await expect(button(panel(page), 'Open for correction')).toBeVisible();
  await expect(panel(page).getByRole('textbox')).toHaveCount(0);
  await button(panel(page), 'Open for correction').click();
  await confirm(page, 'Open for correction');
  await expect(button(panel(page), 'Close site')).toBeVisible();

  // The first site is still open, so the project cannot be completed.
  await button(panel(page), 'Close').click();
  await button(page, 'Complete project').click();
  await confirm(page, 'Complete project');
  await expect(page.getByRole('alert')).toContainText('Close these sites first: SITE-01 Main tower');

  await page.setViewportSize(PHONE);
  await fits(page);
  await picture(page, testInfo, 'project-phone');
  await button(page, 'Car park').click();
  await expect(panel(page)).toBeVisible();
  await expect(page.getByRole('table')).toBeHidden();
  await fits(page);
  await picture(page, testInfo, 'site-phone-panel');
});

test('projects: a site engineer sees only the own site', async ({ page }) => {
  await open(page, 'engineer', '/projects');
  await expect(page.getByRole('row')).toHaveCount(2);
  await button(page, 'Harbour Heights').click();
  await expect(page.getByRole('row', { name: /Main tower/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Car park/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Edit project|Add site|Put on hold|Close site/ })).toHaveCount(0);
  const status = await page.evaluate(async () => {
    const me = await (await fetch('/api/v1/auth/me')).json();
    const project = location.pathname.split('/').at(-1);
    const answer = await fetch(`/api/v1/projects/${project}/sites`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-csrf-token': me.data.csrfToken },
      body: JSON.stringify({ name: 'X', address: 'X' }),
    });
    return answer.status;
  });
  expect(status).toBe(403);
});

test('users: the administrator chooses projects and sites', async ({ page }, testInfo) => {
  await page.setViewportSize(COMPUTER);
  await open(page, 'admin', '/users');
  await button(page, 'Sunil Engineer').click();
  const sites = panel(page).getByRole('group', { name: 'Sites' });
  await expect(sites.getByRole('checkbox', { name: /SITE-01 Main tower/ }).first()).toBeVisible();
  await expect(panel(page).getByRole('group', { name: 'Projects' })).toContainText('Lake View');
  await picture(page, testInfo, 'user-places-computer');
});
