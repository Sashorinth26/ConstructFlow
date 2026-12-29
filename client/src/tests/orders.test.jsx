// The purchase order pages (M1.5). The server is pretend; its rules are tested in
// server/tests/api/orders.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const hex = (digit) => digit.repeat(24);
const [ORDER, QUOTATION, LINE] = ['1', '2', '3'].map(hex);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const material = { name: 'Cement', unit: 'BAG', decimals: 0 };

// What the server sends; without prices it sends no price field at all.
const order = (prices, more) => ({
  id: ORDER, number: 'PO-2026-0001', quotationId: QUOTATION, quotationNumber: 'QT-2026-0001',
  quotationExpired: false, requisitionId: hex('4'), requisitionNumber: 'REQ-2026-0001', requestClosed: false,
  supplier: { id: hex('5'), code: 'SUP-0001', name: 'Lanka Cement' }, projectId: hex('6'), projectName: 'Harbour',
  warehouseId: hex('7'), warehouseName: 'Central', promisedDate: '2030-01-10', late: false, status: 'ISSUED',
  version: 4, submissionCount: 1, issuedAt: '2026-12-29T05:00:00.000Z', returned: null, priceConfirmed: null,
  pricesShown: prices, youWorkedOnIt: false, history: [],
  lines: [
    {
      id: LINE, material, ordered: '120', accepted: '0', outstanding: '120', closed: '0', billed: '0', forRequest: '120',
      ...(prices ? { netUnitPrice: '1920.00', lineTotal: '230400.00' } : {}),
    },
  ],
  ...(prices ? { deliveryCharge: '1500.00', total: '231900.00' } : {}),
  ...more,
});
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const confirm = async (name) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
const sent = (requests) => requests.filter((r) => r.method !== 'GET');

describe('purchase order pages', () => {
  it('shows a storekeeper quantities and dates, and no price column or total', async () => {
    fakeServer({ 'GET /auth/me': as(['SK']), [`GET /purchase-orders/${ORDER}`]: () => ok(order(false)) });
    openApp(`/purchase-orders/${ORDER}`);
    const table = await screen.findByRole('table', { name: 'Order lines' });
    expect(within(table).getAllByText('120 BAG').length).toBeGreaterThan(0);
    expect(screen.getByRole('main').textContent).not.toMatch(/price|LKR|Amount|Total/i);
  });

  it('says a reason or note was given where its text is not sent', async () => {
    const hidden = order(false, {
      status: 'DRAFT',
      returned: { time: '2026-12-29T05:00:00.000Z', reason: null },
      priceConfirmed: { at: '2026-12-29T05:00:00.000Z', note: null },
      history: [{ action: 'reject', by: 'Pat', time: '2026-12-29T05:00:00.000Z', changed: [], reasonHidden: true }],
    });
    fakeServer({ 'GET /auth/me': as(['SK']), [`GET /purchase-orders/${ORDER}`]: () => ok(hidden) });
    openApp(`/purchase-orders/${ORDER}`);
    expect(await screen.findByText(/Returned\. A reason was given; you may not see its text\./)).toBeTruthy();
    expect(screen.getByText(/A note was given; you may not see its text\./)).toBeTruthy();
    expect(screen.getByText('Reason given. You may not see its text.')).toBeTruthy();
  });

  it('creates an order with only the quotation and the promised date', async () => {
    const quotation = {
      id: QUOTATION, number: 'QT-2026-0001', requisitionNumber: 'REQ-2026-0001', requisitionCancelled: false,
      supplier: { name: 'Lanka Cement' }, validUntil: '2020-01-01', expired: true, deliveryDays: 3,
      deliveryCharge: '1500.00', total: '231900.00',
      lines: [{ id: 'q1', material, quantity: '120', netUnitPrice: '1920.00', lineTotal: '230400.00' }],
    };
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      'GET /quotations?status=SELECTED&pageSize=100': () => ok([quotation]),
      'GET /purchase-orders?pageSize=100': () => ok([]),
      [`GET /quotations/${QUOTATION}`]: () => ok(quotation),
      'POST /purchase-orders': () => ok(order(true, { status: 'DRAFT' })),
      [`GET /purchase-orders/${ORDER}`]: () => ok(order(true, { status: 'DRAFT' })),
    });
    openApp(`/purchase-orders/new?quotation=${QUOTATION}`);
    expect(await screen.findByText(/This quotation has expired/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Promised delivery date'), '2030-01-10');
    await press('Save order');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    expect(sent(requests)[0].body).toEqual({ quotationId: QUOTATION, promisedDate: '2030-01-10' });
  });

  it('asks how the price was confirmed before issuing an expired offer, and sends a key', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      [`GET /purchase-orders/${ORDER}`]: () => ok(order(true, { status: 'APPROVED', quotationExpired: true })),
      [`POST /purchase-orders/${ORDER}/issue`]: () => ok({ id: ORDER, status: 'ISSUED', version: 5 }),
    });
    openApp(`/purchase-orders/${ORDER}`);
    await press('Issue');
    await confirm('Issue');
    expect(screen.getByText('Fill in this box.')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Price confirmation'), 'Confirmed by phone');
    await confirm('Issue');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    expect(sent(requests)[0].body).toEqual({ version: 4, priceNote: 'Confirmed by phone' });
    expect(sent(requests)[0].headers['idempotency-key']).toBeTruthy();
  });

  it('closes short only the ticked lines, with a reason and a key', async () => {
    const second = { ...order(true).lines[0], id: hex('8'), material: { ...material, name: 'Sand' } };
    const requests = fakeServer({
      'GET /auth/me': as(['PM']),
      [`GET /purchase-orders/${ORDER}`]: () => ok(order(true, { lines: [order(true).lines[0], second] })),
      [`POST /purchase-orders/${ORDER}/close-short`]: () => ok({ id: ORDER, status: 'ISSUED', version: 5 }),
    });
    openApp(`/purchase-orders/${ORDER}`);
    await userEvent.click(await screen.findByRole('checkbox', { name: /Sand/ }));
    await press('Close short');
    await userEvent.type(screen.getByLabelText('Reason'), 'No stock');
    await confirm('Close short');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    expect(sent(requests)[0].body).toEqual({ version: 4, reason: 'No stock', lineIds: [LINE] });
    expect(sent(requests)[0].headers['idempotency-key']).toBeTruthy();
  });

  it('tells over budget, with the shortfall only when the server sends it', async () => {
    fakeServer({
      'GET /auth/me': as(['PO']),
      [`GET /purchase-orders/${ORDER}`]: () =>
        ok(order(true, { status: 'APPROVED', budget: { state: 'OVER', shortfall: null } })),
    });
    openApp(`/purchase-orders/${ORDER}`);
    expect(await screen.findByText('Over the budget of the project. It cannot be issued.')).toBeTruthy();
    expect(screen.getByRole('main').textContent).not.toMatch(/Short by/);
  });
});
