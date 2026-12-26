// Projects, sites and phases (M3.1). Needs Docker.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PASSWORD, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
let engineer; // site engineer of one site
let manager; // project manager of one project
let auditor;
let mine; // { id, sites }
let other;

const NO_ID = 'f'.repeat(24);
const project = (name, more) => ({
  name,
  clientName: 'Test Client',
  location: 'Colombo',
  startDate: '2026-12-01',
  site: { name: 'Site A', address: 'Harbour Road' },
  ...more,
});

beforeAll(async () => {
  app = await startAuthApp();
}, 300_000);
afterAll(() => app.stop());

const send = async (method, path, as, body) => app.call(method, path, { as, body });
const must = async (status, method, path, as, body) => {
  const answer = await send(method, path, as, body);
  if (answer.status !== status) throw new Error(`${method} ${path}: ${answer.text}`);
  return answer.data;
};
const create = (name, more) => must(201, 'POST', '/projects', admin, project(name, more));
const read = (id, as = manager) => must(200, 'GET', `/projects/${id}`, as);
const stored = (collection, id) =>
  app.connection.db.collection(collection).findOne({ _id: new mongoose.Types.ObjectId(id) });
const count = (collection) => app.connection.db.collection(collection).countDocuments();
const change = (id, status, as = manager, reason = 'Because') =>
  send('POST', `/projects/${id}/change-status`, as, { status, reason });
const addSite = (id, name, as = manager) => send('POST', `/projects/${id}/sites`, as, { name, address: 'X' });
const close = (siteId, as = manager, reason = 'Finished') => send('POST', `/sites/${siteId}/close`, as, { reason });
const openSite = (siteId, as = manager, reason = 'Wrong entry') =>
  send('POST', `/sites/${siteId}/open-for-correction`, as, { reason });

beforeEach(async () => {
  await app.reset();
  admin = await app.addFirstAdmin();
  const a = await create('Harbour Heights');
  const b = await create('Lake View');
  // A second site of the first project, added by a manager of both.
  const boss = await app.addUser(admin, { email: 'boss@example.test', roles: ['PJ'] });
  await app.users().updateOne(
    { email: 'boss@example.test' },
    { $set: { projectIds: [a, b].map((p) => new mongoose.Types.ObjectId(p.id)) } },
  );
  await must(201, 'POST', `/projects/${a.id}/sites`, boss, { name: 'Car park', address: 'Dock Street' });
  mine = await must(200, 'GET', `/projects/${a.id}`, boss);
  other = await must(200, 'GET', `/projects/${b.id}`, boss);

  const user = (name, roles, places) => app.addUser(admin, { email: `${name}@example.test`, roles, ...places });
  manager = await user('pj', ['PJ']);
  engineer = await user('se', ['SE']);
  auditor = await user('au', ['AU']);
  const set = (email, fields) => app.users().updateOne({ email }, { $set: fields });
  await set('pj@example.test', { projectIds: [new mongoose.Types.ObjectId(mine.id)] });
  await set('se@example.test', { siteIds: [new mongoose.Types.ObjectId(mine.sites[0].id)] });
}, 60_000);

const addresses = () => [
  ['GET', '/projects'],
  ['GET', `/projects/${mine.id}`],
  ['POST', '/projects'],
  ['PATCH', `/projects/${mine.id}`],
  ['POST', `/projects/${mine.id}/change-status`],
  ['GET', `/projects/${mine.id}/sites`],
  ['POST', `/projects/${mine.id}/sites`],
  ['PATCH', `/sites/${mine.sites[0].id}`],
  ['POST', `/sites/${mine.sites[0].id}/close`],
  ['POST', `/sites/${mine.sites[0].id}/open-for-correction`],
];
const snapshot = async () => ({
  projects: await app.connection.db.collection('projects').find().sort({ code: 1 }).toArray(),
  sites: await app.connection.db.collection('sites').find().sort({ projectId: 1, code: 1 }).toArray(),
});

