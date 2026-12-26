// The users, materials and warehouses pages, with a pretend server.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fail, fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const list = (items) => ({
  status: 200,
  body: { data: items, meta: { requestId: 'r', total: items.length, page: 1, pageSize: 25 } },
});
const ID = 'c'.repeat(24);
const cement = {
  id: ID, code: 'MAT-0001', name: 'Cement', category: 'CEMENT_CONCRETE', unit: 'BAG', decimals: 0,
  active: true, version: 1,
};
const withHistory = (record, history = []) => ok({ ...record, history });
const LIST = 'GET /materials?page=1&pageSize=25';
const DETAIL = `GET /materials/${ID}`;

const manager = (more = {}) =>
  fakeServer({
    'GET /auth/me': as(['WM']),
    [LIST]: () => list([cement]),
    [DETAIL]: () => withHistory(cement),
    ...more,
  });

const panel = () => screen.findByRole('region', { name: /Cement|New material/ });

describe('materials page', () => {
  it('shows loading, the list, and the next step when it is empty', async () => {
    manager({ [LIST]: () => list([]) });
    openApp('/materials');
    expect(await screen.findByText('There is no material yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add material' })).toBeTruthy();
  });

  it('shows an error with a way to try again', async () => {
    manager({ [LIST]: () => null });
    openApp('/materials');
    expect((await screen.findByRole('alert')).textContent).toContain('cannot be reached');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('searches and filters on the server', async () => {
    const requests = manager({
      'GET /materials?search=ce&page=1&pageSize=25': () => list([]),
      'GET /materials?search=c&page=1&pageSize=25': () => list([cement]),
      'GET /materials?search=ce&category=STEEL&page=1&pageSize=25': () => list([]),
    });
    const user = userEvent.setup();
    openApp('/materials');
    await screen.findByRole('button', { name: 'Cement' });
    await user.type(screen.getByLabelText('Search'), 'ce');
    await user.selectOptions(screen.getByLabelText('Category'), 'STEEL');
    expect(await screen.findByText(/No material matches/)).toBeTruthy();
    expect(requests.at(-1).path).toBe('/materials?search=ce&category=STEEL&page=1&pageSize=25');
  });

  it('a role that may only read gets the details, without any way to change', async () => {
    fakeServer({ 'GET /auth/me': as(['SE']), [LIST]: () => list([cement]), [DETAIL]: () => withHistory(cement) });
    openApp(`/materials?id=${ID}`);
    const details = await panel();
    await within(details).findByText('MAT-0001');
    expect(within(details).queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /Add material|Deactivate|Save/ })).toBeNull();
  });

  it('sends only the changed fields and the version', async () => {
    const requests = manager({ [`PATCH /materials/${ID}`]: () => ok({ ...cement, name: 'Cement 43', version: 2 }) });
    const user = userEvent.setup();
    openApp(`/materials?id=${ID}`);
    const name = await screen.findByLabelText('Name');
    expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(true);
    await user.type(name, ' 43');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(requests.find((r) => r.method === 'PATCH').body).toEqual({ version: 1, name: 'Cement 43' });
  });

  it('says when somebody else was faster, and loads their values', async () => {
    let current = cement;
    manager({
      [DETAIL]: () => withHistory(current),
      [`PATCH /materials/${ID}`]: () => {
        current = { ...cement, name: 'Theirs', version: 2 };
        return fail(409, 'OLD_VERSION', 'Somebody else changed this material. Load it again.');
      },
    });
    const user = userEvent.setup();
    openApp(`/materials?id=${ID}`);
    await user.type(await screen.findByLabelText('Name'), ' mine');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByLabelText('Name').value).toBe('Theirs'));
    expect(screen.getByRole('alert').textContent).toContain('Somebody else changed');
  });

  it('shows a name that is taken next to the Name field (D89)', async () => {
    const message = 'The inactive material MAT-0002 has this name. Activate it instead of creating a new one.';
    manager({
      'POST /materials': () => fail(422, 'INVALID_INPUT', message, [{ field: 'name', message }]),
    });
    const user = userEvent.setup();
    openApp('/materials?id=new');
    const form = within(await panel());
    await user.type(form.getByLabelText('Name'), 'Sand');
    await user.selectOptions(form.getByLabelText('Category'), 'AGGREGATES');
    await user.click(form.getByRole('button', { name: 'Save' }));

    const shown = await screen.findByText(message);
    const name = screen.getByLabelText('Name');
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(name.getAttribute('aria-describedby')).toContain(shown.id);
    expect(name.value).toBe('Sand');
    // Only there: not also as a general error box.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('asks before unsaved changes are lost', async () => {
    manager();
    const user = userEvent.setup();
    const router = openApp(`/materials?id=${ID}`);
    await user.type(await screen.findByLabelText('Name'), ' 43');

    await user.click(screen.getByRole('button', { name: 'Close' }));
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Name').value).toBe('Cement 43');

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(await screen.findByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.queryByLabelText('Name')).toBeNull();
  });

  it('asks for a reason before deactivating, and shows the history', async () => {
    let current = cement;
    const requests = manager({
      [DETAIL]: () =>
        withHistory(current, [
          { time: '2026-12-26T10:00:00Z', action: 'deactivate', by: 'Test Manager', reason: 'Old', changed: ['active'] },
        ]),
      [`POST /materials/${ID}/deactivate`]: () => {
        current = { ...cement, active: false, version: 2 };
        return ok(current);
      },
    });
    const user = userEvent.setup();
    openApp(`/materials?id=${ID}`);
    expect(await screen.findByText('Reason: Old')).toBeTruthy();

    await user.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    expect(within(dialog).getByText('Give a reason.')).toBeTruthy();
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
    await user.type(within(dialog).getByLabelText('Reason'), 'No longer bought');
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

    expect(await screen.findByRole('button', { name: 'Activate' })).toBeTruthy();
    expect(requests.find((r) => r.method === 'POST').body).toEqual({ reason: 'No longer bought' });
  });

  it('takes the decimals down with the unit', async () => {
    manager();
    const user = userEvent.setup();
    openApp('/materials?id=new');
    await user.selectOptions(await screen.findByLabelText('Unit'), 'KG');
    await user.selectOptions(screen.getByLabelText('Decimals'), '3');
    await user.selectOptions(screen.getByLabelText('Unit'), 'BAG');
    expect(screen.getByLabelText('Decimals').value).toBe('0');
  });
});

