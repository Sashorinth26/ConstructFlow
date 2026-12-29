// The request for quotation pages (M1.3). The server is pretend; its rules are tested in
// server/tests/api/rfqs.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const hex = (digit) => digit.repeat(24);
const [ID, REQUISITION, CEMENT_LINE, SAND_LINE, LANKA, STEEL] = ['1', '2', '3', '4', '5', '6'].map(hex);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const supplier = (id, name, category) => ({ id, name, code: 'SUP', active: true, categories: [category] });
const requisition = {
  id: REQUISITION, number: 'REQ-2026-0001', sourceType: 'REPLENISHMENT', status: 'APPROVED', requestClosed: false,
  projectName: null, warehouseName: 'Central', requiredDate: '2030-01-20', version: 3, submissionCount: 1,
  returned: null, youWorkedOnIt: false, history: [],
  lines: [
    { id: CEMENT_LINE, materialId: 'm1', material: { name: 'Cement', unit: 'BAG' }, quantity: '50' },
    { id: SAND_LINE, materialId: 'm2', material: { name: 'Sand', unit: 'M3' }, quantity: '2.50' },
  ],
};
const made = (more) => ({
  id: ID, number: 'RFQ-2026-0001', requisitionId: REQUISITION, requisitionNumber: 'REQ-2026-0001',
  requisitionStatus: 'APPROVED', requestClosed: false, projectName: null, warehouseName: 'Central',
  requiredDate: '2030-01-20', dueDate: '2030-01-10', status: 'DRAFT', version: 2,
  weights: { price: 50, delivery: 30, quality: 20 }, weightsLocked: false,
  suppliers: [supplier(LANKA, 'Lanka Cement', 'CEMENT_CONCRETE')],
  lines: [{ id: 'r1', requisitionLineId: CEMENT_LINE, materialId: 'm1', material: { name: 'Cement', unit: 'BAG' }, quantity: '50' }],
  history: [],
  ...more,
});
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const confirm = async (name) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
const DETAIL = `GET /rfqs/${ID}`;

describe('request for quotation pages', () => {
  it('ticks the free lines, marks a supplier who matches none, and sends only the choices', async () => {
    const taken = made({
      number: 'RFQ-2026-0007',
      id: hex('7'),
      lines: [{ requisitionLineId: SAND_LINE, material: { name: 'Sand', unit: 'M3' }, quantity: '2.50' }],
    });
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      'GET /requisitions?status=APPROVED&pageSize=100': () => ok([requisition]),
      'GET /requisitions?status=PARTLY_ORDERED&pageSize=100': () => ok([]),
      [`GET /requisitions/${REQUISITION}`]: () =>
        ok({
          ...requisition,
          lines: [
            ...requisition.lines,
            { id: hex('f'), materialId: 'm1', material: { name: 'Gravel', unit: 'M3' }, quantity: '1', released: {} },
          ],
        }),
      [`GET /rfqs?requisitionId=${REQUISITION}&pageSize=100`]: () => ok([taken]),
      'GET /suppliers?active=true&pageSize=100': () =>
        ok([supplier(LANKA, 'Lanka Cement', 'CEMENT_CONCRETE'), supplier(STEEL, 'City Steel', 'STEEL')]),
      'GET /materials/m1': () => ok({ category: 'CEMENT_CONCRETE' }),
      'GET /materials/m2': () => ok({ category: 'AGGREGATES' }),
      'POST /rfqs': () => ok(made()),
      [DETAIL]: () => ok(made()),
    });
    openApp(`/rfqs/new?requisition=${REQUISITION}`);
    expect((await screen.findByRole('checkbox', { name: 'Cement: 50 BAG' })).checked).toBe(true);
    expect(screen.getByText('Sand is already in RFQ-2026-0007.')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Sand/ })).toBeNull();
    // A released line is never asked for again (D153).
    expect(screen.queryByRole('checkbox', { name: /Gravel/ })).toBeNull();
    expect(await screen.findByRole('checkbox', { name: /City Steel.*No chosen line is in these categories/ })).toBeTruthy();
    await userEvent.click(screen.getByRole('checkbox', { name: /Lanka Cement: Cement and concrete$/ }));
    expect(screen.getByText(/Only one supplier is invited/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Answer by'), '2030-01-10');
    await press('Save request');
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true));
    expect(requests.find((r) => r.method === 'POST').body).toEqual({
      requisitionId: REQUISITION,
      supplierIds: [LANKA],
      dueDate: '2030-01-10',
      lineIds: [CEMENT_LINE],
    });
  });

  it('marks as sent with the version, says that no email goes, and offers an officer no weights', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      [DETAIL]: () =>
        ok(made({ history: ['setWeights', 'send'].map((action) => ({ action, by: 'A', time: '2026-12-28T05:00:00Z', changed: [] })) })),
      [`POST /rfqs/${ID}/send`]: () => ok(made({ status: 'SENT' })),
    });
    openApp(`/rfqs/${ID}`);
    expect(await screen.findByText('Weights changed')).toBeTruthy();
    expect(screen.getByText('Marked as sent', { selector: 'span' })).toBeTruthy();
    await press('Mark as sent');
    expect(within(await screen.findByRole('dialog')).getByText(/sends no email/)).toBeTruthy();
    expect(screen.queryByLabelText('Price')).toBeNull();
    await confirm('Mark as sent');
    await screen.findByText('Recorded as sent.');
    expect(requests.find((r) => r.method === 'POST').body).toEqual({ version: 2 });
    expect(screen.getByRole('main').textContent).not.toMatch(/LKR|quoted|ordered/i);
  });

  it('lets the manager change the weights only when they total 100, and nothing else', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PM']),
      [DETAIL]: () => ok(made()),
      [`PUT /rfqs/${ID}/weights`]: () => ok(made()),
    });
    openApp(`/rfqs/${ID}`);
    const price = await screen.findByLabelText('Price');
    expect(screen.queryByRole('button', { name: 'Mark as sent' })).toBeNull();
    await userEvent.clear(price);
    await userEvent.type(price, '60');
    await press('Save weights');
    expect(screen.getByRole('alert').textContent).toMatch(/total 100/);
    expect(requests.some((r) => r.method === 'PUT')).toBe(false);
    await userEvent.clear(screen.getByLabelText('Delivery'));
    await userEvent.type(screen.getByLabelText('Delivery'), '20');
    await press('Save weights');
    await screen.findByText('Weights saved.');
    expect(requests.find((r) => r.method === 'PUT').body).toEqual({ version: 2, price: 60, delivery: 20, quality: 20 });
  });

  it('shows a requisition its requests, with a new one only while it can be asked for', async () => {
    fakeServer({
      'GET /auth/me': as(['PO']),
      [`GET /requisitions/${REQUISITION}`]: () => ok(requisition),
      [`GET /rfqs?requisitionId=${REQUISITION}&pageSize=100`]: () => ok([made({ status: 'SENT' })]),
    });
    openApp(`/requisitions/${REQUISITION}`);
    expect(await screen.findByRole('link', { name: 'RFQ-2026-0001' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'New request for quotation' })).toBeTruthy();
  });
});
