// The budget pages, with a pretend server.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const list = (items) => ({
  status: 200,
  body: { data: items, meta: { requestId: 'r', total: items.length, page: 1, pageSize: 25 } },
});
const ID = 'a1'.repeat(12);
const P = 'b2'.repeat(12);
const project = { id: P, projectId: P, code: 'PRJ-0001', name: 'Harbour Heights', status: 'ACTIVE' };
const budget = (more) => ({
  id: ID, projectId: P, project, status: 'DRAFT', version: 1, total: '1000000.00',
  categories: [{ category: 'STEEL', amount: '1000000.00' }],
  submissionCount: 0, returned: null, youWorkedOnIt: false, history: [], ...more,
});
const server = (roles, record, more = {}) =>
  fakeServer({ 'GET /auth/me': as(roles), [`GET /budgets/${ID}`]: () => ok(record), ...more });
const buttons = () => screen.queryAllByRole('button').map((b) => b.textContent);
const STEPS = ['Submit', 'Edit amounts', 'Cancel budget', 'Delete draft', 'Approve', 'Return'];
const offered = () => buttons().filter((text) => STEPS.includes(text));

describe('budget list', () => {
  it('shows the total, and no figure for used or available', async () => {
    fakeServer({ 'GET /auth/me': as(['FM']), 'GET /budgets?page=1&pageSize=25': () => list([budget()]) });
    openApp('/budgets');
    const row = await screen.findByRole('row', { name: /Harbour Heights/ });
    expect(within(row).getByText('LKR 1,000,000.00')).toBeTruthy();
    expect(within(row).getAllByText('Not tracked yet')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Add budget' })).toBeNull();
    expect(screen.queryByLabelText('Search')).toBeNull();
  });

  it('sends only the filled categories, 0 included, and no total', async () => {
    const requests = server(['FO'], budget(), {
      'GET /budgets?page=1&pageSize=25': () => list([]),
      'GET /projects?pageSize=100': () => list([project, { ...project, id: 'c'.repeat(24), name: 'Done', status: 'COMPLETED' }]),
      'POST /budgets': () => ok(budget()),
    });
    const user = userEvent.setup();
    const router = openApp('/budgets?id=new');
    const select = await screen.findByLabelText('Project');
    expect(within(select).queryByText(/Done/)).toBeNull();
    await user.selectOptions(select, P);
    await user.type(screen.getByLabelText('Steel'), '400000.50');
    await user.type(screen.getByLabelText('Timber'), '0');
    await user.type(screen.getByLabelText('Masonry'), '1.005');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByLabelText('Masonry').getAttribute('aria-invalid')).toBe('true'));
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0);
    await user.clear(screen.getByLabelText('Masonry'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/budgets/${ID}`));
    expect(requests.find((r) => r.method === 'POST').body).toEqual({
      projectId: P,
      categories: [
        { category: 'STEEL', amount: '400000.50' },
        { category: 'TIMBER', amount: '0' },
      ],
    });
  });
});

describe('budget details', () => {
  it.each([
    ['the officer, a fresh draft', ['FO'], {}, ['Submit', 'Edit amounts', 'Cancel budget', 'Delete draft']],
    ['the officer, a returned draft', ['FO'], { submissionCount: 1 }, ['Submit', 'Edit amounts', 'Cancel budget']],
    ['the officer, a submitted one', ['FO'], { status: 'SUBMITTED' }, []],
    ['a manager, a submitted one', ['FM'], { status: 'SUBMITTED' }, ['Approve', 'Return']],
    ['a manager who worked on it', ['FM'], { status: 'SUBMITTED', youWorkedOnIt: true }, ['Return']],
    ['a manager, an approved one', ['FM'], { status: 'APPROVED' }, []],
    ['a project manager, a draft', ['PJ'], {}, []],
  ])('offers %s the right steps', async (_name, roles, more, expected) => {
    server(roles, budget(more));
    openApp(`/budgets/${ID}`);
    await screen.findByRole('heading', { name: 'Budget of Harbour Heights' });
    expect(offered()).toEqual(expected);
  });

  it('shows the new amounts when the budget changed, and approves nothing by itself', async () => {
    let changed = false;
    const requests = server(['FM'], budget({ status: 'SUBMITTED' }), {
      [`GET /budgets/${ID}`]: () =>
        ok(changed ? budget({ status: 'SUBMITTED', version: 4, total: '9999999.00' }) : budget({ status: 'SUBMITTED', version: 2 })),
      [`POST /budgets/${ID}/approve`]: () => {
        changed = true;
        return {
          status: 409,
          body: { error: { code: 'OLD_VERSION', message: 'Changed.', fieldErrors: [], requestId: 'r' } },
        };
      },
    });
    const user = userEvent.setup();
    openApp(`/budgets/${ID}`);
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText(/This budget changed after you opened it/)).toBeTruthy();
    expect(await screen.findByText('LKR 9,999,999.00')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    const posts = requests.filter((r) => r.method === 'POST');
    expect(posts.map((r) => r.body)).toEqual([{ version: 2 }]);
  });

  it('asks before approving, and needs a reason to return', async () => {
    const requests = server(['FM'], budget({ status: 'SUBMITTED' }), {
      [`POST /budgets/${ID}/approve`]: () => ok(budget({ status: 'APPROVED' })),
      [`POST /budgets/${ID}/reject`]: () => ok(budget()),
    });
    const user = userEvent.setup();
    openApp(`/budgets/${ID}`);
    await user.click(await screen.findByRole('button', { name: 'Return' }));
    let box = await screen.findByRole('dialog');
    await user.click(within(box).getByRole('button', { name: 'Return' }));
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
    await user.click(within(box).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    box = await screen.findByRole('dialog');
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
    await user.click(within(box).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Approved.')).toBeTruthy();
    expect(requests.find((r) => r.method === 'POST').body).toEqual({ version: 1 });
  });

  it('shows why it was returned', async () => {
    server(['FO'], budget({ submissionCount: 1, returned: { reason: 'Steel is too low' } }));
    openApp(`/budgets/${ID}`);
    expect(await screen.findByText(/Returned: Steel is too low/)).toBeTruthy();
  });
});
