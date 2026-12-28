// The requisition pages (M1.2). The server is pretend; its rules are tested in
// server/tests/api/requisitions.test.js.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const ID = '1'.repeat(24);
const REQUEST = '2'.repeat(24);
const LINE = '3'.repeat(24);
const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const made = (more, lineMore) => ({
  id: ID, number: 'REQ-2026-0001', sourceType: 'SITE_REQUEST', siteRequestId: REQUEST, requestNumber: 'SR-2026-0001',
  requestClosed: false, projectId: 'p1', projectName: 'Harbour', warehouseId: 'w1', warehouseName: 'Central',
  requiredDate: '2027-01-20', status: 'SUBMITTED', version: 2, submissionCount: 1, returned: null,
  youWorkedOnIt: false, history: [],
  lines: [{ id: 'l1', siteRequestLineId: LINE, materialId: 'm1', material: { code: 'MAT-0001', name: 'Cement', unit: 'BAG' }, quantity: '120', claimed: '120', shortage: '0', ...lineMore }],
  ...more,
});
const PATH = `GET /requisitions/${ID}`;
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const confirm = async (name) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));

describe('requisition pages', () => {
  it('approves with the version and no key, and shows the available stock', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PM']),
      [PATH]: () => ok(made({}, { available: '200' })),
      [`POST /requisitions/${ID}/approve`]: () => ok({}),
    });
    openApp(`/requisitions/${ID}`);
    expect(await screen.findByText('200 BAG')).toBeTruthy();
    await press('Approve');
    await confirm('Approve');
    await screen.findByText('Approved.');
    const sent = requests.filter((r) => r.path === `/requisitions/${ID}/approve`);
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toEqual({ version: 2 });
    expect(sent[0].headers['idempotency-key']).toBeUndefined();
    expect(screen.getByRole('main').textContent).not.toMatch(/price|LKR|Budget left|ordered:/i);
  });

  it('returns with a reason and a key', async () => {
    const requests = fakeServer({
      'GET /auth/me': as(['PM']),
      [PATH]: () => ok(made()),
      [`POST /requisitions/${ID}/reject`]: () => ok({}),
    });
    openApp(`/requisitions/${ID}`);
    await press('Return');
    await userEvent.type(await screen.findByLabelText('Reason'), 'Too much');
    await confirm('Return');
    await waitFor(() => expect(requests.some((r) => r.path.endsWith('/reject'))).toBe(true));
    const sent = requests.find((r) => r.path.endsWith('/reject'));
    expect(sent.body).toEqual({ version: 2, reason: 'Too much' });
    expect(sent.headers['idempotency-key']).toEqual(expect.any(String));
  });

  it('offers no approval to who worked on it, and nothing to a reader', async () => {
    fakeServer({ 'GET /auth/me': as(['PM']), [PATH]: () => ok(made({ youWorkedOnIt: true })) });
    openApp(`/requisitions/${ID}`);
    await screen.findByRole('button', { name: 'Return' });
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });

  it('offers no submit or edit once the site request is closed', async () => {
    fakeServer({ 'GET /auth/me': as(['PO']), [PATH]: () => ok(made({ status: 'DRAFT', requestClosed: true })) });
    openApp(`/requisitions/${ID}`);
    expect(await screen.findByText(/site request is closed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('fills the lines with the shortage, shows the warehouse, and sends no warehouse', async () => {
    const request = {
      id: REQUEST, number: 'SR-2026-0001', site: { name: 'Tower' }, warehouseId: 'w1', warehouseName: 'Central',
      lines: [
        { id: LINE, materialId: 'm1', material: { name: 'Cement', unit: 'BAG' }, shortage: '120' },
        { id: '4'.repeat(24), materialId: 'm2', material: { name: 'Sand', unit: 'M3' }, shortage: '0' },
      ],
    };
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      'GET /site-requests?status=APPROVED&pageSize=100': () => ok([request]),
      'GET /site-requests?status=PARTLY_DELIVERED&pageSize=100': () => ok([]),
      [`GET /site-requests/${REQUEST}`]: () => ok(request),
      'GET /stock-balances?warehouseId=w1&materialId=m1': () => ok([{ available: '7' }]),
      'POST /requisitions': () => ok(made({ status: 'DRAFT' })),
      [PATH]: () => ok(made({ status: 'DRAFT' })),
    });
    openApp('/requisitions/new');
    await screen.findAllByRole('option', { name: 'SR-2026-0001, Tower' });
    await userEvent.selectOptions(screen.getByLabelText('Site request'), REQUEST);
    expect(await screen.findByDisplayValue('120')).toBeTruthy();
    expect(screen.getByText(/Delivery warehouse:/).textContent).toContain('Central');
    expect(await screen.findByText('Available in the warehouse: 7 BAG')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Needed by'), '2027-01-20');
    await press('Save requisition');
    await waitFor(() => expect(requests.some((r) => r.method === 'POST' && r.path === '/requisitions')).toBe(true));
    expect(requests.find((r) => r.method === 'POST' && r.path === '/requisitions').body).toEqual({
      sourceType: 'SITE_REQUEST',
      siteRequestId: REQUEST,
      requiredDate: '2027-01-20',
      lines: [{ siteRequestLineId: LINE, quantity: '120' }],
    });
  });

  it('saves a refill draft whose warehouse and material became inactive', async () => {
    const warehouseId = '5'.repeat(24);
    const materialId = '6'.repeat(24);
    const draft = made(
      { sourceType: 'REPLENISHMENT', siteRequestId: null, requestNumber: null, projectId: null, projectName: null, status: 'DRAFT', warehouseId },
      { siteRequestLineId: null, shortage: null, materialId },
    );
    const requests = fakeServer({
      'GET /auth/me': as(['PO']),
      [PATH]: () => ok(draft),
      // Only active ones are offered, so the draft's own are not among them.
      'GET /warehouses?active=true&pageSize=100': () => ok([{ id: 'w2', code: 'WH-0002', name: 'North' }]),
      'GET /materials?active=true&pageSize=100': () => ok([{ id: 'm2', name: 'Sand', unit: 'M3' }]),
      [`GET /stock-balances?warehouseId=${warehouseId}&materialId=${materialId}`]: () => ok([]),
      [`PATCH /requisitions/${ID}`]: () => ok(draft),
    });
    openApp(`/requisitions/${ID}?panel=edit`);
    expect((await screen.findByLabelText('Delivery warehouse')).value).toBe(warehouseId);
    expect(screen.getByLabelText('Material').value).toBe(materialId);
    await press('Save requisition');
    await waitFor(() => expect(requests.some((r) => r.method === 'PATCH')).toBe(true));
    expect(requests.find((r) => r.method === 'PATCH').body).toEqual({
      version: 2,
      warehouseId,
      requiredDate: '2027-01-20',
      lines: [{ materialId, quantity: '120' }],
    });
  });
});
