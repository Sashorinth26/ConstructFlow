// F3 with real databases: T-A01, listening on this computer only, and closing cleanly.
// Needs Docker. Never uses the development database.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { readEnv } from '../../src/config/env.js';
import { startServer } from '../../src/startServer.js';
import { fileDatabase } from '../setup/fileDatabase.js';
import { startTestDatabase } from '../setup/testDatabase.js';

const SERVER = fileURLToPath(new URL('../../src/server.js', import.meta.url));
const NO_TRANSACTIONS = /does not support transactions/;

let replica;
let single;

beforeAll(async () => {
  replica = fileDatabase();
  // Its own server, without transactions: only for T-A01.
  single = await startTestDatabase({ replicaSet: false });
}, 300_000);
afterAll(async () => {
  await single?.stop();
}, 60_000);

function freePort() {
  return new Promise((done) => {
    const probe = createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

// Runs the real program with exactly these settings. No .env file is read.
function runServer(settings) {
  const env = { ...process.env, NODE_ENV: 'test', APP_ORIGIN: 'http://localhost:3000', ...settings };
  for (const [name, value] of Object.entries(env)) if (value === undefined) delete env[name];
  const child = spawn(process.execPath, [SERVER], { env });
  let output = '';
  const exited = new Promise((done) => child.on('close', (code, signal) => done({ code, signal, output })));
  const listening = new Promise((done, fail) => {
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (part) => {
        output += part;
        if (output.includes('listening on')) done(output);
      });
    }
    child.on('close', () => fail(new Error(output)));
  });
  listening.catch(() => {});
  return { child, exited, listening };
}

async function expectRefusal(settings, message) {
  const { child, exited } = runServer(settings);
  const timer = setTimeout(() => child.kill(), 20_000);
  const { code, output } = await exited;
  clearTimeout(timer);
  expect(output).toMatch(message);
  expect(output).not.toContain('listening on');
  expect(output).not.toContain('mongodb://');
  expect(code).toBe(1);
}

describe('the server refuses to start', () => {
  it('T-A01: on a database without a replica set', async () => {
    await expectRefusal({ MONGODB_URI: single.uri, PORT: String(await freePort()) }, NO_TRANSACTIONS);
  }, 30_000);

  it('when the address asks for a replica set that is not there', async () => {
    const uri = single.uri.replace('directConnection=true', 'replicaSet=rs0');
    await expectRefusal({ MONGODB_URI: uri, PORT: String(await freePort()) }, /Cannot connect/);
  }, 30_000);

  it('when a setting is missing', async () => {
    await expectRefusal({ MONGODB_URI: undefined, PORT: '3000' }, /MONGODB_URI is missing/);
  }, 30_000);

  it('when the port is already used', async () => {
    const other = createServer();
    await new Promise((done) => other.listen(0, '127.0.0.1', done));
    const settings = { MONGODB_URI: replica.uri, PORT: String(other.address().port) };
    await expectRefusal(settings, /PORT setting is already used/);
    await new Promise((done) => other.close(done));
  }, 30_000);
});

describe('on a replica set', () => {
  it('listens on 127.0.0.1 only and closes the server and the database', async () => {
    const settings = readEnv({ NODE_ENV: 'development', APP_ORIGIN: 'http://localhost:3000', PORT: String(await freePort()), MONGODB_URI: replica.uri });
    const { server, stop } = await startServer(settings);
    expect(server.address().address).toBe('127.0.0.1');
    const answer = await fetch(`http://127.0.0.1:${settings.port}/api/v1/nothing`);
    expect(answer.status).toBe(404);

    await stop();
    expect(server.listening).toBe(false);
    expect(mongoose.connection.readyState).toBe(0);
  }, 30_000);

  it('the program starts and says where it listens', async () => {
    const port = await freePort();
    const { child, exited, listening } = runServer({ MONGODB_URI: replica.uri, PORT: String(port) });
    expect(await listening).toContain(`listening on 127.0.0.1:${port}`);
    child.kill();
    await exited;
  }, 30_000);

  // Windows cannot send these signals to a program: it ends it at once. CI runs on Linux.
  it.skipIf(process.platform === 'win32').each(['SIGINT', 'SIGTERM'])(
    'closes cleanly on %s',
    async (signal) => {
      const { child, exited, listening } = runServer({ MONGODB_URI: replica.uri, PORT: String(await freePort()) });
      await listening;
      child.kill(signal);
      const { code, signal: killedBy, output } = await exited;
      // Ended by itself with 0, not killed by the signal.
      expect({ code, killedBy, saidStopped: output.includes('Stopped.') }).toEqual({
        code: 0,
        killedBy: null,
        saidStopped: true,
      });
    },
    30_000,
  );
});
