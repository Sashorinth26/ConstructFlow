// D89: existing data with two equal names stops the server, which changes nothing.
// Needs Docker. Never uses the development database.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import mongoose from 'mongoose';
import { expect, it } from 'vitest';

import { fileDatabase } from '../setup/fileDatabase.js';

const SERVER = fileURLToPath(new URL('../../src/server.js', import.meta.url));

function run(uri) {
  const env = { ...process.env, NODE_ENV: 'test', APP_ORIGIN: 'http://localhost:3000', PORT: '39217', MONGODB_URI: uri };
  const child = spawn(process.execPath, [SERVER], { env });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (part) => (output += part));
  // If it starts after all, it is stopped, and the test fails on the output.
  const timer = setTimeout(() => child.kill(), 20_000);
  return new Promise((done) =>
    child.on('close', (code) => {
      clearTimeout(timer);
      done({ code, output });
    }),
  );
}

it('stops with a message that names them, and repairs nothing', async () => {
  const database = fileDatabase();
  const connection = await mongoose.createConnection(database.uri).asPromise();
  const records = (name) => connection.db.collection(name);
  const insert = (collection, list) => records(collection).insertMany(list.map(([code, name]) => ({ code, name, active: true })));
  await insert('materials', [['MAT-0001', 'Cement'], ['MAT-0002', ' CEMENT '], ['MAT-0003', 'Sand']]);
  await insert('warehouses', [['WH-0001', 'North'], ['WH-0002', 'north'], ['WH-0003', 'Sand']]);
  await insert('projects', [['PRJ-0001', 'Harbour'], ['PRJ-0002', 'HARBOUR ']]);
  // Two projects may each have a "Site A"; one project may not have it twice (D91).
  const [first, second] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
  await records('sites').insertMany([
    { projectId: first, code: 'SITE-01', name: 'Site A' },
    { projectId: first, code: 'SITE-02', name: 'site a' },
    { projectId: second, code: 'SITE-09', name: 'Site A' },
  ]);
  const everything = async () =>
    Promise.all(
      ['materials', 'warehouses', 'projects', 'sites'].map(async (name) => ({
        records: await records(name).find().sort({ code: 1 }).toArray(),
      })),
    );
  const before = await everything();

  const { code, output } = await run(database.uri);

  expect(code).toBe(1);
  expect(output).toContain('The server did not start.');
  expect(output).toContain('materials with the same name: "Cement" (MAT-0001, MAT-0002)');
  expect(output).toContain('warehouses with the same name: "North" (WH-0001, WH-0002)');
  expect(output).toContain('projects with the same name: "Harbour" (PRJ-0001, PRJ-0002)');
  expect(output).toContain('sites of one project with the same name: "Site A" (SITE-01, SITE-02)');
  expect(output).not.toContain('SITE-09');
  expect(output).not.toContain('Sand');
  expect(output).not.toContain('listening on');
  expect(output).not.toContain('mongodb://');
  expect(await everything()).toEqual(before);
  await connection.close();
}, 60_000);
