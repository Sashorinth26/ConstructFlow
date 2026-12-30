// A real application on a throw-away database, with a clock the test can move. Owner: M4.
import { PERMISSIONS } from '@constructflow/shared/src/roles.js';
import mongoose from 'mongoose';

import { createApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';
import { fileDatabase } from './fileDatabase.js';

export const ORIGIN = 'http://localhost:3000';
export const ADMIN = { name: 'Test Admin', email: 'admin@example.test', password: 'Blue-kettle-41-river' };
export const PASSWORD = 'Quiet-harbour-27-lamp';

export async function startAuthApp({ extraRoutes = () => [], permissions, sitesOfProjects } = {}) {
  const database = fileDatabase();
  const connection = await mongoose.createConnection(database.uri).asPromise();
  let time = Date.now();
  const clock = { advance: (ms) => (time += ms) };
  const services = createContainer(connection, { now: () => new Date(time), sitesOfProjects });
  await services.prepare();
  const logged = [];
  let server;

  async function listen() {
    const app = createApp({
      ...services,
      routes: [...services.routes, ...extraRoutes(services, connection)],
      // A test's own permissions are added to the real ones.
      permissions: permissions && { ...PERMISSIONS, ...permissions },
      appOrigin: ORIGIN,
      logger: { error: (entry) => logged.push(entry) },
    });
    await new Promise((done) => (server = app.listen(0, '127.0.0.1', done)));
  }
  await listen();

  // Sends a request as a browser on our website would.
  async function call(method, path, { as, body, headers = {} } = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: ORIGIN }),
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(as ? { cookie: as.cookie, 'x-csrf-token': as.csrf } : {}),
        ...headers,
      },
      body: body && JSON.stringify(body),
    });
    const json = await response.json();
    return {
      status: response.status,
      data: json.data,
      error: json.error,
      text: JSON.stringify(json),
      setCookie: response.headers.get('set-cookie'),
      headers: response.headers,
    };
  }

  // Gives back what a browser keeps after logging in.
  async function login(email, password) {
    const answer = await call('POST', '/auth/login', { body: { email, password } });
    if (answer.status !== 200) throw new Error(`login failed: ${answer.text}`);
    return { cookie: answer.setCookie.split(';')[0], csrf: answer.data.csrfToken, user: answer.data.user };
  }

  return {
    connection,
    services,
    logged,
    clock,
    call,
    login,
    users: () => connection.db.collection('users'),
    sessions: () => connection.db.collection('sessions'),
    audits: () => connection.db.collection('auditLogs'),
    // A fresh start for the next test: empty collections and a new limiter.
    async reset() {
      for (const name of ['users', 'sessions', 'auditLogs', 'warehouses', 'materials', 'projects', 'sites', 'suppliers', 'stockBalances', 'stockMovements', 'costEntries', 'materialCostBalances', 'idempotencyKeys', 'counters', 'budgets', 'materialPlans', 'siteRequests', 'reservations', 'requisitions', 'rfqs', 'quotations', 'purchaseOrders', 'goodsReceipts', 'materialIssues', 'siteReceipts', 'siteBalances', 'transitDiscrepancies']) await connection.db.collection(name).deleteMany({});
      clock.advance(60 * 60 * 1000);
    },
    // A user ready to work: created by the administrator, temporary password replaced.
    async addUser(admin, { email, roles, ...places }) {
      // A place must exist and be open before a user can be given it (F038).
      for (const [field, collection, more] of [
        ['projectIds', 'projects', { status: 'ACTIVE' }],
        ['siteIds', 'sites', { status: 'ACTIVE', projectId: new mongoose.Types.ObjectId(), phases: [] }],
      ]) {
        for (const id of places[field] ?? []) {
          await connection.db.collection(collection).updateOne(
            { _id: new mongoose.Types.ObjectId(id) },
            { $setOnInsert: { code: `T-${id}`, name: `Test ${id}`, version: 1, ...more } },
            { upsert: true },
          );
        }
      }
      for (const id of places.warehouseIds ?? []) {
        await connection.db.collection('warehouses').updateOne(
          { _id: new mongoose.Types.ObjectId(id) },
          { $setOnInsert: { code: `T-${id}`, name: `Test ${id.slice(-4)}`, address: 'Test', active: true, version: 1 } },
          { upsert: true },
        );
      }
      const actor = { id: admin.id };
      const name = `User ${email.split('@')[0]}`;
      const made = await services.userActions.create(actor, { name, email, roles, ...places });
      const first = await login(email, made.temporaryPassword);
      const changed = await call('POST', '/auth/change-password', {
        as: first,
        body: { currentPassword: made.temporaryPassword, newPassword: PASSWORD },
      });
      if (changed.status !== 200) throw new Error(`password change failed: ${changed.text}`);
      return { ...(await login(email, PASSWORD)), id: made.user.id };
    },
    async addFirstAdmin() {
      const user = await services.userActions.createFirstAdministrator(ADMIN);
      return { ...(await login(ADMIN.email, ADMIN.password)), id: user.id };
    },
    async stop() {
      await new Promise((done) => server.close(done));
      await connection.close();
    },
  };
}
