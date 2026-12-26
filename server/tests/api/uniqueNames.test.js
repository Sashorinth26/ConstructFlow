// Two materials, or two warehouses, never have the same name (D89). Needs Docker.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startAuthApp } from '../setup/authApp.js';

let app;
let admin;
let manager;

beforeAll(async () => {
  app = await startAuthApp();
}, 300_000);
afterAll(() => app.stop());

beforeEach(async () => {
  await app.reset();
  admin = await app.addFirstAdmin();
  manager = await app.addUser(admin, { email: 'wm@example.test', roles: ['WM'] });
}, 60_000);

const KINDS = [
  {
    kind: 'material',
    path: '/materials',
    collection: 'materials',
    who: () => manager,
    body: (name) => ({ name, category: 'STEEL', unit: 'KG', decimals: 3 }),
  },
  {
    kind: 'warehouse',
    path: '/warehouses',
    collection: 'warehouses',
    who: () => admin,
    body: (name) => ({ name, address: 'Harbour Road' }),
  },
];

describe.each(KINDS)('unique names of a $kind', ({ kind, path, collection, who, body }) => {
  const create = (name) => app.call('POST', path, { as: who(), body: body(name) });
  const rename = (record, name) =>
    app.call('PATCH', `${path}/${record.id}`, { as: who(), body: { version: record.version, name } });
  const made = async (name) => {
    const answer = await create(name);
    if (answer.status !== 201) throw new Error(answer.text);
    return answer.data;
  };
  const all = () => app.connection.db.collection(collection).find({}, { projection: { _id: 0 } }).sort({ code: 1 }).toArray();
  const names = async () => (await all()).map((record) => record.name);
  const refusedName = (answer, code) => {
    expect([answer.status, answer.error.code], answer.text).toEqual([422, 'INVALID_INPUT']);
    expect(answer.error.fieldErrors).toEqual([{ field: 'name', message: expect.stringContaining(code) }]);
  };

  it.each(['Central', 'CENTRAL', 'central', '  Central  ', '\tcEnTrAl\n'])(
    'refuses a create named %j when "Central" exists, and saves nothing',
    async (name) => {
      const first = await made('Central');
      const before = await all();
      const answer = await create(name);
      refusedName(answer, first.code);
      expect(answer.error.fieldErrors[0].message).toBe(`Another ${kind} already has this name (${first.code}).`);
      expect(await all()).toEqual(before);
    },
  );

  it.each(['central', ' CENTRAL '])('refuses an edit to %j, and saves nothing', async (name) => {
    const first = await made('Central');
    const second = await made('North');
    const before = await all();
    refusedName(await rename(second, name), first.code);
    expect(await all()).toEqual(before);
    expect(await app.audits().countDocuments({ action: `${kind}.update`, result: 'SUCCESS' })).toBe(0);
  });

  it('lets a record keep its own name, and change only its capital letters', async () => {
    const record = await made('Central');
    const same = await rename(record, 'Central');
    expect(same.status, same.text).toBe(200);
    const capitals = await rename(same.data, '  CENTRAL ');
    expect([capitals.status, capitals.data.name]).toEqual([200, 'CENTRAL']);
  });

  it('counts an inactive record, and says to activate it', async () => {
    const old = await made('Central');
    const other = await made('North');
    await app.call('POST', `${path}/${old.id}/deactivate`, { as: who(), body: { reason: 'Closed' } });

    const added = await create('central');
    refusedName(added, old.code);
    expect(added.error.fieldErrors[0].message).toBe(
      `The inactive ${kind} ${old.code} has this name. Activate it instead of creating a new one.`,
    );
    const renamed = await rename(other, 'Central');
    refusedName(renamed, old.code);
    expect(renamed.error.fieldErrors[0].message).toContain('Activate it');

    expect((await app.call('POST', `${path}/${old.id}/activate`, { as: who() })).data.active).toBe(true);
    expect(await names()).toEqual(['Central', 'North']);
  });

  it('lets exactly one of two creates at the same moment succeed', async () => {
    for (let round = 0; round < 5; round += 1) {
      const both = await Promise.all([create(`Yard ${round}`), create(` YARD ${round} `)]);
      expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([201, 422]);
      const winner = both.find((a) => a.status === 201).data;
      refusedName(both.find((a) => a.status === 422), winner.code);
    }
    expect(await names()).toHaveLength(5);
  });

  it('lets exactly one of two edits to one name at the same moment succeed', async () => {
    for (let round = 0; round < 5; round += 1) {
      const first = await made(`A ${round}`);
      const second = await made(`B ${round}`);
      const both = await Promise.all([rename(first, `Same ${round}`), rename(second, `same ${round}`)]);
      expect(both.map((a) => a.status).sort(), both.map((a) => a.text).join()).toEqual([200, 422]);
      const kept = (await names()).filter((name) => name.toLowerCase() === `same ${round}`);
      expect(kept).toHaveLength(1);
    }
  });

  it('does not report a duplicate code as a duplicate name', async () => {
    const first = await made('Central');
    // A record that already has the code the server will take next.
    const prefix = first.code.split('-')[0];
    const next = `${prefix}-${String(Number(first.code.split('-')[1]) + 1).padStart(4, '0')}`;
    await app.connection.db
      .collection(collection)
      .insertOne({ ...body('Put in by hand'), code: next, active: true, version: 1 });
    const answer = await create('A new name');
    expect([answer.status, answer.error.code]).toEqual([409, 'DUPLICATE_NUMBER']);
    expect(answer.error.fieldErrors).toEqual([]);
  });
});

describe('a material and a warehouse', () => {
  it('may share a name', async () => {
    const material = await app.call('POST', '/materials', {
      as: manager,
      body: { name: 'Sand', category: 'AGGREGATES', unit: 'M3', decimals: 2 },
    });
    const warehouse = await app.call('POST', '/warehouses', { as: admin, body: { name: 'Sand', address: 'X' } });
    expect([material.status, warehouse.status]).toEqual([201, 201]);
  });

  it('are unique by a database index, not only by the code', async () => {
    for (const collection of ['materials', 'warehouses']) {
      const records = app.connection.db.collection(collection);
      const _id = () => new mongoose.Types.ObjectId();
      await records.insertOne({ _id: _id(), code: 'X-1', name: 'Direct' });
      await expect(records.insertOne({ _id: _id(), code: 'X-2', name: 'DIRECT' })).rejects.toMatchObject({
        code: 11000,
        keyPattern: { name: 1 },
      });
    }
  });
});
