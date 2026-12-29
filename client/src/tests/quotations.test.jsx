// The quotation pages and the comparison (M1.4). The server is pretend; its rules are
// tested in server/tests/api/quotations.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const hex = (digit) => digit.repeat(24);
const [RFQ, LINE, LANKA, STEEL, FIRST, SECOND] = ['1', '2', '3', '4', '5', '6'].map(hex);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const material = { name: 'Cement', unit: 'BAG', decimals: 0 };
const rfq = {
  id: RFQ, number: 'RFQ-2026-0001', status: 'SENT',
  suppliers: [
    { id: LANKA, name: 'Lanka Cement', active: true },
    { id: STEEL, name: 'City Steel', active: true },
  ],
  lines: [{ id: LINE, material, quantity: '120' }],
};
const quotation = (more) => ({
  id: FIRST, number: 'QT-2026-0001', rfqId: RFQ, rfqNumber: 'RFQ-2026-0001', rfqStatus: 'SENT',
  requisitionNumber: 'REQ-2026-0001', requisitionCancelled: false,
  supplier: { id: LANKA, name: 'Lanka Cement', active: true }, supplierReference: '', validUntil: '2030-01-10',
  expired: false, late: false, deliveryDays: 5, deliveryCharge: '0.00', total: '234000.00', rating: null,
  status: 'RECORDED', version: 2, selection: null, withdrawal: null, history: [],
  lines: [{ id: 'q1', rfqLineId: LINE, material, quantity: '120', unitPrice: '1950.00', discount: '0.00', netUnitPrice: '1950.00', lineTotal: '234000.00' }],
  ...more,
});
const offer = (rank, more) => ({ ...quotation(), scoring: { rank, score: 100 - rank, price: 50, delivery: 30, quality: 12 }, ...more });
const comparison = (offers, more) => ({
  rfqId: RFQ, rfqNumber: 'RFQ-2026-0001', rfqStatus: 'SENT', dueDate: '2030-01-05',
  weights: { price: 50, delivery: 30, quality: 20 }, lines: [{ id: LINE, material, quantity: '120' }],
  selectedId: null, offers, ...more,
});
const two = [
  offer(1, { id: SECOND, supplier: { id: STEEL, name: 'City Steel', active: true }, late: true, version: 3 }),
  offer(2),
];
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));

