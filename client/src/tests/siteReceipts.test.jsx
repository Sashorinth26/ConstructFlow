// The site receipt, site stock and missing delivery pages. The server is pretend; its rules
// are tested in server/tests/api/siteReceipts.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fail, fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const hex = (digit) => digit.repeat(24);
const [ISSUE, RECEIPT, RECORD, REQUEST] = ['1', '2', '3', '4'].map(hex);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const cement = { name: 'Cement', unit: 'BAG', decimals: 0 };
const issue = {
  id: ISSUE, number: 'ISS-2026-0001', status: 'DISPATCHED', site: { name: 'Tower', projectName: 'Heights' },
  warehouseName: 'Central', vehicleNumber: 'WP 1', dispatchedAt: '2026-01-01T05:00:00.000Z',
  lines: [{ id: 'l1', material: cement, quantity: '80' }],
};
const receipt = (more) => ({
  id: RECEIPT, number: 'SRC-2026-0001', issueNumber: 'ISS-2026-0001', site: { name: 'Tower', projectName: 'Heights' },
  warehouseName: 'Central', receivedDate: '2026-12-30', status: 'POSTED', version: 1, youWorkedOnIt: false,
  reverseReason: null, history: [], discrepancies: [{ id: RECORD, number: 'TD-2026-0001', status: 'OPEN' }],
  lines: [{ id: 'r1', material: cement, sent: '80', accepted: '75', missing: '5', missingReason: 'Short' }],
  ...more,
});
const record = (more) => ({
  id: RECORD, number: 'TD-2026-0001', issueNumber: 'ISS-2026-0001', siteRequestId: REQUEST, material: cement,
  missing: '5', site: { name: 'Tower', projectName: 'Heights' }, warehouseName: 'Central', note: 'Short',
  foundNote: null, decision: null, cancelledReason: null, replacement: null, status: 'OPEN', version: 1, daysOpen: 2,
  youWorkedOnIt: false, youDecided: false, history: [], ...more,
});
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const confirm = async (name) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
const sent = (requests) => requests.filter((r) => r.method !== 'GET');
const page = (items) => ({ status: 200, body: { data: items, meta: { total: items.length, page: 1, pageSize: 25 } } });

describe('site receipts', () => {
  const lists = {
    'GET /material-issues?status=DISPATCHED&pageSize=100': () => page([issue]),
    'GET /site-receipts?page=1&pageSize=25': () => page([]),
  };

  it('shows the waiting deliveries first; only the site engineer can open one', async () => {
    fakeServer({ 'GET /auth/me': as(['SE']), ...lists });
    openApp('/site-receipts');
    const waiting = await screen.findByRole('region', { name: 'Waiting for confirmation' });
    expect(await within(waiting).findByRole('button', { name: 'ISS-2026-0001' })).toBeTruthy();
  });

  it('gives others no way to confirm', async () => {
    fakeServer({ 'GET /auth/me': as(['PJ']), ...lists });
    openApp('/site-receipts');
    expect(await screen.findByText('ISS-2026-0001')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ISS-2026-0001' })).toBeNull();
  });

  it('confirms once, after asking, with every line and a key; an empty missing box is none', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['SE']),
      [`GET /material-issues/${ISSUE}`]: () => ok(issue),
      'POST /site-receipts': () => ok({ id: RECEIPT, status: 'POSTED', version: 1 }),
      [`GET /site-receipts/${RECEIPT}`]: () => ok(receipt()),
    });
    openApp(`/site-receipts/new?issue=${ISSUE}`);
    await userEvent.type(await screen.findByLabelText('Accepted (Cement)'), '80');
    await press('Confirm delivery');
    expect(sent(requests)).toHaveLength(0);
    await confirm('Confirm');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    const [made] = sent(requests);
    expect(made.body).toMatchObject({ materialIssueId: ISSUE, lines: [{ issueLineId: 'l1', accepted: '80', missing: '0' }] });
    expect(made.headers['idempotency-key']).toBeTruthy();
  });

  it('puts the server error beside the field', async () => {
    const message = 'Say why it is missing.';
    fakeServer({
      'GET /auth/me': as(['SE']),
      [`GET /material-issues/${ISSUE}`]: () => ok(issue),
      'POST /site-receipts': () => fail(422, 'INVALID_INPUT', message, [{ field: 'lines.0.reason', message }]),
    });
    openApp(`/site-receipts/new?issue=${ISSUE}`);
    await userEvent.type(await screen.findByLabelText('Accepted (Cement)'), '75');
    await userEvent.type(screen.getByLabelText('Missing (Cement)'), '5');
    await press('Confirm delivery');
    await confirm('Confirm');
    await waitFor(() => expect(screen.getByLabelText('Reason (Cement)').getAttribute('aria-invalid')).toBe('true'));
  });

  it('lets the project manager reverse with a reason', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PJ']),
      [`GET /site-receipts/${RECEIPT}`]: () => ok(receipt()),
      [`POST /site-receipts/${RECEIPT}/reverse`]: () => ok({ id: RECEIPT, status: 'REVERSED', version: 2 }),
    });
    openApp(`/site-receipts/${RECEIPT}`);
    expect((await screen.findByRole('link', { name: 'TD-2026-0001' })).getAttribute('href')).toContain(RECORD);
    await press('Reverse');
    await userEvent.type(within(await screen.findByRole('dialog')).getByLabelText('Reason'), 'Wrong count');
    await confirm('Reverse');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    expect(sent(requests)[0].body).toEqual({ version: 1, reason: 'Wrong count' });
  });

  it('shows what each site holds', async () => {
    fakeServer({
      'GET /auth/me': as(['SE']),
      'GET /site-balances?page=1&pageSize=25': () =>
        page([{ id: 'b1', site: { name: 'Tower', projectName: 'Heights' }, material: cement, onSite: '75' }]),
    });
    openApp('/site-stock');
    expect(await screen.findByText('75 BAG')).toBeTruthy();
  });
});

