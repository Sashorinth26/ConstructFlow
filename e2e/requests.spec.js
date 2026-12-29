// A material plan and a site request from draft to closed in a real browser, on a computer
// and at phone width, with the requisition of its shortage (M1.2) and its request for
// quotation (M1.3), the comparison of its quotations (M1.4), its purchase order (M1.5), a goods
// receipt (M2.3) and a material issue (M2.4).
// Owner: M3.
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
  const row = lead.getByRole('table', { name: 'Lines', exact: true }).getByRole('row', { name: new RegExp(material) });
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

  // The procurement officer asks for the 120 short, on a phone.
  const officer = await open(browser, `officer.${testInfo.project.name}`, '/requisitions', PHONE);
  await button(officer, 'Add requisition').click();
  await expect(officer.getByRole('heading', { name: 'New requisition' })).toBeVisible();
  await choose(officer, 'Site request', `Block ${title}`);
  await expect(officer.getByLabel('Quantity')).toHaveValue('120');
  await expect(officer.getByText('Delivery warehouse: Central store')).toBeVisible();
  await expect(officer.getByText(/Available in the warehouse: 0 BAG/)).toBeVisible();
  await officer.getByLabel('Needed by').fill('2027-01-20');
  await fits(officer);
  await picture(officer, testInfo, 'requisition-new-phone');
  await button(officer, 'Save requisition').click();
  await expect(officer.getByRole('heading', { name: /Requisition REQ-/ })).toBeVisible();
  await button(officer, 'Submit').click();
  await confirm(officer, 'Submit');
  await expect(officer.getByText('Submitted.')).toBeVisible();
  await fits(officer);
  await picture(officer, testInfo, 'requisition-phone');

  const chief = await open(browser, `chief.${testInfo.project.name}`, new URL(officer.url()).pathname);
  await button(chief, 'Approve').click();
  await confirm(chief, 'Approve');
  await expect(chief.getByText('Approved.')).toBeVisible();
  const wanted = chief.getByRole('row', { name: new RegExp(material) });
  await expect(wanted).toContainText('120 BAG');
  await expect(chief.getByRole('main')).not.toContainText('LKR');
  await picture(chief, testInfo, 'requisition-computer');
  const requisition = new URL(chief.url()).pathname;

  // The officer asks a supplier for a price, on the phone.
  await officer.reload();
  await officer.getByRole('link', { name: 'New request for quotation' }).click();
  await expect(officer.getByRole('checkbox', { name: new RegExp(material) })).toBeChecked();
  await officer.getByRole('checkbox', { name: /Quarry Cement Traders/ }).check();
  await expect(officer.getByText(/Only one supplier is invited/)).toBeVisible();
  await officer.getByRole('checkbox', { name: /Hill Cement Depot/ }).check();
  await officer.getByLabel('Answer by').fill('2030-01-10');
  await fits(officer);
  await picture(officer, testInfo, 'rfq-new-phone');
  await button(officer, 'Save request').click();
  await expect(officer.getByRole('heading', { name: /Request for quotation RFQ-/ })).toBeVisible();
  await button(officer, 'Mark as sent').click();
  await expect(officer.getByRole('dialog')).toContainText('sends no email');
  await confirm(officer, 'Mark as sent');
  await expect(officer.getByText('Recorded as sent.')).toBeVisible();
  await fits(officer);
  await picture(officer, testInfo, 'rfq-phone');
  const rfq = new URL(officer.url()).pathname;

  // The manager cannot cancel the requisition now, and changes the weights.
  await chief.reload();
  await button(chief, 'Cancel requisition').click();
  await chief.getByRole('dialog').getByLabel('Reason').fill('Not needed');
  await confirm(chief, 'Cancel requisition');
  await expect(chief.getByRole('alert')).toContainText(/RFQ-.* is still open/);
  await chief.goto(`${origin()}${rfq}`);
  await chief.getByLabel('Price').fill('60');
  await chief.getByLabel('Delivery').fill('20');
  await button(chief, 'Save weights').click();
  await expect(chief.getByText('Weights saved.')).toBeVisible();
  await expect(chief.getByRole('main')).not.toContainText('LKR');
  await fits(chief);
  await picture(chief, testInfo, 'rfq-computer');
  await chief.goto(`${origin()}/rfqs`);
  await expect(chief.getByRole('row', { name: /RFQ-/ }).first()).toContainText('Sent');
  await picture(chief, testInfo, 'rfqs-computer');
  await chief.setViewportSize(PHONE);
  await fits(chief);
  await chief.setViewportSize(COMPUTER);

  // The officer enters and records the two quotations, on the phone.
  for (const [supplier, price, days] of [['Quarry Cement Traders', '1900', '7'], ['Hill Cement Depot', '1950', '10']]) {
    await officer.goto(`${origin()}${rfq}`);
    await officer.getByRole('link', { name: 'Add quotation' }).click();
    const select = officer.getByRole('combobox', { name: 'Supplier', exact: true });
    await select.selectOption({ label: supplier });
    await officer.getByLabel('Valid until').fill('2030-01-20');
    await officer.getByLabel('Delivery days').fill(days);
    await officer.getByLabel('Delivery charge (LKR)').fill('1500');
    await officer.getByLabel('Unit price (LKR)').fill(price);
    await expect(officer.getByText(/Total with delivery: LKR/)).toBeVisible();
    await fits(officer);
    await picture(officer, testInfo, 'quotation-new-phone');
    await button(officer, 'Save draft').click();
    await expect(officer.getByRole('heading', { name: /Quotation QT-/ })).toBeVisible();
    await button(officer, 'Record').click();
    await confirm(officer, 'Record');
    await expect(officer.getByText('Recorded.', { exact: true })).toBeVisible();
    await fits(officer);
    await picture(officer, testInfo, 'quotation-phone');
  }

  // The weights are fixed now, and the offers are compared.
  await officer.goto(`${origin()}${rfq}`);
  const comparison = officer.getByRole('region', { name: 'Comparison' });
  await expect(comparison).toContainText('price 60, delivery 20, quality 20');
  await expect(comparison.getByRole('row', { name: /Quarry/ })).toContainText('229500.00');
  await expect(officer.getByText('A quotation is recorded, so they are fixed.')).toBeVisible();
  await fits(officer);
  await picture(officer, testInfo, 'comparison-phone');
  await officer.setViewportSize(COMPUTER);
  await fits(officer);
  await picture(officer, testInfo, 'comparison-computer');
  // The offer that is second needs a reason.
  await button(officer, 'Select Hill Cement Depot').click();
  await officer.getByRole('dialog').getByLabel('Reason').fill('Delivers to the gate');
  await confirm(officer, 'Select');
  await expect(comparison).toContainText('Hill Cement Depot was selected by');
  await expect(comparison).toContainText('rank 2 of 2');
  await picture(officer, testInfo, 'comparison-selected');
  await officer.setViewportSize(PHONE);
  await fits(officer);

  // The officer orders the selected offer on the phone, and the manager approves it.
  await officer.goto(`${origin()}/quotations`);
  await officer.getByRole('button', { name: /QT-/ }).first().click();
  await officer.getByRole('link', { name: 'Create purchase order' }).click();
  await expect(officer.getByRole('region', { name: 'Fixed lines and prices' })).toContainText('1950.00');
  await officer.getByLabel('Promised delivery date').fill('2030-01-10');
  await fits(officer);
  await picture(officer, testInfo, 'order-new-phone');
  await button(officer, 'Save order').click();
  await expect(officer.getByRole('heading', { name: /Purchase order PO-/ })).toBeVisible();
  const order = new URL(officer.url()).pathname;
  await button(officer, 'Submit').click();
  await confirm(officer, 'Submit');
  await expect(officer.getByText('Submitted.')).toBeVisible();
  await chief.goto(`${origin()}${order}`);
  await button(chief, 'Approve').click();
  await confirm(chief, 'Approve');
  await expect(chief.getByText('Approved.')).toBeVisible();
  await officer.reload();
  await expect(officer.getByText('Within the budget of the project.')).toBeVisible();
  await button(officer, 'Issue').click();
  await confirm(officer, 'Issue');
  await expect(officer.getByText('Issued.', { exact: true })).toBeVisible();
  await fits(officer);
  await picture(officer, testInfo, 'order-phone');
  await officer.goto(`${origin()}/purchase-orders`);
  await expect(officer.getByRole('row', { name: /PO-/ }).first()).toContainText('Issued');
  await fits(officer);
  await picture(officer, testInfo, 'orders-phone');

  // The warehouse manager sees what is coming, and no price.
  const store = await open(browser, 'manager', order);
  await expect(store.getByRole('table', { name: 'Order lines' })).toContainText('120 BAG');
  await expect(store.getByRole('main')).not.toContainText(/LKR|price|1950/i);
  await picture(store, testInfo, 'order-warehouse-computer');
  await store.setViewportSize(PHONE);
  await fits(store);
  await store.context().close();

  // The storekeeper receives on a phone: 75 delivered, 70 accepted (M2.3).
  const keeper = await open(browser, 'keeper', order, PHONE);
  await keeper.getByRole('link', { name: 'Receive goods' }).click();
  await keeper.getByLabel('Delivery note number').fill(`DN-${title}-1`);
  await keeper.getByLabel(`Delivered (${material})`, { exact: true }).fill('75');
  await keeper.getByLabel(`Accepted (${material})`, { exact: true }).fill('70');
  await keeper.getByLabel(`Rejected (${material})`, { exact: true }).fill('5');
  await keeper.getByLabel(`Why rejected (${material})`, { exact: true }).fill('Torn bags');
  await fits(keeper);
  await picture(keeper, testInfo, 'receipt-new-phone');
  await button(keeper, 'Save draft').click();
  await expect(keeper.getByRole('heading', { name: /Goods receipt GRN-/ })).toBeVisible();
  await expect(button(keeper, 'Post')).toHaveCount(0);
  await fits(keeper);
  const receipt = new URL(keeper.url()).pathname;
  await keeper.context().close();

  const poster = await open(browser, 'manager', receipt);
  await button(poster, 'Post').click();
  await button(poster.getByRole('dialog'), 'Post').dblclick();
  await expect(poster.getByText('Posted.', { exact: true })).toBeVisible();
  await expect(poster.getByRole('row', { name: new RegExp(material) })).toContainText('70 BAG reserved for the site request');
  await expect(poster.getByRole('main')).not.toContainText(/LKR|price|1950/i);
  await expect(button(poster, 'Reverse')).toHaveCount(0);
  await picture(poster, testInfo, 'receipt-computer');
  await poster.context().close();

  const reverser = await open(browser, 'checker', receipt);
  await button(reverser, 'Reverse').click();
  await reverser.getByRole('dialog').getByLabel('Reason').fill('Wrong count');
  await confirm(reverser, 'Reverse');
  await expect(reverser.getByText('Reversed.', { exact: true }).first()).toBeVisible();
  await reverser.setViewportSize(PHONE);
  await fits(reverser);
  await picture(reverser, testInfo, 'receipt-reversed-phone');
  await reverser.context().close();

  // The manager cancels it again, so the rest of this journey starts from an approved requisition.
  await chief.reload();
  await expect(button(chief, 'Cancel order')).toBeVisible();
  await picture(chief, testInfo, 'order-computer');
  await button(chief, 'Cancel order').click();
  await chief.getByRole('dialog').getByLabel('Reason').fill('Ordered by mistake');
  await confirm(chief, 'Cancel order');
  await expect(chief.getByText('Cancelled.', { exact: true })).toBeVisible();

  // The finance manager reads the quotations, without the requests for quotation.
  const finance = await open(browser, 'finance', '/quotations');
  await expect(finance.getByRole('link', { name: 'RFQs' })).toHaveCount(0);
  await finance.getByRole('button', { name: /QT-/ }).first().click();
  await expect(finance.getByRole('region', { name: 'Comparison' })).toContainText('rank 2 of 2');
  await expect(finance.getByRole('main')).not.toContainText('Withdraw');
  await picture(finance, testInfo, 'quotation-finance');
  await finance.setViewportSize(PHONE);
  await fits(finance);
  await finance.context().close();

  // The storekeeper sends 50 of the reserved bags to the site, on a phone (M2.4).
  const sender = await open(browser, 'keeper', address, PHONE);
  await expect(sender.getByRole('table', { name: 'Stock for each line' })).toContainText('80 BAG');
  await expect(sender.getByText(/ends only when the goods are sent or the request is closed/)).toBeVisible();
  await fits(sender);
  await picture(sender, testInfo, 'request-stock-phone');
  await sender.getByRole('link', { name: 'Send goods' }).click();
  await sender.getByLabel('Vehicle number').fill('WP LA-4821');
  await sender.getByLabel(`Send (${material})`, { exact: true }).fill('50');
  await fits(sender);
  await picture(sender, testInfo, 'issue-new-phone');
  await button(sender, 'Save draft').click();
  await expect(sender.getByRole('heading', { name: /Material issue ISS-/ })).toBeVisible();
  await expect(button(sender, 'Dispatch')).toHaveCount(0);
  await fits(sender);
  const issue = new URL(sender.url()).pathname;
  await sender.context().close();

  const dispatcher = await open(browser, 'manager', issue);
  await button(dispatcher, 'Dispatch').click();
  await button(dispatcher.getByRole('dialog'), 'Dispatch').dblclick();
  await expect(dispatcher.getByText('Dispatched.', { exact: true })).toBeVisible();
  await expect(dispatcher.getByRole('row', { name: new RegExp(material) })).toContainText('50 BAG on the way to the site');
  await expect(dispatcher.getByRole('main')).not.toContainText(/LKR|price|1900/i);
  await picture(dispatcher, testInfo, 'issue-computer');
  await dispatcher.context().close();

  const returner = await open(browser, 'checker', issue);
  await button(returner, 'Reverse').click();
  await returner.getByRole('dialog').getByLabel('Reason').fill('Lorry broke down');
  await confirm(returner, 'Reverse');
  await expect(returner.getByText('Reversed.', { exact: true }).first()).toBeVisible();
  await returner.setViewportSize(PHONE);
  await fits(returner);
  await picture(returner, testInfo, 'issue-reversed-phone');
  await returner.context().close();

  await chief.goto(`${origin()}${requisition}`);

  await lead.setViewportSize(COMPUTER);
  await lead.reload();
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

  // Closing ended the claim of the requisition. It can still be cancelled.
  await chief.goto(`${origin()}${requisition}`);
  await expect(chief.getByText(/site request is closed/)).toBeVisible();
  await expect(chief.getByRole('row', { name: new RegExp(material) })).toContainText('0 BAG');
  await chief.getByRole('link', { name: 'Back to requisitions' }).click();
  await expect(chief.getByRole('row', { name: /REQ-/ }).first()).toContainText('Approved');
  await picture(chief, testInfo, 'requisitions-computer');
  await chief.setViewportSize(PHONE);
  await fits(chief);

  for (const page of [engineer, lead, officer, chief]) await page.context().close();
});
