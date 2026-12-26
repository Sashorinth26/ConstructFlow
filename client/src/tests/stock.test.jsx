// The supplier, stock and stock value pages, with a pretend server.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const list = (items) => ({
  status: 200,
  body: { data: items, meta: { requestId: 'r', total: items.length, page: 1, pageSize: 25 } },
});
const W = 'a1'.repeat(12);
const M = 'b2'.repeat(12);
const B = 'c3'.repeat(12);
const warehouse = { id: W, code: 'WH-0001', name: 'Central', active: true };
const material = { id: M, code: 'MAT-0001', name: 'Cement', unit: 'BAG', decimals: 0, active: true };
const row = {
  id: B,
  warehouse: { warehouseId: W, code: 'WH-0001', name: 'Central' },
  material: { materialId: M, code: 'MAT-0001', name: 'Cement', unit: 'BAG', decimals: 0 },
  onHand: '80', reserved: '0', available: '80', reorderLevel: '0', targetLevel: '0', version: 1,
};
const detail = (postedById) => ({
  ...row,
  opening: { id: 'd4'.repeat(12), quantity: '80', postedById, postedAt: '2026-12-26T10:00:00Z' },
  history: [],
});

const stockServer = (roles, more = {}) =>
  fakeServer({
    'GET /auth/me': as(roles),
    'GET /stock-balances?page=1&pageSize=25': () => list([row]),
    'GET /warehouses?pageSize=100': () => list([warehouse]),
    'GET /warehouses?active=true&pageSize=100': () => list([warehouse]),
    'GET /materials?pageSize=100': () => list([material]),
    'GET /materials?active=true&pageSize=100': () => list([material]),
    ...more,
  });

