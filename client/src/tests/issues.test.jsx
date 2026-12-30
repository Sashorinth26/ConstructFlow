// The material issue pages and the stock of a site request (M2.4). The server is pretend;
// its rules are tested in server/tests/api/issues.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fail, fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const hex = (digit) => digit.repeat(24);
const [ISSUE, REQUEST, LINE, LINE2] = ['1', '2', '3', '4'].map(hex);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const cement = { name: 'Cement', unit: 'BAG', decimals: 0 };
const sand = { name: 'Sand', unit: 'M3', decimals: 2 };
const request = {
  id: REQUEST, number: 'SR-2026-0001', status: 'APPROVED', version: 3, site: { name: 'Tower', projectName: 'Heights' },
  planNumber: 'MP-1', warehouseName: 'Central', requiredDate: '2030-01-31', priority: 'NORMAL', history: [],
  submissionCount: 1, youWorkedOnIt: false, returned: null,
  lines: [
    { id: LINE, material: cement, quantity: '200', planFree: '300', reserved: '80', shortage: '120', closed: '0' },
    { id: LINE2, material: sand, quantity: '5', planFree: '1', reserved: '0', shortage: '5', closed: '0' },
  ],
};
const issue = (more) => ({
  id: ISSUE, number: 'ISS-2026-0001', siteRequestId: REQUEST, requestNumber: 'SR-2026-0001', requestStatus: 'APPROVED',
  site: { name: 'Tower', projectName: 'Heights' }, warehouseName: 'Central', vehicleNumber: 'WP LA-4821',
  correctsId: null, status: 'DRAFT', version: 1, youWorkedOnIt: false, history: [],
  lines: [{ id: 'l1', requestLineId: LINE, material: cement, quantity: '50', reserved: '80', received: '0', missing: '0' }],
  ...more,
});
const stock = {
  siteRequestId: REQUEST, requestNumber: 'SR-2026-0001', status: 'APPROVED', version: 3,
  lines: [
    {
      siteRequestLineId: LINE, material: cement, approved: '200', sent: '0', onHand: '130', free: '50',
      reserved: '80', buying: '90', unclaimed: '30', canReserve: '30',
    },
  ],
};
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const confirm = async (name) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
const sent = (requests) => requests.filter((r) => r.method !== 'GET');
const newPage = {
  'GET /site-requests?status=APPROVED&pageSize=100': () => ok([request]),
  'GET /site-requests?status=PARTLY_DELIVERED&pageSize=100': () => ok([]),
  [`GET /site-requests/${REQUEST}`]: () => ok(request),
};