describe('who may do what', () => {
  it('refuses every address without a login', async () => {
    for (const [method, path] of addresses()) {
      expect((await send(method, path)).status, `${method} ${path}`).toBe(401);
    }
  });

  it('refuses every change by a role without the permission, and saves nothing', async () => {
    const before = await snapshot();
    const bodies = {
      '/projects': project('New'),
      'change-status': { status: 'ACTIVE', reason: 'x' },
      sites: { name: 'New', address: 'X' },
      close: { reason: 'x' },
      'open-for-correction': { reason: 'x' },
    };
    const bodyFor = (method, path) =>
      method === 'PATCH' ? { version: 1, name: 'X' } : bodies[path === '/projects' ? path : path.split('/').at(-1)];
    for (const [method, path] of addresses().filter(([m]) => m !== 'GET')) {
      // The administrator only creates; everything else belongs to the project manager.
      const who = path === '/projects' ? [manager, engineer, auditor] : [admin, engineer, auditor];
      for (const as of who) {
        const answer = await send(method, path, as, bodyFor(method, path));
        expect(answer.status, `${method} ${path}`).toBe(403);
      }
    }
    expect(await snapshot()).toEqual(before);
  });

  it('gives a project manager only the own project, and 404 for another', async () => {
    const before = await snapshot();
    expect((await must(200, 'GET', '/projects', manager)).map((p) => p.name)).toEqual(['Harbour Heights']);
    for (const [method, path, body] of [
      ['GET', `/projects/${other.id}`],
      ['GET', `/projects/${other.id}/sites`],
      ['PATCH', `/projects/${other.id}`, { version: 1, name: 'Taken' }],
      ['POST', `/projects/${other.id}/change-status`, { status: 'ACTIVE', reason: 'x' }],
      ['POST', `/projects/${other.id}/sites`, { name: 'X', address: 'X' }],
      ['PATCH', `/sites/${other.sites[0].id}`, { version: 1, name: 'Taken' }],
      ['POST', `/sites/${other.sites[0].id}/close`, { reason: 'x' }],
      ['POST', `/sites/${other.sites[0].id}/open-for-correction`, { reason: 'x' }],
    ]) {
      expect((await send(method, path, manager, body)).status, `${method} ${path}`).toBe(404);
    }
    expect(await snapshot()).toEqual(before);
  });

  it('shows a site engineer only the projects and sites they are assigned to (D92)', async () => {
    const list = await must(200, 'GET', '/projects', engineer);
    expect(list.map((p) => [p.name, p.sites.map((s) => s.code)])).toEqual([['Harbour Heights', ['SITE-01']]]);
    const seen = await read(mine.id, engineer);
    expect(seen.sites.map((s) => s.name)).toEqual(['Site A']);
    expect((await must(200, 'GET', `/projects/${mine.id}/sites`, engineer)).map((s) => s.code)).toEqual(['SITE-01']);
    expect(JSON.stringify(seen)).not.toContain('Car park');
    expect((await send('GET', `/projects/${other.id}`, engineer)).status).toBe(404);
    expect((await send('GET', `/projects/${other.id}/sites`, engineer)).status).toBe(404);
  });

  it('shows a site engineer without a site nothing, and everything to an auditor', async () => {
    await app.users().updateOne({ email: 'se@example.test' }, { $set: { siteIds: [] } });
    expect(await must(200, 'GET', '/projects', engineer)).toEqual([]);
    expect((await send('GET', `/projects/${mine.id}`, engineer)).status).toBe(404);
    expect(await must(200, 'GET', '/projects', auditor)).toHaveLength(2);
    expect((await read(mine.id, auditor)).sites).toHaveLength(2);
  });
});

