// The site request pages (M3.3). The server is pretend; its rules are tested in
// server/tests/api/siteRequests.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fail, fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const ID = '1'.repeat(24);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const line = (more) => ({
  id: 'l1', planLineId: 'p1', materialId: 'm1', material: { code: 'MAT-0001', name: 'Cement', unit: 'BAG' },
  quantity: '200', planFree: '300', reserved: '0', shortage: '0', received: '0', closed: '0', ...more,
});
const request = (more, lineMore) => ({
  id: ID, number: 'SR-2026-0001', siteId: 's1', site: { code: 'SITE-01', name: 'Tower', projectName: 'Harbour' },
  materialPlanId: 'mp1', planNumber: 'MP-2026-0001', warehouseId: 'w1', warehouseName: 'Central',
  priority: 'NORMAL', requiredDate: '2027-01-15', status: 'SUBMITTED', version: 2, submissionCount: 1,
  returned: null, youWorkedOnIt: false, history: [], lines: [line(lineMore)], ...more,
});
const PATH = `GET /site-requests/${ID}`;
const APPROVE = `POST /site-requests/${ID}/approve`;
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const confirm = async (name) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));

describe('site request page', () => {
  it('approves with the version and a key, once, and sends a typed estimate', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PJ']),
      [PATH]: () => ok(request({ budget: { approved: true, available: '1000000.00' }, expectedValue: null }, { expectedPrice: null })),
      [APPROVE]: () => ok({ id: ID, status: 'APPROVED', version: 3 }),
    });
    openApp(`/site-requests/${ID}`);
    await userEvent.type(await screen.findByLabelText('Estimated price of Cement (LKR)'), '2000.00');
    await press('Approve');
    await confirm('Approve');
    await screen.findByText('Approved.');
    const sent = requests.filter((r) => r.path === `/site-requests/${ID}/approve`);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toEqual({ version: 2, estimates: [{ lineId: 'l1', price: '2000.00' }] });
    expect(sent[0].headers['idempotency-key']).toEqual(expect.any(String));
    expect(sent[0].headers['x-csrf-token']).toBe('t1');
  });

  it('blocks approval without a budget', async () => {
    fakeServer({
      'GET /auth/me': as(['PJ']),
      [PATH]: () => ok(request({ budget: { approved: false, available: null }, expectedValue: '1.00' }, { expectedPrice: '1.00' })),
    });
    openApp(`/site-requests/${ID}`);
    expect(await screen.findByText(/no approved budget/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve' }).disabled).toBe(true);
  });

  it('shows no price and no budget when the server sends none, and offers only what the role may do', async () => {
    fakeServer({ 'GET /auth/me': as(['SE']), [PATH]: () => ok(request()) });
    openApp(`/site-requests/${ID}`);
    await screen.findByRole('button', { name: 'Cancel request' });
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.getByRole('main').textContent).not.toMatch(/price|LKR|Budget|value/i);
  });

  it('says why the server refused', async () => {
    fakeServer({
      'GET /auth/me': as(['PJ']),
      [PATH]: () => ok(request({}, { expectedPrice: '1.00' })),
      [APPROVE]: () => fail(409, 'BUDGET_EXCEEDED', 'This is more than the budget has left.'),
    });
    openApp(`/site-requests/${ID}`);
    await press('Approve');
    await confirm('Approve');
    expect(await screen.findByText(/more than the budget has left/)).toBeTruthy();
  });

  it('needs a reason to close', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PJ']),
      [PATH]: () => ok(request({ status: 'APPROVED', version: 3 })),
      [`POST /site-requests/${ID}/close`]: () => ok({ id: ID, status: 'CLOSED', version: 4 }),
    });
    openApp(`/site-requests/${ID}`);
    await press('Close request');
    await confirm('Close request');
    expect(screen.getByText('Give a reason.')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Reason'), 'Stopped');
    await confirm('Close request');
    await waitFor(() => expect(requests.some((r) => r.path.endsWith('/close'))).toBe(true));
    expect(requests.find((r) => r.path.endsWith('/close')).body).toEqual({ version: 3, reason: 'Stopped' });
  });
});