describe('material issue pages', () => {
  it('offers only lines with reserved stock, and needs the vehicle number', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['SK']),
      ...newPage,
      'POST /material-issues': () => ok(issue()),
      [`GET /material-issues/${ISSUE}`]: () => ok(issue()),
    });
    openApp(`/material-issues/new?request=${REQUEST}`);
    await userEvent.type(await screen.findByLabelText('Send (Cement)'), '50');
    expect(screen.queryByLabelText('Send (Sand)')).toBeNull();
    await press('Save draft');
    expect(await screen.findByText('Enter the vehicle number.')).toBeTruthy();
    expect(sent(requests)).toHaveLength(0);
    await userEvent.type(screen.getByLabelText('Vehicle number'), ' WP LA-4821 ');
    await press('Save draft');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    expect(sent(requests)[0].body).toEqual({
      siteRequestId: REQUEST,
      vehicleNumber: 'WP LA-4821',
      lines: [{ requestLineId: LINE, quantity: '50' }],
    });
  });

  it('puts the server error beside the line', async () => {
    const message = 'Only 80 BAG is reserved for the request.';
    fakeServer({
      'GET /auth/me': as(['SK']),
      ...newPage,
      'POST /material-issues': () => fail(422, 'INVALID_INPUT', message, [{ field: 'lines.0.quantity', message }]),
    });
    openApp(`/material-issues/new?request=${REQUEST}`);
    await userEvent.type(await screen.findByLabelText('Vehicle number'), 'WP 1');
    await userEvent.type(screen.getByLabelText('Send (Cement)'), '81');
    await press('Save draft');
    await waitFor(() => expect(screen.getByLabelText('Send (Cement)').getAttribute('aria-invalid')).toBe('true'));
  });

  it('lets a warehouse manager dispatch, once, with the version and a key', async () => {
    let done = false;
    const requests = fakeServer({
      'GET /auth/me': as(['WM']),
      [`GET /material-issues/${ISSUE}`]: () => ok(issue(done ? { status: 'DISPATCHED', version: 2 } : {})),
      [`POST /material-issues/${ISSUE}/dispatch`]: () => {
        done = true;
        return ok({ id: ISSUE, status: 'DISPATCHED', version: 2 });
      },
    });
    openApp(`/material-issues/${ISSUE}`);
    expect(await screen.findByText('50 BAG leave the warehouse when dispatched')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByRole('main').textContent).not.toMatch(/price|LKR|Total/i);
    await press('Dispatch');
    await confirm('Dispatch');
    expect(await screen.findByText('Dispatched.')).toBeTruthy();
    expect(sent(requests)).toHaveLength(1);
    expect(sent(requests)[0].body).toEqual({ version: 1 });
    expect(sent(requests)[0].headers['idempotency-key']).toBeTruthy();
  });

  it('offers no decision to somebody who worked on the issue, and says why', async () => {
    fakeServer({
      'GET /auth/me': as(['SK', 'WM']),
      [`GET /material-issues/${ISSUE}`]: () => ok(issue({ youWorkedOnIt: true })),
    });
    openApp(`/material-issues/${ISSUE}`);
    expect(await screen.findByText(/another warehouse manager must dispatch it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dispatch' })).toBeNull();
  });

  it('offers the correct entry after a reversal', async () => {
    fakeServer({
      'GET /auth/me': as(['SK']),
      [`GET /material-issues/${ISSUE}`]: () => ok(issue({ status: 'REVERSED' })),
    });
    openApp(`/material-issues/${ISSUE}`);
    const link = await screen.findByRole('link', { name: 'Enter the correct dispatch' });
    expect(link.getAttribute('href')).toBe(`/material-issues/new?request=${REQUEST}&corrects=${ISSUE}`);
  });
});

describe('the stock of a site request', () => {
  const page = {
    [`GET /site-requests/${REQUEST}`]: () => ok(request),
    [`GET /reservations/requests/${REQUEST}`]: () => ok(stock),
  };

  it('shows the four figures and lets the warehouse manager reserve, with version and key', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['WM']),
      ...page,
      'POST /reservations': () => ok({ siteRequestId: REQUEST, siteRequestLineId: LINE, version: 4 }),
    });
    openApp(`/site-requests/${REQUEST}`);
    const table = await screen.findByRole('table', { name: 'Stock for each line' });
    for (const figure of ['50 BAG', '80 BAG', '90 BAG', '30 BAG']) expect(table.textContent).toContain(figure);
    expect(screen.getByText(/ends only when the goods are sent or the request is closed/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Reserve (Cement)'), '30');
    await press('Reserve free stock');
    expect(await screen.findByText('Reserved.')).toBeTruthy();
    expect(sent(requests)).toHaveLength(1);
    expect(sent(requests)[0].body).toEqual({ siteRequestLineId: LINE, quantity: '30', version: 3 });
    expect(sent(requests)[0].headers['idempotency-key']).toBeTruthy();
  });

  it('shows the figures without a reserve button to others who see stock', async () => {
    fakeServer({ 'GET /auth/me': as(['PJ']), ...page });
    openApp(`/site-requests/${REQUEST}`);
    await screen.findByRole('table', { name: 'Stock for each line' });
    expect(screen.queryByRole('button', { name: 'Reserve free stock' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Send goods' })).toBeNull();
  });
});