describe('create, names and codes', () => {
  it('creates a project with its first site, numbered by the server', async () => {
    expect([mine.code, other.code]).toEqual(['PRJ-0001', 'PRJ-0002']);
    expect(mine.sites.map((s) => s.code)).toEqual(['SITE-01', 'SITE-02']);
    // Each project counts its own sites, and may have its own "Site A".
    expect(other.sites.map((s) => [s.code, s.name])).toEqual([['SITE-01', 'Site A']]);
    expect(mine).toMatchObject({ status: 'PLANNED', startDate: '2026-12-01', endDate: null });
  });

  it.each([
    ['no name', { name: ' ' }, 'name'],
    ['no client', { clientName: '' }, 'clientName'],
    ['no start date', { startDate: undefined }, 'startDate'],
    ['a date that does not exist', { startDate: '2026-02-30' }, 'startDate'],
    ['an end before the start', { endDate: '2026-11-30' }, 'endDate'],
    ['no first site', { site: undefined }, 'site'],
    ['a site without an address', { site: { name: 'A' } }, 'site.address'],
    ['a typed code', { code: 'PRJ-9' }, 'body'],
    ['a status', { status: 'ACTIVE' }, 'body'],
  ])('refuses %s and saves nothing', async (_name, wrong, field) => {
    const answer = await send('POST', '/projects', admin, project('New', wrong));
    expect(answer.status).toBe(422);
    expect(answer.error.fieldErrors.map((e) => e.field)).toContain(field);
    expect([await count('projects'), await count('sites')]).toEqual([2, 3]);
  });

  it('refuses a name that exists, whatever its capitals and spaces', async () => {
    const answer = await send('POST', '/projects', admin, project('  HARBOUR heights '));
    expect(answer.error.fieldErrors).toEqual([
      { field: 'name', message: 'Another project already has this name (PRJ-0001).' },
    ]);
    const edit = await send('PATCH', `/projects/${mine.id}`, manager, { version: mine.version, name: 'lake view' });
    expect(edit.error.fieldErrors[0].field).toBe('name');
    const site = await addSite(mine.id, ' site a ');
    expect(site.error.fieldErrors).toEqual([
      { field: 'name', message: 'Another site of this project already has this name (SITE-01).' },
    ]);
    const rename = await send('PATCH', `/sites/${mine.sites[1].id}`, manager, { version: 1, name: 'SITE A' });
    expect(rename.error.fieldErrors[0].field).toBe('name');
    expect([await count('projects'), await count('sites')]).toEqual([2, 3]);
  });

  it('creates exactly one of two projects with one name at the same moment', async () => {
    for (let round = 0; round < 4; round += 1) {
      const both = await Promise.all(
        [`Tower ${round}`, ` TOWER ${round} `].map((name) => send('POST', '/projects', admin, project(name))),
      );
      expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([201, 422]);
    }
    expect([await count('projects'), await count('sites')]).toEqual([6, 7]);
  });

  it('adds exactly one of two sites with one name at the same moment', async () => {
    const both = await Promise.all([addSite(mine.id, 'Annex'), addSite(mine.id, 'annex')]);
    expect(both.map((a) => a.status).sort()).toEqual([201, 422]);
    expect(await count('sites')).toBe(4);
  });

  it('gives sites added at the same moment different codes', async () => {
    const added = await Promise.all(['B', 'C', 'D', 'E'].map((name) => addSite(mine.id, name)));
    expect(added.map((a) => a.status), added.map((a) => a.text).join()).toEqual([201, 201, 201, 201]);
    expect(added.map((a) => a.data.code).sort()).toEqual(['SITE-03', 'SITE-04', 'SITE-05', 'SITE-06']);
  });

  it('never gives a number again, also after a record was removed by hand', async () => {
    const added = (await addSite(mine.id, 'Temporary')).data;
    expect(added.code).toBe('SITE-03');
    await app.connection.db.collection('sites').deleteOne({ _id: new mongoose.Types.ObjectId(added.id) });
    expect((await addSite(mine.id, 'Next')).data.code).toBe('SITE-04');
    await app.connection.db.collection('projects').deleteOne({ _id: new mongoose.Types.ObjectId(other.id) });
    expect((await create('After')).code).toBe('PRJ-0003');
  });

  it('has a unique site code within a project, by a database index', async () => {
    const sites = app.connection.db.collection('sites');
    const one = await stored('sites', mine.sites[0].id);
    await expect(sites.insertOne({ projectId: one.projectId, code: 'SITE-01', name: 'Other' })).rejects.toMatchObject({
      code: 11000,
      keyPattern: { projectId: 1, code: 1 },
    });
  });
});

