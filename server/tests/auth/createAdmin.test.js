// F8: scripts/create-admin.js, run against a throw-away database only. Needs Docker.
import { spawnSync } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';

import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../../scripts/create-admin.js';
import { startTestDatabase } from '../setup/testDatabase.js';

let database;
let env;

beforeAll(async () => {
  database = await startTestDatabase({ replicaSet: true });
  env = {
    NODE_ENV: 'test',
    PORT: '3000',
    APP_ORIGIN: 'http://localhost:3000',
    MONGODB_URI: database.uri,
  };
}, 300_000);
afterAll(async () => {
  await database?.stop();
}, 60_000);

const inDatabase = async (work) => {
  const connection = await mongoose.createConnection(database.uri).asPromise();
  try {
    return await work(connection.db);
  } finally {
    await connection.close();
  }
};
beforeEach(() => inDatabase((db) => db.collection('users').deleteMany({})));

const PASSWORD = 'Blue-kettle-41-river';

// Behaves like a person at a terminal: waits for each question, then types the answer.
async function type(answers, args = []) {
  const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => {} });
  const output = new PassThrough();
  let screen = '';
  let next = 0;
  output.on('data', (chunk) => {
    screen += chunk;
    if (next < answers.length && screen.includes(answers[next][0])) {
      const [, text] = answers[next++];
      setImmediate(() => input.write(`${text}\r`));
    }
  });
  const code = await run({ args, input, output, env });
  return { code, screen };
}

const answers = (password = PASSWORD, again = password, email = 'first@example.test') => [
  ['Full name: ', 'First Admin'],
  ['Email: ', email],
  ['(at least 12 characters, not shown): ', password],
  ['Password again: ', again],
];

describe('create-admin', () => {
  it('creates the first administrator once, without showing the password', async () => {
    const first = await type(answers());
    expect(first.code).toBe(0);
    expect(first.screen).toContain('First Admin'); // ordinary answers are shown
    expect(first.screen).not.toContain(PASSWORD);
    const second = await type(answers());
    expect(second.code).toBe(1);
    expect(second.screen).toContain('already exists');
    const saved = await inDatabase((db) => db.collection('users').find().toArray());
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ roles: ['AD'], active: true, mustChangePassword: false });
    expect(JSON.stringify(saved)).not.toContain(PASSWORD);
  }, 60_000);

  it.each([
    ['two different passwords', answers(PASSWORD, 'Blue-kettle-41-rivers'), 'not the same'],
    ['a weak password', answers('password1234'), 'too common'],
    ['an email the login would refuse', answers(PASSWORD, PASSWORD, 'admin@constructflow'), 'full email address'],
  ])('creates nothing with %s', async (_label, typed, message) => {
    const result = await type(typed);
    expect(result.code).toBe(1);
    expect(result.screen).toContain(message);
    expect(await inDatabase((db) => db.collection('users').countDocuments())).toBe(0);
  }, 60_000);

  it('takes no arguments, so a password is never typed into a command', () => {
    const script = fileURLToPath(new URL('../../../scripts/create-admin.js', import.meta.url));
    const result = spawnSync(process.execPath, [script, PASSWORD], { encoding: 'utf8', env: {} });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Give no arguments');
    expect(result.stdout).not.toContain(PASSWORD);
  });
});