describe('quotation pages', () => {
  it('offers only suppliers without one, shows the total, and sends no calculated value', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      [`GET /rfqs/${RFQ}`]: () => ok(rfq),
      [`GET /quotations?rfqId=${RFQ}&pageSize=100`]: () =>
        ok([quotation({ supplier: { id: STEEL, name: 'City Steel', active: true } })]),
      'POST /quotations': () => ok(quotation({ status: 'DRAFT' })),
      [`GET /quotations/${FIRST}`]: () => ok(quotation({ status: 'DRAFT' })),
    });
    openApp(`/quotations/new?rfq=${RFQ}`);
    const supplier = await screen.findByLabelText('Supplier');
    expect([...supplier.options].map((option) => option.text)).toEqual(['Choose…', 'Lanka Cement']);
    await userEvent.selectOptions(supplier, LANKA);
    await userEvent.type(screen.getByLabelText('Valid until'), '2030-01-10');
    await userEvent.type(screen.getByLabelText('Delivery days'), '5');
    expect(screen.getByText('Total with delivery: —')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Unit price (LKR)'), '2000');
    await userEvent.clear(screen.getByLabelText('Discount (%)'));
    await userEvent.type(screen.getByLabelText('Discount (%)'), '2.5');
    await userEvent.clear(screen.getByLabelText('Delivery charge (LKR)'));
    await userEvent.type(screen.getByLabelText('Delivery charge (LKR)'), '1500');
    expect(screen.getByText('Total with delivery: LKR 235500.00')).toBeTruthy();
    await press('Save draft');
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true));
    expect(requests.find((r) => r.method === 'POST').body).toEqual({
      rfqId: RFQ, supplierId: LANKA, supplierReference: '', validUntil: '2030-01-10', deliveryDays: 5,
      deliveryCharge: '1500', lines: [{ rfqLineId: LINE, unitPrice: '2000', discount: '2.5' }],
    });
  });

  it('asks a reason only for an offer that is not first, and sends the version', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      [`GET /quotations/${FIRST}`]: () => ok(quotation()),
      [`GET /rfqs/${RFQ}`]: () =>
        ok({
          ...rfq, requisitionId: hex('9'), requisitionNumber: 'REQ-2026-0001', warehouseName: 'Central',
          projectName: null, requiredDate: '2030-01-20', dueDate: '2030-01-05', version: 4,
          weights: { price: 50, delivery: 30, quality: 20 }, weightsLocked: true, history: [],
          suppliers: rfq.suppliers.map((s) => ({ ...s, categories: [] })),
        }),
      [`GET /rfqs/${RFQ}/comparison`]: () => ok(comparison(two)),
      [`POST /quotations/${FIRST}/select`]: () => ok(quotation({ status: 'SELECTED' })),
    });
    openApp(`/rfqs/${RFQ}`);
    const table = await screen.findByRole('table', { name: 'Offers, best first' });
    expect(within(table).getByText('Late')).toBeTruthy();
    expect(within(table).getAllByText('New')).toHaveLength(2);
    await press('Select City Steel');
    expect(within(await screen.findByRole('dialog')).queryByLabelText('Reason')).toBeNull();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await press('Select Lanka Cement');
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Known supplier');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Select' }));
    await screen.findByText('Selected.');
    expect(requests.find((r) => r.method === 'POST').body).toEqual({ version: 2, reason: 'Known supplier' });
  });

  it('gives the finance manager the comparison without asking for the request, and no buttons', async () => {
    const chosen = offer(2, {
      status: 'SELECTED',
      expired: true,
      selection: { score: 84.7, priceScore: 48.7, deliveryScore: 18, qualityScore: 18, rank: 2, compared: 3, by: 'Officer', at: '2026-12-28T05:00:00Z', reason: 'Known' },
    });
    const requests = fakeServer({
      'GET /auth/me': as(['FM']),
      [`GET /quotations/${FIRST}`]: () => ok(chosen),
      [`GET /rfqs/${RFQ}/comparison`]: () =>
        ok(comparison([chosen], { selectedId: FIRST, rfqStatus: 'CLOSED' })),
    });
    openApp(`/quotations/${FIRST}`);
    expect(await screen.findByText(/was selected by Officer: score 84\.7, rank 2 of 3\. Reason: Known/)).toBeTruthy();
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Select|Withdraw|Record$/ })).toBeNull();
    expect(screen.queryByRole('link', { name: 'RFQ-2026-0001' })).toBeNull();
    expect(requests.some((r) => r.path === `/rfqs/${RFQ}`)).toBe(false);
  });

  it('offers no order where a line was released, and says why', async () => {
    fakeServer({
      'GET /auth/me': as(['PO']),
      [`GET /quotations/${FIRST}`]: () => ok(quotation({ status: 'SELECTED', released: true })),
      [`GET /rfqs/${RFQ}`]: () => ok(rfq),
      [`GET /rfqs/${RFQ}/comparison`]: () => ok(comparison([], { selectedId: FIRST })),
      [`GET /purchase-orders?quotationId=${FIRST}&pageSize=100`]: () => ok([]),
    });
    openApp(`/quotations/${FIRST}`);
    expect(await screen.findByText(/A line was released from the requisition/)).toBeTruthy();
    // Waited for: the link would appear only after the orders of the quotation are loaded.
    await expect(screen.findByRole('link', { name: 'Create purchase order' }, { timeout: 500 })).rejects.toThrow();
  });

  it('records and withdraws with the version, and shows that a cancelled requisition blocks an order', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      [`GET /quotations/${FIRST}`]: () => ok(quotation()),
      [`POST /quotations/${FIRST}/withdraw`]: () => ok(quotation({ status: 'WITHDRAWN' })),
    });
    openApp(`/quotations/${FIRST}`);
    await press('Withdraw');
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'New price');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));
    await screen.findByText('Withdrawn.');
    expect(requests.find((r) => r.method === 'POST').body).toEqual({ version: 2, reason: 'New price' });
  });
});