describe('edits', () => {
  const edit = (body, as = manager) => send('PATCH', `/projects/${mine.id}`, as, { version: mine.version, ...body });
  const editSite = (body, site = mine.sites[1]) =>
    send('PATCH', `/sites/${site.id}`, manager, { version: site.version, ...body });

  it('changes only the fields that were sent, and removes an end date with null', async () => {
    const first = await edit({ endDate: '2027-06-30' });
    expect(first.data).toMatchObject({ name: 'Harbour Heights', clientName: 'Test Client', endDate: '2027-06-30' });
    const second = await send('PATCH', `/projects/${mine.id}`, manager, {
      version: first.data.version,
      location: 'Galle',
    });
    expect(second.data).toMatchObject({ location: 'Galle', endDate: '2027-06-30', startDate: '2026-12-01' });
    const third = await send('PATCH', `/projects/${mine.id}`, manager, { version: second.data.version, endDate: null });
    expect(third.data.endDate).toBeNull();
    expect((await editSite({ address: 'New' })).data).toMatchObject({ name: 'Car park', address: 'New' });
  });

  it.each(['code', 'status', '_id', 'siteCounter', 'createdBy', 'activityVersion'])(
    'refuses "%s" and saves nothing',
    async (field) => {
      const before = await snapshot();
      expect((await edit({ name: 'Renamed', [field]: 'PRJ-9999' })).status).toBe(422);
      expect((await editSite({ name: 'Renamed', [field]: 'SITE-99' })).status).toBe(422);
      expect(await snapshot()).toEqual(before);
    },
  );

  it('tells the second of two people editing, for a project and for a site', async () => {
    for (const [send2, again] of [
      [(name) => edit({ name }), 'projects'],
      [(name) => editSite({ name }), 'sites'],
    ]) {
      const both = await Promise.all([send2('First'), send2('Second')]);
      expect(both.map((a) => a.status).sort(), again).toEqual([200, 409]);
      expect(both.find((a) => a.status === 409).error.code).toBe('OLD_VERSION');
    }
  });

  it('keeps who changed what, for the project and the sites that are seen', async () => {
    await change(mine.id, 'ACTIVE', manager, 'Work starts');
    await close(mine.sites[1].id);
    const history = (await read(mine.id)).history.map((h) => [h.action, h.on ?? '', h.reason ?? '']);
    expect(history).toContainEqual(['activate', '', 'Work starts']);
    expect(history).toContainEqual(['close', 'SITE-02 Car park', 'Finished']);
    expect((await read(mine.id, engineer)).history.map((h) => h.on ?? '')).not.toContain('SITE-02 Car park');
  });
});

describe('phases (D93)', () => {
  const phases = (list, version) =>
    send('PATCH', `/sites/${mine.sites[0].id}`, manager, { version, phases: list });

  it('adds and edits phases; planned is 0 and completed is 100', async () => {
    const first = await phases(
      [
        { name: 'Foundation', status: 'COMPLETED', progress: 40 },
        { name: 'Columns', status: 'IN_PROGRESS', progress: 45 },
        { name: 'Roof', status: 'PLANNED', progress: 60 },
      ],
      mine.sites[0].version,
    );
    expect(first.data.phases.map((p) => p.progress)).toEqual([100, 45, 0]);
    const [a, b, c] = first.data.phases;
    const second = await phases([a, { ...b, name: 'Columns, level 2' }, c], first.data.version);
    expect(second.data.phases.map((p) => [p.id, p.name])).toEqual([
      [a.id, 'Foundation'],
      [b.id, 'Columns, level 2'],
      [c.id, 'Roof'],
    ]);
  });

  it.each([
    ['two phases with one name', (a) => [a, { name: 'foundation ', status: 'PLANNED', progress: 0 }]],
    ['a removed phase', () => [{ name: 'Other', status: 'PLANNED', progress: 0 }]],
    ['a phase of another site', (a) => [a, { id: NO_ID, name: 'X', status: 'PLANNED', progress: 0 }]],
    ['progress over 100', (a) => [{ ...a, progress: 101 }]],
    ['an unknown status', (a) => [{ ...a, status: 'DONE' }]],
  ])('refuses %s', async (_name, list) => {
    const made = (await phases([{ name: 'Foundation', status: 'IN_PROGRESS', progress: 10 }], 1)).data;
    const before = await snapshot();
    expect((await phases(list(made.phases[0]), made.version)).status).toBe(422);
    expect(await snapshot()).toEqual(before);
  });
});