describe('a page the role may not open', () => {
  it.each([
    [['SE'], '/users'],
    [['AD'], '/materials'],
    [['FO'], '/warehouses'],
  ])('%s at %s says "not allowed" and asks the server for nothing', async (roles, address) => {
    const requests = fakeServer({ 'GET /auth/me': as(roles) });
    openApp(address);
    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeTruthy();
    expect(requests).toHaveLength(1);
  });
});

describe('users page', () => {
  const other = {
    id: 'd'.repeat(24), name: 'Kamal Keeper', email: 'kamal@example.test', roles: ['SK'],
    projectIds: [], siteIds: [], warehouseIds: [], mustChangePassword: false, active: true, version: 1,
  };
  const warehouses = () =>
    list([
      { id: 'e'.repeat(24), code: 'WH-0001', name: 'Central', active: true },
      { id: 'f'.repeat(24), code: 'WH-0002', name: 'Old store', active: false },
    ]);
  const admin = (more) =>
    fakeServer({
      'GET /auth/me': as(['AD']),
      'GET /users?page=1&pageSize=25': () => list([other]),
      'GET /warehouses?pageSize=100': warehouses,
      'GET /projects?pageSize=100': () => list([]),
      ...more,
    });

  it('shows the temporary password once, with only active warehouses to choose', async () => {
    const requests = admin({
      'POST /users': () => ok({ user: other, temporaryPassword: 'abcd-efgh-jkmn-pqrs' }),
      [`GET /users/${other.id}`]: () => ok({ ...other, history: [] }),
    });
    const user = userEvent.setup();
    openApp('/users?id=new');

    await user.type(await screen.findByLabelText('Name'), other.name);
    await user.type(screen.getByLabelText('Email'), other.email);
    await user.click(screen.getByRole('checkbox', { name: 'Storekeeper' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Central (WH-0001)' }));
    expect(screen.queryByRole('checkbox', { name: /Old store/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const dialog = await screen.findByRole('dialog', { name: `Temporary password for ${other.name}` });
    expect(within(dialog).getByText('abcd-efgh-jkmn-pqrs')).toBeTruthy();
    expect(requests.find((r) => r.method === 'POST').body).toEqual({
      name: other.name, email: other.email, roles: ['SK'], projectIds: [], siteIds: [],
      warehouseIds: ['e'.repeat(24)],
    });
    await user.click(within(dialog).getByRole('button', { name: 'I have noted it' }));
    expect(screen.queryByText('abcd-efgh-jkmn-pqrs')).toBeNull();
  });

  it("puts the server's refusal of a warehouse next to the warehouses", async () => {
    admin({
      'POST /users': () =>
        fail(422, 'INVALID_INPUT', 'No.', [{ field: 'warehouseIds', message: 'One of the warehouses is unknown or inactive.' }]),
    });
    const user = userEvent.setup();
    openApp('/users?id=new');
    await user.type(await screen.findByLabelText('Name'), 'New');
    await user.type(screen.getByLabelText('Email'), 'new@example.test');
    await user.click(screen.getByRole('checkbox', { name: 'Storekeeper' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('One of the warehouses is unknown or inactive.')).toBeTruthy();
  });

  it('keeps an administrator from changing their own roles or deactivating themselves (D60)', async () => {
    const me = { ...other, id: USER.id, name: USER.name, roles: ['AD'] };
    admin({ [`GET /users/${USER.id}`]: () => ok({ ...me, history: [] }) });
    openApp(`/users?id=${USER.id}`);
    const roles = await screen.findByRole('group', { name: 'Roles' });
    expect(roles.disabled).toBe(true);
    expect(screen.getByRole('group', { name: 'Warehouses' }).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Temporary password' })).toBeNull();
  });

  it('gives a new temporary password after asking', async () => {
    const requests = admin({
      [`GET /users/${other.id}`]: () => ok({ ...other, history: [] }),
      [`POST /users/${other.id}/reset-password`]: () => ok({ user: other, temporaryPassword: 'wxyz-2345-wxyz-2345' }),
    });
    const user = userEvent.setup();
    openApp(`/users?id=${other.id}`);
    await user.click(await screen.findByRole('button', { name: 'Temporary password' }));
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Make password' }));
    expect(await screen.findByText('wxyz-2345-wxyz-2345')).toBeTruthy();
  });
});
