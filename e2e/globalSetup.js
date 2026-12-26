// The system under test: a throw-away database (never the development one), invented
// users, the server and the website. Everything is removed afterwards. Owner: M3.
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import path from 'node:path';

import mongoose from 'mongoose';

import { startServerAndWebsite } from '../scripts/dev.js';
import { createContainer } from '../server/src/container.js';
import { startTestDatabase } from '../server/tests/setup/testDatabase.js';

// One user for each browser and test: a temporary password can be changed only once.
export const userKey = (project, name) => `${project}.${name}`;
const USERS = ['chrome', 'msedge'].flatMap((project) =>
  ['journey', 'phone'].map((name) => ({ key: userKey(project, name), roles: ['SE'] })),
);

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  return port;
}

async function createUsers(uri) {
  const connection = await mongoose.createConnection(uri).asPromise();
  try {
    const services = createContainer(connection);
    await services.prepare();
    const password = `Test-${randomBytes(12).toString('base64url')}`;
    const admin = await services.userActions.createFirstAdministrator({
      name: 'Test Administrator',
      email: 'admin@example.test',
      password,
    });
    const users = { admin: { email: admin.email, password } };
    for (const { key, roles } of USERS) {
      const email = `${key}@example.test`;
      const made = await services.userActions.create(
        { id: admin.id },
        { name: 'Nimal Testuser', email, roles },
      );
      users[key] = { email, password: made.temporaryPassword };
    }
    return users;
  } finally {
    await connection.close();
  }
}

// Ready when the server answers through the website's proxy.
async function waitForSystem(origin, children, output) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (children.some((child) => child.exitCode !== null)) break;
    try {
      const answer = await fetch(`${origin}/api/v1/auth/me`);
      if (answer.status === 401) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`The system did not start:\n${output.join('')}`);
}

export default async function globalSetup() {
  const database = await startTestDatabase({ replicaSet: true });
  let children = [];
  async function teardown() {
    for (const child of children) child.kill();
    await database.stop();
  }
  try {
    const users = await createUsers(database.uri);
    const serverPort = await freePort();
    const origin = `http://localhost:${await freePort()}`;
    children = startServerAndWebsite({
      stdio: 'pipe',
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: String(serverPort),
        APP_ORIGIN: origin,
        MONGODB_URI: database.uri,
        VITE_CACHE_DIR: path.resolve(import.meta.dirname, '../node_modules/.vite-e2e'),
      },
    });
    const output = [];
    for (const child of children) {
      child.stdout.on('data', (text) => output.push(text));
      child.stderr.on('data', (text) => output.push(text));
    }
    await waitForSystem(origin, children, output);
    // The test workers inherit these.
    process.env.E2E_ORIGIN = origin;
    process.env.E2E_USERS = JSON.stringify(users);
    return teardown;
  } catch (error) {
    await teardown();
    throw error;
  }
}