describe('missing deliveries', () => {
  const list = { 'GET /transit-discrepancies?page=1&pageSize=25': () => page([record()]) };

  it('shows no number of days once it is decided', async () => {
    fakeServer({
      'GET /auth/me': as(['FM']),
      'GET /transit-discrepancies?page=1&pageSize=25': () => page([record({ status: 'LOSS_AUTHORIZED', daysOpen: null })]),
    });
    openApp('/transit-discrepancies');
    const row = (await screen.findByRole('button', { name: 'TD-2026-0001' })).closest('tr');
    expect(within(row).getByText('–')).toBeTruthy();
  });

  it('lets the finance manager authorize the loss with a note', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['FM']),
      ...list,
      [`GET /transit-discrepancies/${RECORD}`]: () => ok(record()),
      [`POST /transit-discrepancies/${RECORD}/decide`]: () => ok({ id: RECORD, status: 'LOSS_AUTHORIZED', version: 2 }),
    });
    openApp(`/transit-discrepancies?record=${RECORD}`);
    expect(screen.queryByRole('button', { name: 'Return to stock' })).toBeNull();
    await press('Authorize loss');
    await userEvent.type(within(await screen.findByRole('dialog')).getByLabelText('Note'), 'Lost on the road');
    await confirm('Authorize loss');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    expect(sent(requests)[0].body).toEqual({ version: 1, decision: 'LOSS_AUTHORIZED', note: 'Lost on the road' });
    expect(sent(requests)[0].headers['idempotency-key']).toBeTruthy();
  });

  it('gives no decision button to somebody who handled the goods', async () => {
    fakeServer({
      'GET /auth/me': as(['FM']),
      ...list,
      [`GET /transit-discrepancies/${RECORD}`]: () => ok(record({ youWorkedOnIt: true })),
    });
    openApp(`/transit-discrepancies?record=${RECORD}`);
    expect(await screen.findByText(/another finance manager must decide/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Authorize loss' })).toBeNull();
  });

  it('offers the warehouse manager only "Confirm found", and the storekeeper a replacement after the decision', async () => {
    fakeServer({
      'GET /auth/me': as(['WM']),
      ...list,
      [`GET /transit-discrepancies/${RECORD}`]: () => ok(record()),
    });
    openApp(`/transit-discrepancies?record=${RECORD}`);
    expect(await screen.findByRole('button', { name: 'Confirm found' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Authorize loss' })).toBeNull();
  });

  it('links to the replacement form once decided', async () => {
    fakeServer({
      'GET /auth/me': as(['SK']),
      ...list,
      [`GET /transit-discrepancies/${RECORD}`]: () => ok(record({ status: 'LOSS_AUTHORIZED' })),
    });
    openApp(`/transit-discrepancies?record=${RECORD}`);
    const link = await screen.findByRole('link', { name: 'Send a replacement' });
    expect(link.getAttribute('href')).toBe(`/material-issues/new?request=${REQUEST}&replaces=${RECORD}`);
  });
});
