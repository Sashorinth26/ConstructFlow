// The goods receipt pages (M2.3). The server is pretend; its rules are tested in
// server/tests/api/receipts.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fail, fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const hex = (digit) => digit.repeat(24);
const [RECEIPT, ORDER, LINE, LINE2] = ['1', '2', '3', '4'].map(hex);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const cement = { name: 'Cement', unit: 'BAG', decimals: 0 };
const sand = { name: 'Sand', unit: 'M3', decimals: 2 };
const order = {
  id: ORDER, number: 'PO-2026-0001', supplier: { name: 'Lanka Cement' },
  lines: [
    { id: LINE, material: cement, outstanding: '120' },
    { id: LINE2, material: sand, outstanding: '2.5' },
  ],
};
const receipt = (more) => ({
  id: RECEIPT, number: 'GRN-2026-0001', purchaseOrderId: ORDER, orderNumber: 'PO-2026-0001', orderStatus: 'ISSUED',
  supplier: { code: 'SUP-0001', name: 'Lanka Cement' }, warehouseId: hex('7'), warehouseName: 'Central',
  deliveryNoteNumber: 'DN-1', receivedDate: '2026-12-29', status: 'DRAFT', version: 1, postedAt: null,
  youWorkedOnIt: false, history: [],
  lines: [
    {
      id: 'l1', orderLineId: LINE, material: cement, delivered: '75', accepted: '70', rejected: '5',
      reason: 'Torn bags', forSiteRequest: true, reserved: null, outstanding: '120',
    },
  ],
  ...more,
});
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const confirm = async (name) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
const sent = (requests) => requests.filter((r) => r.method !== 'GET');
const newPage = {
  'GET /purchase-orders?status=ISSUED&pageSize=100': () => ok([order]),
  'GET /purchase-orders?status=PARTLY_RECEIVED&pageSize=100': () => ok([]),
  [`GET /purchase-orders/${ORDER}`]: () => ok(order),
};

describe('goods receipt pages', () => {
  it('sends only the lines that were typed, with a zero for an empty box', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['SK']),
      ...newPage,
      'POST /goods-receipts': () => ok(receipt()),
      [`GET /goods-receipts/${RECEIPT}`]: () => ok(receipt()),
    });
    openApp(`/goods-receipts/new?order=${ORDER}`);
    await userEvent.type(await screen.findByLabelText('Delivery note number'), ' DN-1 ');
    await userEvent.type(screen.getByLabelText('Delivered (Cement)'), '75');
    await userEvent.type(screen.getByLabelText('Accepted (Cement)'), '75');
    expect(screen.getByText('On posting: +75 BAG into stock.')).toBeTruthy();
    await press('Save draft');
    await waitFor(() => expect(sent(requests)).toHaveLength(1));
    expect(sent(requests)[0].body).toMatchObject({
      purchaseOrderId: ORDER,
      deliveryNoteNumber: 'DN-1',
      lines: [{ orderLineId: LINE, delivered: '75', accepted: '75', rejected: '0' }],
    });
    expect(sent(requests)[0].body.lines).toHaveLength(1);
  });

  it('puts the server error beside the line it was sent for', async () => {
    fakeServer({
      'GET /auth/me': as(['SK']),
      ...newPage,
      'POST /goods-receipts': () =>
        fail(422, 'INVALID_INPUT', 'Say why it was rejected.', [{ field: 'lines.0.reason', message: 'Say why it was rejected.' }]),
    });
    openApp(`/goods-receipts/new?order=${ORDER}`);
    await userEvent.type(await screen.findByLabelText('Delivery note number'), 'DN-1');
    // Only the second line: the server calls it lines.0.
    await userEvent.type(screen.getByLabelText('Delivered (Sand)'), '1');
    await userEvent.type(screen.getByLabelText('Rejected (Sand)'), '1');
    await press('Save draft');
    await waitFor(() => expect(screen.getByLabelText('Why rejected (Sand)').getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getByLabelText('Why rejected (Cement)').getAttribute('aria-invalid')).toBeNull();
  });

  it('lets a warehouse manager post, once, with the version and a key', async () => {
    let posted = false;
    const requests = fakeServer({
      'GET /auth/me': as(['WM']),
      [`GET /goods-receipts/${RECEIPT}`]: () => ok(receipt(posted ? { status: 'POSTED', version: 2 } : {})),
      [`POST /goods-receipts/${RECEIPT}/post`]: () => {
        posted = true;
        return ok({ id: RECEIPT, status: 'POSTED', version: 2 });
      },
    });
    openApp(`/goods-receipts/${RECEIPT}`);
    expect(await screen.findByText('+70 BAG when posted')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByRole('main').textContent).not.toMatch(/price|LKR|Total/i);
    await press('Post');
    await confirm('Post');
    expect(await screen.findByText('Posted.')).toBeTruthy();
    expect(sent(requests)).toHaveLength(1);
    expect(sent(requests)[0].body).toEqual({ version: 1 });
    expect(sent(requests)[0].headers['idempotency-key']).toBeTruthy();
  });

  it('offers no decision to somebody who worked on the receipt, and says why', async () => {
    fakeServer({
      'GET /auth/me': as(['SK', 'WM']),
      [`GET /goods-receipts/${RECEIPT}`]: () => ok(receipt({ youWorkedOnIt: true })),
    });
    openApp(`/goods-receipts/${RECEIPT}`);
    expect(await screen.findByText(/another warehouse manager must post it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Post' })).toBeNull();
  });

  it('shows the receipts of an order and offers to receive more', async () => {
    fakeServer({
      'GET /auth/me': as(['SK']),
      [`GET /purchase-orders/${ORDER}`]: () =>
        ok({
          ...order, status: 'PARTLY_RECEIVED', version: 3, issuedAt: '2026-12-29T05:00:00.000Z', history: [],
          promisedDate: '2030-01-10', warehouseName: 'Central', requisitionNumber: 'REQ-1', quotationNumber: 'QT-1',
          lines: [{ id: LINE, material: cement, ordered: '120', accepted: '70', outstanding: '50', closed: '0', billed: '0', forRequest: '50' }],
        }),
      [`GET /goods-receipts?purchaseOrderId=${ORDER}&pageSize=100`]: () => ok([receipt({ status: 'POSTED' })]),
    });
    openApp(`/purchase-orders/${ORDER}`);
    expect(await screen.findByRole('link', { name: 'GRN-2026-0001' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Receive goods' }).getAttribute('href')).toBe(`/goods-receipts/new?order=${ORDER}`);
  });
});