describe('project status (D62)', () => {
  const PATHS = {
    PLANNED: [],
    ACTIVE: ['ACTIVE'],
    ON_HOLD: ['ACTIVE', 'ON_HOLD'],
    COMPLETED: ['ACTIVE', 'COMPLETED'],
  };
  const ALLOWED = {
    PLANNED: ['ACTIVE'],
    ACTIVE: ['ON_HOLD', 'COMPLETED'],
    ON_HOLD: ['ACTIVE'],
    COMPLETED: ['ACTIVE'],
  };
  const cases = Object.keys(PATHS).flatMap((from) => Object.keys(PATHS).map((to) => [from, to, ALLOWED[from].includes(to)]));

  it.each(cases)('from %s to %s: allowed %s', async (from, to, allowed) => {
    for (const site of mine.sites) await close(site.id);
    for (const step of PATHS[from]) await must(200, 'POST', `/projects/${mine.id}/change-status`, manager, { status: step, reason: 'x' });
    const before = await stored('projects', mine.id);
    const answer = await change(mine.id, to);
    const after = await stored('projects', mine.id);
    if (allowed) {
      expect([answer.status, after.status]).toEqual([200, to]);
    } else {
      expect([answer.status, answer.error.code, after.status]).toEqual([409, 'WRONG_STATUS', before.status]);
      expect(after.version).toBe(before.version);
    }
  });

  it('needs a reason', async () => {
    expect((await change(mine.id, 'ACTIVE', manager, '  ')).status).toBe(422);
  });

  it('completes only when every site is closed, and names the open ones', async () => {
    await change(mine.id, 'ACTIVE');
    await close(mine.sites[0].id);
    const refused = await change(mine.id, 'COMPLETED');
    expect(refused.error.code).toBe('HAS_DEPENDENT_RECORDS');
    expect(refused.error.message).toContain('SITE-02 Car park');
    expect((await stored('projects', mine.id)).status).toBe('ACTIVE');
    expect(await app.audits().countDocuments({ action: 'project.changeStatus', result: 'REFUSED' })).toBe(1);
  });

  it('makes a completed project read-only, with no new site (D95)', async () => {
    await change(mine.id, 'ACTIVE');
    for (const site of mine.sites) await close(site.id);
    const done = (await change(mine.id, 'COMPLETED')).data;
    const before = await snapshot();
    const edit = await send('PATCH', `/projects/${mine.id}`, manager, { version: done.version, name: 'X' });
    expect(edit.error.code).toBe('WRONG_STATUS');
    expect((await addSite(mine.id, 'Late')).error.code).toBe('WRONG_STATUS');
    expect((await openSite(mine.sites[0].id)).error.code).toBe('WRONG_STATUS');
    const after = await snapshot();
    expect(after.sites).toEqual(before.sites);
    expect(after.projects[0].name).toBe('Harbour Heights');
  });
});

