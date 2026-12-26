// Suppliers (M1.1). Needs Docker.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startAuthApp } from '../setup/authApp.js';

let app;
let admin;
const users = {};
const supplier = (name, more) => ({
  name, contactName: 'Test Contact', phone: '011 234 5678', categories: ['CEMENT_CONCRETE'], ...more,
});

beforeAll(async () => {
  app = await startAuthApp();
}, 300_000);
afterAll(() => app.stop());

const send = (method, path, as, body) => app.call(method, path, { as, body });
const create = (name, more, as = users.PO) => send('POST', '/suppliers', as, supplier(name, more));
const made = async (name, more) => {
  const answer = await create(name, more);
  if (answer.status !== 201) throw new Error(answer.text);
  return answer.data;
};
const all = () => app.connection.db.collection('suppliers').find().sort({ code: 1 }).toArray();

beforeEach(async () => {
  await app.reset();
  admin = await app.addFirstAdmin();
  for (const role of ['PO', 'PM', 'SK', 'FO', 'SE', 'PJ']) {
    users[role] = await app.addUser(admin, { email: `${role.toLowerCase()}@example.test`, roles: [role] });
  }
}, 60_000);

const addresses = (id) => [
  ['GET', '/suppliers'], ['GET', `/suppliers/${id}`], ['POST', '/suppliers'], ['PATCH', `/suppliers/${id}`],
  ['POST', `/suppliers/${id}/deactivate`], ['POST', `/suppliers/${id}/activate`],
];

describe('suppliers', () => {
  it('refuses every address without a login', async () => {
    for (const [method, path] of addresses('a'.repeat(24))) {
      expect((await send(method, path)).status, `${method} ${path}`).toBe(401);
    }
  });

  it('follows the permission table', async () => {
    const one = await made('Lanka Cement');
    const before = await all();
    for (const [method, path] of addresses(one.id)) {
      const body = method === 'GET' ? undefined : { ...supplier('X'), version: 1, reason: 'x' };
      for (const role of ['SE', 'PJ']) {
        expect((await send(method, path, users[role], body)).status, `${role} ${method} ${path}`).toBe(403);
      }
      if (method !== 'GET') {
        for (const role of ['SK', 'FO']) {
          expect((await send(method, path, users[role], body)).status, `${role} ${method} ${path}`).toBe(403);
        }
      }
    }
    // A procurement officer adds and edits; only the manager switches off and on.
    const off = `/suppliers/${one.id}/deactivate`;
    expect((await send('POST', off, users.PO, { reason: 'x' })).status).toBe(403);
    expect(await all()).toEqual(before);
    expect((await send('POST', off, users.PM, { reason: 'Slow deliveries' })).data.active).toBe(false);
    expect((await send('GET', `/suppliers/${one.id}`, users.SK)).data.history[0]).toMatchObject({
      action: 'deactivate', reason: 'Slow deliveries',
    });
  });

  it('numbers the codes, shows no rating figure, and lists with search and filters', async () => {
    const first = await made('Lanka Cement');
    const second = await made('Steel House', { categories: ['STEEL'], email: 'Sales@Example.COM', address: 'Kandy' });
    expect([first.code, second.code]).toEqual(['SUP-0001', 'SUP-0002']);
    expect(first.rating).toBeNull();
    expect(second.email).toBe('sales@example.com');
    const names = async (query) => (await send('GET', `/suppliers?${query}`, users.SK)).data.map((s) => s.name);
    expect(await names('search=steel')).toEqual(['Steel House']);
    expect(await names('categories=CEMENT_CONCRETE')).toEqual(['Lanka Cement']);
    expect(await names('active=false')).toEqual([]);
  });

  it.each([
    ['no name', { name: ' ' }, 'name'],
    ['no contact person', { contactName: '' }, 'contactName'],
    ['no phone', { phone: undefined }, 'phone'],
    ['a phone with letters', { phone: 'call me now' }, 'phone'],
    ['a wrong email', { email: 'nobody' }, 'email'],
    ['no category', { categories: [] }, 'categories'],
    ['an unknown category', { categories: ['GOLD'] }, 'categories'],
    ['a category twice', { categories: ['STEEL', 'STEEL'] }, 'categories'],
    ['a typed code', { code: 'SUP-9' }, 'body'],
    ['a typed rating', { ratingHundredths: 500 }, 'body'],
  ])('refuses %s and saves nothing', async (_name, wrong, field) => {
    const answer = await create('Lanka Cement', wrong);
    expect(answer.status, answer.text).toBe(422);
    expect(answer.error.fieldErrors.map((e) => e.field).join()).toContain(field);
    expect(await all()).toEqual([]);
  });

  it('refuses a name that exists, and creates one of two at the same moment', async () => {
    const one = await made('Lanka Cement');
    const again = await create('  LANKA cement ');
    expect(again.error.fieldErrors).toEqual([
      { field: 'name', message: `Another supplier already has this name (${one.code}).` },
    ]);
    for (let round = 0; round < 4; round += 1) {
      const both = await Promise.all([create(`Yard ${round}`), create(` yard ${round} `)]);
      expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([201, 422]);
    }
    expect(await all()).toHaveLength(5);
  });

  it('changes only what was sent, and tells the second editor', async () => {
    const one = await made('Lanka Cement', { email: 'a@example.com', address: 'Galle' });
    const edit = (body) => send('PATCH', `/suppliers/${one.id}`, users.PM, { version: 1, ...body });
    const before = await all();
    for (const field of ['code', 'active', '_id', 'ratingCount', 'createdBy']) {
      expect((await edit({ contactName: 'New', [field]: 1 })).status, field).toBe(422);
    }
    expect(await all()).toEqual(before);
    const both = await Promise.all([edit({ contactName: 'First' }), edit({ contactName: 'Second' })]);
    expect(both.map((a) => a.status).sort()).toEqual([200, 409]);
    const [saved] = await all();
    expect(saved).toMatchObject({ email: 'a@example.com', address: 'Galle', phone: '011 234 5678', version: 2 });
    const cleared = await send('PATCH', `/suppliers/${one.id}`, users.PM, { version: 2, email: '' });
    expect(cleared.data).toMatchObject({ email: '', address: 'Galle' });
  });
});
