// Project budgets (M4.1). Needs Docker.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ProjectRecords } from '../../src/modules/site/index.js';
import { ADMIN, startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
let mine; // the project of the project manager
let other;
const ROLES = ['AD', 'PO', 'PM', 'SK', 'WM', 'SE', 'PJ', 'FO', 'FM', 'AU'];
const READERS = ['PM', 'PJ', 'FO', 'FM', 'AU'];
const NO_ID = 'f'.repeat(24);

beforeAll(async () => {
  app = await startAuthApp();
}, 300_000);
afterAll(() => app.stop());

const send = (method, path, as, body) => app.call(method, path, { as, body });
const must = async (status, method, path, as, body) => {
  const answer = await send(method, path, as, body);
  if (answer.status !== status) throw new Error(`${method} ${path}: ${answer.text}`);
  return answer.data;
};
const db = (name) => app.connection.db.collection(name);
const oid = (id) => new mongoose.Types.ObjectId(id);
const stored = () => db('budgets').find().sort({ _id: 1 }).toArray();
const lines = (amounts = { CEMENT_CONCRETE: '600000', STEEL: '400000.50' }) =>
  Object.entries(amounts).map(([category, amount]) => ({ category, amount }));
const create = (more, as = users.FO) => send('POST', '/budgets', as, { projectId: mine.id, categories: lines(), ...more });
const made = async (more) => {
  const answer = await create(more);
  if (answer.status !== 201) throw new Error(answer.text);
  return answer.data;
};
const act = (budget, action, as, body = {}) => send('POST', `/budgets/${budget.id}/${action}`, as, body);
const submitted = async (more) => {
  const budget = await made(more);
  return (await must(200, 'POST', `/budgets/${budget.id}/submit`, users.FO, {}));
};
const entries = (action) => app.audits().find({ action, result: 'SUCCESS' }).toArray();
const project = (name) =>
  must(201, 'POST', '/projects', admin, {
    name, clientName: 'C', location: 'L', startDate: '2026-12-01', site: { name: 'Site A', address: 'X' },
  });
const setStatus = (id, status) => db('projects').updateOne({ _id: oid(id) }, { $set: { status } });

// People and projects are made once: each needs several password hashes.
beforeAll(async () => {
  await app.reset();
  admin = await app.addFirstAdmin();
  mine = await project('Harbour Heights');
  other = await project('Lake View');
  for (const role of ROLES.filter((r) => r !== 'AD')) {
    const places = {
      PJ: { projectIds: [mine.id] },
      SE: { siteIds: [(await db('sites').findOne({ projectId: oid(mine.id) }))._id.toString()] },
      SK: { warehouseIds: ['a'.repeat(24)] },
      WM: { warehouseIds: ['a'.repeat(24)] },
    }[role];
    users[role] = await app.addUser(admin, { email: `${role.toLowerCase()}@example.test`, roles: [role], ...places });
  }
  users.AD = await app.login(ADMIN.email, ADMIN.password);
  users.FM2 = await app.addUser(admin, { email: 'fm2@example.test', roles: ['FM'] });
  users.BOTH = await app.addUser(admin, { email: 'both@example.test', roles: ['FO', 'FM'] });
}, 300_000);

beforeEach(async () => {
  await db('budgets').deleteMany({});
  await db('auditLogs').deleteMany({});
  await db('projects').updateMany({}, { $set: { status: 'PLANNED' } });
});

describe('who may do what, on every address', () => {
  const addresses = (id) => [
    ['GET', '/budgets', 'read'],
    ['GET', `/budgets/${id}`, 'read'],
    ['POST', '/budgets', 'prepare', { projectId: mine.id, categories: [] }],
    ['PATCH', `/budgets/${id}`, 'prepare', { version: 1, categories: [] }],
    ['DELETE', `/budgets/${id}`, 'prepare', { version: 1 }],
    ['POST', `/budgets/${id}/submit`, 'prepare', {}],
    ['POST', `/budgets/${id}/approve`, 'approve', {}],
    ['POST', `/budgets/${id}/reject`, 'approve', { reason: 'x' }],
    ['POST', `/budgets/${id}/cancel`, 'prepare', { reason: 'x' }],
  ];
  const allowed = { read: READERS, prepare: ['FO'], approve: ['FM'] };

  it('refuses every address without a login', async () => {
    for (const [method, path, , body] of addresses(NO_ID)) {
      expect((await send(method, path, undefined, body)).status, `${method} ${path}`).toBe(401);
    }
    expect(await stored()).toEqual([]);
  });

  it.each(ROLES)('%s gets exactly what the permission table gives', async (role) => {
    // A submitted budget: no allowed change can go through by accident.
    const budget = await submitted();
    const before = await stored();
    for (const [method, path, need, body] of addresses(budget.id)) {
      if (role === 'FM' && need === 'approve') continue; // tried below
      const answer = await send(method, path, users[role], body);
      const may = allowed[need].includes(role);
      expect(answer.status === 403, `${role} ${method} ${path}: ${answer.status}`).toBe(!may);
    }
    expect(await stored()).toEqual(before);
  });

  it('shows a project manager only the budgets of their own projects', async () => {
    const own = await made();
    const foreign = await made({ projectId: other.id });
    const list = await must(200, 'GET', '/budgets', users.PJ);
    expect(list.map((b) => b.id)).toEqual([own.id]);
    expect(await must(200, 'GET', `/budgets?projectId=${other.id}`, users.PJ)).toEqual([]);
    expect((await send('GET', `/budgets/${foreign.id}`, users.PJ)).status).toBe(404);
    expect((await must(200, 'GET', '/budgets', users.PM)).length).toBe(2);
  });
});

describe('creating and editing', () => {
  it('lets the server add up the total, keeps an explicit 0 and leaves the rest out', async () => {
    const budget = await made({ categories: lines({ STEEL: '400000.50', CEMENT_CONCRETE: '600000', TIMBER: '0' }) });
    expect(budget).toMatchObject({ status: 'DRAFT', total: '1000000.50', version: 1 });
    expect(budget.categories).toEqual([
      { category: 'CEMENT_CONCRETE', amount: '600000.00' },
      { category: 'STEEL', amount: '400000.50' },
      { category: 'TIMBER', amount: '0.00' },
    ]);
    const [saved] = await stored();
    expect(saved.categories[2]).toEqual({ category: 'TIMBER', amountCents: 0 });
    expect(saved.totalCents).toBe(100000050);
    // No figure for money used or left is sent (D111).
    const answer = await send('GET', `/budgets/${budget.id}`, users.FM);
    expect(answer.text).not.toMatch(/used|available|committed/i);
    expect(await entries('budget.create')).toHaveLength(1);
  });

  it.each([
    ['a total', { total: '1' }],
    ['total cents', { totalCents: 1 }],
    ['a status', { status: 'APPROVED' }],
    ['a creator', { createdBy: NO_ID }],
    ['a negative amount', { categories: lines({ STEEL: '-1' }) }],
    ['three decimals', { categories: lines({ STEEL: '1.005' }) }],
    ['a number, not text', { categories: [{ category: 'STEEL', amount: 5 }] }],
    ['an unknown category', { categories: lines({ GOLD: '1' }) }],
    ['a category twice', { categories: [...lines({ STEEL: '1' }), ...lines({ STEEL: '2' })] }],
    ['an extra field in a line', { categories: [{ category: 'STEEL', amount: '1', used: '1' }] }],
    ['no categories field', { categories: undefined }],
  ])('refuses %s and saves nothing', async (_name, wrong) => {
    const answer = await create(wrong);
    expect(answer.status, answer.text).toBe(422);
    expect(await stored()).toEqual([]);
  });

  it('allows one budget for a project, also when two are made at the same moment', async () => {
    for (let round = 0; round < 5; round += 1) {
      await db('budgets').deleteMany({});
      const both = await Promise.all([create(), create()]);
      expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([201, 409]);
      expect(await stored()).toHaveLength(1);
    }
    expect((await create()).error.code).toBe('DUPLICATE_NUMBER');
    expect((await create({ projectId: other.id })).status).toBe(201);
    expect((await create({ projectId: NO_ID })).status).toBe(404);
  });

  it('allows a new budget after the old one was cancelled (D108)', async () => {
    const first = await made();
    expect((await act(first, 'cancel', users.FO, { reason: 'Wrong figures' })).data.status).toBe('CANCELLED');
    expect((await create()).status).toBe(201);
    expect((await stored()).map((b) => b.status)).toEqual(['CANCELLED', 'DRAFT']);
    expect((await act(first, 'submit', users.FO)).error.code).toBe('WRONG_STATUS');
  });

  it('changes only what was sent, refuses an old version and other fields', async () => {
    const budget = await made();
    const edit = (body, as = users.FO) => send('PATCH', `/budgets/${budget.id}`, as, body);
    const before = await stored();
    for (const field of ['projectId', 'status', 'totalCents', 'total', 'open', 'editedBy']) {
      expect((await edit({ version: 1, [field]: other.id })).status, field).toBe(422);
    }
    expect((await edit({ categories: [] })).status).toBe(422); // no version
    expect(await stored()).toEqual(before);
    // Nothing sent but the version: nothing changes.
    expect((await edit({ version: 1 })).data).toMatchObject({ total: '1000000.50', version: 1 });
    expect((await edit({ version: 1, categories: lines({ MASONRY: '7' }) })).data).toMatchObject({
      total: '7.00', version: 2,
    });
    expect((await edit({ version: 1, categories: [] })).error.code).toBe('OLD_VERSION');
    const both = await Promise.all([
      edit({ version: 2, categories: lines({ STEEL: '1' }) }),
      edit({ version: 2, categories: lines({ STEEL: '2' }) }),
    ]);
    expect(both.map((a) => a.status).sort()).toEqual([200, 409]);
  });

  it('deletes only a draft that was never submitted', async () => {
    const remove = (budget, version) => send('DELETE', `/budgets/${budget.id}`, users.FO, { version });
    const fresh = await made();
    expect((await remove(fresh, 9)).error.code).toBe('OLD_VERSION');
    expect((await remove(fresh, 1)).status).toBe(200);
    expect(await stored()).toEqual([]);
    expect(await entries('budget.delete')).toHaveLength(1);

    const returned = await submitted();
    const back = (await act(returned, 'reject', users.FM, { reason: 'Too low' })).data;
    const answer = await remove(back, back.version);
    expect(answer.error.code).toBe('WRONG_STATUS');
    expect(await stored()).toHaveLength(1);
  });
});

describe('submitting and approving', () => {
  it('needs a total above zero to submit', async () => {
    const empty = await made({ categories: lines({ STEEL: '0' }) });
    const answer = await act(empty, 'submit', users.FO);
    expect([answer.status, answer.error.fieldErrors[0].field]).toEqual([422, 'categories']);
    expect((await stored())[0].status).toBe('DRAFT');
    expect(await entries('budget.submit')).toEqual([]);
  });

  it('keeps a copy of every submission, and the reason of a return', async () => {
    const budget = await submitted();
    expect((await act(budget, 'reject', users.FM, {})).status).toBe(422);
    const back = (await act(budget, 'reject', users.FM, { reason: 'Steel is too low' })).data;
    expect(back).toMatchObject({ status: 'DRAFT', returned: { reason: 'Steel is too low' } });
    await must(200, 'PATCH', `/budgets/${budget.id}`, users.FO, { version: back.version, categories: lines({ STEEL: '9' }) });
    await must(200, 'POST', `/budgets/${budget.id}/submit`, users.FO, {});
    const copies = (await entries('budget.submit')).map((e) => [e.submissionNumber, e.submittedContent.total]);
    expect(copies).toEqual([[1, '1000000.50'], [2, '9.00']]);
    const view = await must(200, 'GET', `/budgets/${budget.id}`, users.FM);
    expect(view.history.map((h) => h.action)).toEqual(['submit', 'update', 'reject', 'submit', 'create']);
    expect(view.returned).toBeNull();
  });

  it('refuses whoever created, edited or submitted it, also with both roles', async () => {
    const own = (await send('POST', '/budgets', users.BOTH, { projectId: mine.id, categories: lines() })).data;
    await must(200, 'POST', `/budgets/${own.id}/submit`, users.FO, {});
    expect((await act(own, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON'); // created

    await db('budgets').deleteMany({});
    const edited = await made();
    await must(200, 'PATCH', `/budgets/${edited.id}`, users.BOTH, { version: 1, categories: lines({ STEEL: '5' }) });
    await must(200, 'PATCH', `/budgets/${edited.id}`, users.FO, { version: 2, categories: lines({ STEEL: '6' }) });
    await must(200, 'POST', `/budgets/${edited.id}/submit`, users.FO, {});
    expect((await act(edited, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON'); // edited

    await db('budgets').deleteMany({});
    const sent = await made();
    await must(200, 'POST', `/budgets/${sent.id}/submit`, users.BOTH, {});
    expect((await act(sent, 'approve', users.BOTH)).error.code).toBe('SAME_PERSON'); // submitted
    expect((await must(200, 'GET', `/budgets/${sent.id}`, users.BOTH)).youWorkedOnIt).toBe(true);
    expect((await stored())[0].status).toBe('SUBMITTED');
    expect(await entries('budget.approve')).toEqual([]);
    expect(await app.audits().countDocuments({ action: 'budget.approve', result: 'REFUSED' })).toBe(3);
    expect((await act(sent, 'approve', users.FM)).data.status).toBe('APPROVED');
  });

  it('approves once: a repeat and a second at the same moment get WRONG_STATUS', async () => {
    for (let round = 0; round < 4; round += 1) {
      await db('budgets').deleteMany({});
      await db('auditLogs').deleteMany({});
      const budget = await submitted();
      const both = await Promise.all([act(budget, 'approve', users.FM), act(budget, 'approve', users.FM2)]);
      expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([200, 409]);
      expect(both.find((a) => a.status === 409).error.code).toBe('WRONG_STATUS');
      expect((await act(budget, 'approve', users.FM)).error.code).toBe('WRONG_STATUS');
      expect(await entries('budget.approve')).toHaveLength(1);
    }
    expect((await stored())[0]).toMatchObject({ status: 'APPROVED', version: 3 });
  });

  it('cannot change an approved budget in any way', async () => {
    const budget = await submitted();
    await must(200, 'POST', `/budgets/${budget.id}/approve`, users.FM, {});
    const before = await stored();
    const tries = [
      await send('PATCH', `/budgets/${budget.id}`, users.FO, { version: 3, categories: [] }),
      await send('DELETE', `/budgets/${budget.id}`, users.FO, { version: 3 }),
      await act(budget, 'submit', users.FO),
      await act(budget, 'reject', users.FM, { reason: 'x' }),
      await act(budget, 'cancel', users.FO, { reason: 'x' }),
    ];
    expect(tries.map((a) => a.error.code)).toEqual(Array(5).fill('WRONG_STATUS'));
    expect(await stored()).toEqual(before);
    expect((await create()).error.code).toBe('DUPLICATE_NUMBER');
    await expect(app.services.budgetRecords.requireApprovedBudget(mine.id)).resolves.toMatchObject({
      totalCents: 100000050,
    });
  });

  it.each(['PLANNED', 'ACTIVE', 'ON_HOLD'])('works for a project that is %s (D110)', async (status) => {
    await setStatus(mine.id, status);
    const budget = await submitted();
    expect((await act(budget, 'approve', users.FM)).status).toBe(200);
  });

  it('refuses to create, submit or approve for a completed project, but allows the way out', async () => {
    await setStatus(mine.id, 'COMPLETED');
    expect((await create()).error.code).toBe('WRONG_STATUS');
    expect(await stored()).toEqual([]);

    await setStatus(mine.id, 'ACTIVE');
    const draft = await made();
    await setStatus(mine.id, 'COMPLETED');
    expect((await act(draft, 'submit', users.FO)).error.code).toBe('WRONG_STATUS');
    await setStatus(mine.id, 'ACTIVE');
    await must(200, 'POST', `/budgets/${draft.id}/submit`, users.FO, {});
    await setStatus(mine.id, 'COMPLETED');
    expect((await act(draft, 'approve', users.FM)).error.code).toBe('WRONG_STATUS');
    expect((await stored())[0].status).toBe('SUBMITTED');
    const back = (await act(draft, 'reject', users.FM, { reason: 'Project is finished' })).data;
    await must(200, 'PATCH', `/budgets/${draft.id}`, users.FO, { version: back.version, categories: [] });
    expect((await act(draft, 'cancel', users.FO, { reason: 'Project is finished' })).status).toBe(200);
  });

  // The completion lands after the approval has started and before it takes the project.
  it('does not approve when the project is completed at the same moment', async () => {
    await setStatus(mine.id, 'ACTIVE');
    const budget = await submitted();
    const original = ProjectRecords.prototype.lockOpenProject;
    let first = true;
    ProjectRecords.prototype.lockOpenProject = async function interrupted(projectId, session) {
      if (first) {
        first = false;
        await db('projects').findOne({ _id: oid(mine.id) }, { session }); // the snapshot is taken
        await setStatus(mine.id, 'COMPLETED');
      }
      return original.call(this, projectId, session);
    };
    try {
      expect((await act(budget, 'approve', users.FM)).error?.code).toBe('WRONG_STATUS');
      expect((await stored())[0].status).toBe('SUBMITTED');
    } finally {
      ProjectRecords.prototype.lockOpenProject = original;
    }
  });
});