describe('closing and correcting a site (D58, D59)', () => {
  it('closes, opens for correction and closes again, each with a reason', async () => {
    const id = mine.sites[0].id;
    expect((await close(id, manager, ' ')).status).toBe(422);
    expect((await openSite(id)).error.code).toBe('WRONG_STATUS');
    expect((await close(id)).data.status).toBe('CLOSED');
    expect((await close(id)).error.code).toBe('WRONG_STATUS');
    expect((await openSite(id, manager, '')).status).toBe(422);
    expect((await openSite(id)).data.status).toBe('UNDER_CORRECTION');
    expect((await openSite(id)).error.code).toBe('WRONG_STATUS');
    expect((await close(id)).data.status).toBe('CLOSED');
  });

  it('allows no edit of a closed site, also under correction (D95)', async () => {
    const site = mine.sites[0];
    const closed = (await close(site.id)).data;
    const edit = (version) => send('PATCH', `/sites/${site.id}`, manager, { version, name: 'X' });
    expect((await edit(closed.version)).error.code).toBe('WRONG_STATUS');
    const open = (await openSite(site.id)).data;
    expect((await edit(open.version)).error.code).toBe('WRONG_STATUS');
    expect((await stored('sites', site.id)).name).toBe('Site A');
  });

  // A project is COMPLETED only with every site closed: never a completed project beside an open site.
  const consistent = async () => {
    const saved = await stored('projects', mine.id);
    const open = await app.connection.db
      .collection('sites')
      .countDocuments({ projectId: saved._id, status: { $ne: 'CLOSED' } });
    if (saved.status === 'COMPLETED') expect(open).toBe(0);
    return saved.status;
  };

  it('never completes a project while a site is being added', async () => {
    await change(mine.id, 'ACTIVE');
    for (const site of mine.sites) await close(site.id);
    for (let round = 0; round < 6; round += 1) {
      const [done, added] = await Promise.all([change(mine.id, 'COMPLETED'), addSite(mine.id, `Late ${round}`)]);
      expect([done.status, added.status].sort()).not.toEqual([200, 201]);
      if ((await consistent()) === 'COMPLETED') await change(mine.id, 'ACTIVE');
      else await close(added.data.id);
    }
  });

  it('never completes a project while a site is being opened or closed', async () => {
    await change(mine.id, 'ACTIVE');
    for (const site of mine.sites) await close(site.id);
    for (let round = 0; round < 6; round += 1) {
      const [done, opened] = await Promise.all([change(mine.id, 'COMPLETED'), openSite(mine.sites[0].id)]);
      expect([done.status, opened.status]).not.toEqual([200, 200]);
      if ((await consistent()) === 'COMPLETED') await change(mine.id, 'ACTIVE');
      else await close(mine.sites[0].id);
      const [again, closed] = await Promise.all([
        openSite(mine.sites[1].id).then(() => change(mine.id, 'COMPLETED')),
        close(mine.sites[1].id),
      ]);
      expect([200, 409]).toContain(again.status);
      expect([200, 409]).toContain(closed.status);
      if ((await consistent()) === 'COMPLETED') await change(mine.id, 'ACTIVE');
      else await close(mine.sites[1].id);
    }
  });
});

describe('places of a user (F038, D94)', () => {
  const newUser = (places) =>
    send('POST', '/users', admin, { name: 'New', email: 'new@example.test', roles: ['SE'], ...places });
  const version = async (email) => (await app.users().findOne({ email })).version;
  const edit = async (email, id, body) =>
    send('PATCH', `/users/${id}`, admin, { version: await version(email), ...body });

  it('refuses an unknown, completed or closed place for a new user', async () => {
    const boss = await app.login('boss@example.test', PASSWORD);
    await change(other.id, 'ACTIVE', boss);
    await close(other.sites[0].id, boss);
    await change(other.id, 'COMPLETED', boss);
    for (const [field, ids] of [
      ['projectIds', [NO_ID]],
      ['projectIds', [other.id]],
      ['siteIds', [NO_ID]],
      ['siteIds', [other.sites[0].id]],
    ]) {
      const answer = await newUser({ [field]: ids });
      expect([answer.status, answer.error.fieldErrors[0].field], field).toEqual([422, field]);
    }
    expect((await newUser({ projectIds: [mine.id], siteIds: [mine.sites[0].id] })).status).toBe(201);
  });

  it('keeps what a user already has, also after it closed', async () => {
    await close(mine.sites[0].id);
    const same = await edit('se@example.test', engineer.id, { name: 'Renamed', siteIds: [mine.sites[0].id] });
    expect(same.status, same.text).toBe(200);
    const add = await edit('se@example.test', engineer.id, { siteIds: [mine.sites[0].id, NO_ID] });
    expect(add.status).toBe(422);
  });
});
