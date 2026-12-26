// The project list and the project page, with a pretend server.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { fail, fakeServer, ok, openApp, USER } from './fakeServer.jsx';

const as = (roles) => () => ok({ user: { ...USER, roles }, csrfToken: 't1' });
const PID = 'a1'.repeat(12);
const SID = 'b2'.repeat(12);
const site = (more) => ({
  id: SID, projectId: PID, code: 'SITE-01', name: 'Main tower', address: 'Harbour Road', status: 'ACTIVE',
  phases: [{ id: 'c3'.repeat(12), name: 'Columns', status: 'IN_PROGRESS', progress: 45 }], version: 1, ...more,
});
const project = (more, siteFields) => ({
  id: PID, code: 'PRJ-0001', name: 'Harbour Heights', clientName: 'Test Client', location: 'Colombo',
  startDate: '2026-12-01', endDate: null, status: 'ACTIVE', version: 3, sites: [site(siteFields)],
  history: [], ...more,
});
const DETAIL = `GET /projects/${PID}`;

const server = (roles, data = project(), more = {}) =>
  fakeServer({ 'GET /auth/me': as(roles), [DETAIL]: () => ok(typeof data === 'function' ? data() : data), ...more });

describe('project page', () => {
  it('shows the facts and the sites, with the active phase and its progress', async () => {
    server(['AU']);
    openApp(`/projects/${PID}`);
    expect(await screen.findByRole('heading', { name: 'Harbour Heights' })).toBeTruthy();
    expect(screen.getByText('1 Dec 2026')).toBeTruthy();
    expect(screen.getByText('Not set')).toBeTruthy();
    const row = screen.getByRole('row', { name: /Main tower/ });
    expect(within(row).getByText('Columns')).toBeTruthy();
    expect(within(row).getByText('45%')).toBeTruthy();
    // An auditor only reads.
    expect(screen.queryByRole('button', { name: /Edit project|Add site|Put on hold|Close site/ })).toBeNull();
  });

  it('offers a project manager only the allowed status changes, each with a reason', async () => {
    let data = project();
    const requests = server(['PJ'], () => data, {
      [`POST /projects/${PID}/change-status`]: () => {
        data = project({ status: 'ON_HOLD', version: 4 });
        return ok(data);
      },
    });
    const user = userEvent.setup();
    openApp(`/projects/${PID}`);
    await screen.findByRole('button', { name: 'Put on hold' });
    expect(screen.getByRole('button', { name: 'Complete project' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Set to active' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Put on hold' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Waiting for permits');
    await user.click(within(dialog).getByRole('button', { name: 'Put on hold' }));

    expect(await screen.findByRole('button', { name: 'Set to active' })).toBeTruthy();
    expect(requests.find((r) => r.method === 'POST').body).toEqual({ status: 'ON_HOLD', reason: 'Waiting for permits' });
  });

  it('makes a completed project read-only', async () => {
    server(['PJ'], project({ status: 'COMPLETED' }, { status: 'CLOSED' }));
    openApp(`/projects/${PID}?site=${SID}`);
    await screen.findByRole('button', { name: 'Set to active' });
    expect(screen.queryByRole('button', { name: /Edit project|Add site|Open for correction|Close site/ })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('says what closing does not check yet, before a site is closed', async () => {
    const requests = server(['PJ'], project(), { [`POST /sites/${SID}/close`]: () => ok(site({ status: 'CLOSED' })) });
    const user = userEvent.setup();
    openApp(`/projects/${PID}?site=${SID}`);
    await user.click(await screen.findByRole('button', { name: 'Close site' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('are NOT checked yet');
    await user.type(within(dialog).getByLabelText('Reason'), 'Work done');
    await user.click(within(dialog).getByRole('button', { name: 'Close site' }));
    await waitFor(() => expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ reason: 'Work done' }));
  });

  it('sends the phases with their IDs, sets completed to 100, and adds a new one without an ID', async () => {
    const requests = server(['PJ'], project(), { [`PATCH /sites/${SID}`]: () => ok(site({ version: 2 })) });
    const user = userEvent.setup();
    openApp(`/projects/${PID}?site=${SID}`);
    await user.selectOptions(await screen.findByLabelText('Phase status'), 'COMPLETED');
    expect(screen.getByLabelText('Progress (%)').value).toBe('100');
    await user.click(screen.getByRole('button', { name: 'Add phase' }));
    await user.type(screen.getAllByLabelText('Phase name')[1], 'Roof');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(requests.find((r) => r.method === 'PATCH').body).toEqual({
      version: 1,
      phases: [
        { id: 'c3'.repeat(12), name: 'Columns', status: 'COMPLETED', progress: 100 },
        { name: 'Roof', status: 'PLANNED', progress: 0 },
      ],
    });
  });

  it('sends only the name and address of a new site', async () => {
    const requests = server(['PJ'], project(), { [`POST /projects/${PID}/sites`]: () => ok(site()) });
    const user = userEvent.setup();
    openApp(`/projects/${PID}?panel=site`);
    await user.type(await screen.findByLabelText('Site name'), 'Car park');
    await user.type(screen.getByLabelText('Site address'), 'Dock Street');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ name: 'Car park', address: 'Dock Street' }),
    );
  });

  it('shows a refusal that belongs to no input, instead of nothing', async () => {
    server(['PJ'], project(), {
      [`POST /projects/${PID}/sites`]: () =>
        fail(422, 'INVALID_INPUT', 'Check the marked fields.', [{ field: 'body', message: 'Unrecognized key' }]),
    });
    const user = userEvent.setup();
    openApp(`/projects/${PID}?panel=site`);
    await user.type(await screen.findByLabelText('Site name'), 'Car park');
    await user.type(screen.getByLabelText('Site address'), 'Dock Street');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Check the marked fields.');
  });

  it('asks before unsaved changes of a site are lost', async () => {
    server(['PJ']);
    const user = userEvent.setup();
    openApp(`/projects/${PID}?site=${SID}`);
    await user.type(await screen.findByLabelText('Site name'), ' B');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('dialog', { name: 'Leave without saving?' })).toBeTruthy();
  });

  it('says why a project cannot be completed', async () => {
    server(['PJ'], project(), {
      [`POST /projects/${PID}/change-status`]: () =>
        fail(409, 'HAS_DEPENDENT_RECORDS', 'Close these sites first: SITE-01 Main tower.'),
    });
    const user = userEvent.setup();
    openApp(`/projects/${PID}`);
    await user.click(await screen.findByRole('button', { name: 'Complete project' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason'), 'Done');
    await user.click(within(dialog).getByRole('button', { name: 'Complete project' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Close these sites first: SITE-01');
  });
});

describe('adding a project', () => {
  it('asks for the first site, and opens the new project', async () => {
    const empty = { status: 200, body: { data: [], meta: { requestId: 'r', total: 0, page: 1, pageSize: 25 } } };
    const requests = server(['AD'], project(), {
      'GET /projects?page=1&pageSize=25': () => empty,
      'POST /projects': () => ok(project()),
    });
    const user = userEvent.setup();
    const router = openApp('/projects?id=new');
    await user.type(await screen.findByLabelText('Project name'), 'Harbour Heights');
    await user.type(screen.getByLabelText('Client'), 'Test Client');
    await user.type(screen.getByLabelText('Location'), 'Colombo');
    await user.type(screen.getByLabelText('Start date'), '2026-12-01');
    await user.type(screen.getByLabelText('Site name'), 'Main tower');
    await user.type(screen.getByLabelText('Site address'), 'Harbour Road');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/projects/${PID}`));
    expect(requests.find((r) => r.method === 'POST').body).toEqual({
      name: 'Harbour Heights', clientName: 'Test Client', location: 'Colombo', startDate: '2026-12-01',
      endDate: null, site: { name: 'Main tower', address: 'Harbour Road' },
    });
  });
});