describe('stock page', () => {
  it('shows quantities with their units, and no way to change them to a reader', async () => {
    stockServer(['AU']);
    openApp('/stock');
    const line = await screen.findByRole('row', { name: /Cement/ });
    expect(within(line).getAllByText('80 BAG')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Post opening stock|Set levels/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/LKR|Cost/);
  });

  it('posts an opening stock with one key, also when pressed twice', async () => {
    let answers = 0;
    const requests = stockServer(['WM'], {
      // Slow, as a real server is: the second click arrives while the first is running.
      'POST /opening-stock': async () => {
        await new Promise((done) => setTimeout(done, 200));
        answers += 1;
        return ok({ id: B, quantity: '80', onHand: '80' });
      },
      [`GET /stock-balances/${B}`]: () => ok(detail(USER.id)),
    });
    const user = userEvent.setup();
    openApp('/stock?panel=opening');
    const panel = within(await screen.findByRole('region', { name: 'Opening stock' }));
    await user.selectOptions(await panel.findByLabelText('Warehouse'), W);
    await user.selectOptions(panel.getByLabelText('Material'), M);
    await user.type(panel.getByLabelText('Quantity'), '80');
    await user.type(panel.getByLabelText('Cost of one unit (LKR)'), '1900.00');
    await user.click(panel.getByRole('button', { name: 'Post opening stock' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Post 80 BAG of Cement at LKR 1,900.00 each to Central?')).toBeTruthy();
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0);
    await user.dblClick(within(dialog).getByRole('button', { name: 'Post' }));

    expect(await screen.findByText('Opening stock posted.')).toBeTruthy();
    const posts = requests.filter((r) => r.method === 'POST');
    expect(answers).toBe(1);
    expect(posts[0].headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(posts[0].body).toEqual({ warehouseId: W, materialId: M, quantity: '80', unitCost: '1900.00' });
    // Whoever posted it cannot reverse it, and the cost is not shown again.
    expect(await screen.findByText(/Another warehouse manager can reverse it/)).toBeTruthy();
    expect(document.body.textContent).not.toContain('1900');
  });

  const fill = async (quantity, cost) => {
    const user = userEvent.setup();
    openApp('/stock?panel=opening');
    const panel = within(await screen.findByRole('region', { name: 'Opening stock' }));
    await user.selectOptions(await panel.findByLabelText('Warehouse'), W);
    await user.selectOptions(panel.getByLabelText('Material'), M);
    await user.type(panel.getByLabelText('Quantity'), quantity);
    await user.type(panel.getByLabelText('Cost of one unit (LKR)'), cost);
    await user.click(panel.getByRole('button', { name: 'Post opening stock' }));
    return { user, panel };
  };

  it('keeps what was typed when the question is cancelled, and sends nothing', async () => {
    const requests = stockServer(['WM']);
    const { user, panel } = await fill('1000', '1900');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Post 1000 BAG of Cement at LKR 1,900.00 each to Central?')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(panel.getByLabelText('Quantity').value).toBe('1000');
    expect(panel.getByLabelText('Cost of one unit (LKR)').value).toBe('1900');
    expect(requests.every((r) => r.method === 'GET')).toBe(true);
  });

  it.each([
    ['1.5', '1900', 'Quantity'],
    ['10', '19.005', 'Cost of one unit (LKR)'],
  ])('asks nothing about %s at %s: the field is marked', async (quantity, cost, label) => {
    const requests = stockServer(['WM']);
    const { panel } = await fill(quantity, cost);
    await waitFor(() => expect(panel.getByLabelText(label).getAttribute('aria-invalid')).toBe('true'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(requests.every((r) => r.method === 'GET')).toBe(true);
  });

  it.each(['opening', 'levels'])('says what is missing in the %s form', async (which) => {
    stockServer(['WM'], {
      'GET /materials?active=true&pageSize=100': () => list([]),
      'GET /warehouses?active=true&pageSize=100': () => list([]),
    });
    openApp(`/stock?panel=${which}`);
    expect(await screen.findByText(/There are no active materials. Activate or add one under Materials first./)).toBeTruthy();
    expect(screen.getByText(/Ask the administrator to activate or assign one./)).toBeTruthy();
    expect(screen.queryByLabelText('Quantity')).toBeNull();
    expect(screen.queryByLabelText('Reorder level')).toBeNull();
  });

  it('offers the reversal to another manager, and asks for a reason', async () => {
    const requests = stockServer(['WM'], {
      [`GET /stock-balances/${B}`]: () => ok(detail('e5'.repeat(12))),
      [`POST /opening-stock/${'d4'.repeat(12)}/reverse`]: () => ok({ id: B, onHand: '0' }),
    });
    const user = userEvent.setup();
    openApp(`/stock?id=${B}`);
    await user.click(await screen.findByRole('button', { name: 'Reverse opening stock' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Wrong quantity');
    await user.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ reason: 'Wrong quantity' }));
    expect(requests.find((r) => r.method === 'POST').headers['idempotency-key']).toBeTruthy();
  });
});

describe('stock value page', () => {
  it('shows the values with thousands separated', async () => {
    fakeServer({
      'GET /auth/me': as(['FM']),
      'GET /reports/finance/stock-value': () =>
        ok({
          totalValue: '1520000.00',
          rows: [{ warehouse: row.warehouse, material: row.material, quantity: '800', averageCost: '1900.00', value: '1520000.00' }],
        }),
    });
    openApp('/stock-value');
    expect(await screen.findByText('LKR 1,520,000.00')).toBeTruthy();
    const headings = screen.getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(headings).toEqual(['Material', 'Warehouse', 'Quantity', 'Average cost', 'Value']);
    expect(screen.getByText('Total LKR 1,520,000.00')).toBeTruthy();
  });

  it('is not opened by a warehouse manager, and asks the server for nothing', async () => {
    const requests = fakeServer({ 'GET /auth/me': as(['WM']) });
    openApp('/stock-value');
    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeTruthy();
    expect(requests).toHaveLength(1);
  });
});

describe('suppliers', () => {
  const supplier = {
    id: B, code: 'SUP-0001', name: 'Lanka Cement', contactName: 'Saman', phone: '011 234 5678', email: '',
    address: '', categories: ['CEMENT_CONCRETE'], rating: null, active: true, version: 1, history: [],
  };

  it('shows "New" for the rating and says what is not built', async () => {
    fakeServer({ 'GET /auth/me': as(['SK']), [`GET /suppliers/${B}`]: () => ok(supplier) });
    openApp(`/suppliers/${B}`);
    expect(await screen.findByRole('heading', { name: 'Lanka Cement' })).toBeTruthy();
    expect(screen.getByText('New')).toBeTruthy();
    expect(screen.getByText(/appear here when purchase orders and goods receipts are built/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Edit supplier|Deactivate/ })).toBeNull();
  });

  it('adds one with its categories', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      'GET /suppliers?page=1&pageSize=25': () => list([]),
      'POST /suppliers': () => ok(supplier),
      [`GET /suppliers/${B}`]: () => ok(supplier),
    });
    const user = userEvent.setup();
    const router = openApp('/suppliers?id=new');
    await user.type(await screen.findByLabelText('Supplier name'), 'Lanka Cement');
    await user.type(screen.getByLabelText('Contact person'), 'Saman');
    await user.type(screen.getByLabelText('Phone'), '011 234 5678');
    await user.click(screen.getByRole('checkbox', { name: 'Cement and concrete' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/suppliers/${B}`));
    expect(requests.find((r) => r.method === 'POST').body).toEqual({
      name: 'Lanka Cement', contactName: 'Saman', phone: '011 234 5678', email: '', address: '',
      categories: ['CEMENT_CONCRETE'],
    });
  });
});
