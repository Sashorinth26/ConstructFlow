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
    await addInventory(services, { id: admin.id }, users);
    await addRequestData(connection, services, { id: admin.id }, users);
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

// Invented warehouses, materials and staff for the inventory and user pages.
async function addInventory(services, actor, users) {
  const warehouse = (name, address) => services.warehouseActions.create(actor, { name, address });
  const central = await warehouse('Central store', '12 Harbour Road, Colombo');
  await warehouse('North yard', '4 Station Lane, Kurunegala');
  for (const material of [
    { name: 'Cement OPC 43', category: 'CEMENT_CONCRETE', unit: 'BAG', decimals: 0 },
    { name: 'Steel bar 12 mm', category: 'STEEL', unit: 'KG', decimals: 3 },
    { name: 'River sand', category: 'AGGREGATES', unit: 'M3', decimals: 2 },
  ]) {
    await services.materialActions.create(actor, material);
  }
  // Invited by the request for quotation journey, which compares their quotations.
  for (const name of ['Quarry Cement Traders', 'Hill Cement Depot']) {
    await services.supplierActions.create(actor, {
      name,
      contactName: 'Kamal Silva',
      phone: '011 234 5678',
      categories: ['CEMENT_CONCRETE'],
    });
  }
  // One project for each browser: the project manager changes them.
  const project = (name, clientName) =>
    services.projectActions.create(actor, {
      name,
      clientName,
      location: 'Colombo',
      startDate: '2026-12-01',
      site: { name: 'Main tower', address: 'Harbour Road, Colombo' },
    });
  const harbour = await project('Harbour Heights', 'Harbour Developments');
  const lake = await project('Lake View', 'Lakeside Holdings');
  const [site] = await services.projectRecords.sitesOfProjects([harbour.id]);

  // Staff whose temporary password is already replaced.
  for (const [key, name, roles, places] of [
    ['manager', 'Wasana Manager', ['WM'], { warehouseIds: [central.id] }],
    ['keeper', 'Kumari Keeper', ['SK'], { warehouseIds: [central.id] }],
    ['engineer', 'Sunil Engineer', ['SE'], { siteIds: [site] }],
    ['director', 'Priya Director', ['PJ'], { projectIds: [harbour.id, lake.id] }],
    // A second manager of the same warehouse, to reverse what the first posted.
    ['checker', 'Nuwan Checker', ['WM'], { warehouseIds: [central.id] }],
    ['buyer', 'Dilani Buyer', ['PM'], {}],
    ['finance', 'Ruwan Finance', ['FM'], {}],
    ['officer', 'Kasun Officer', ['FO'], {}],
  ]) {
    await addStaff(services, actor, users, { key, name, roles, places });
  }
}

async function addStaff(services, actor, users, { key, name, roles, places }) {
  const email = `${key}@example.test`;
  const made = await services.userActions.create(actor, { name, email, roles, ...places });
  const password = `Test-${randomBytes(12).toString('base64url')}`;
  await services.authActions.changePassword(
    { id: made.user.id },
    { currentPassword: made.temporaryPassword, newPassword: password },
    { device: 'setup' },
  );
  users[key] = { email, password };
}

// For the plan and request journey, one set for each browser: an active project with an
// approved budget, a material with 80 in stock, a site engineer, a project manager, a
// procurement officer and a procurement manager.
async function addRequestData(connection, services, actor, users) {
  const id = (value) => new mongoose.Types.ObjectId(value);
  const [warehouse] = await connection.db.collection('warehouses').find({ name: 'Central store' }).toArray();
  for (const [browser, title] of [['chrome', 'Chrome'], ['msedge', 'Edge']]) {
    const project = await services.projectActions.create(actor, {
      name: `Quarry Road ${title}`,
      clientName: 'Quarry Homes',
      location: 'Galle',
      startDate: '2026-12-01',
      site: { name: `Block ${title}`, address: 'Quarry Road, Galle' },
    });
    const [site] = await services.projectRecords.sitesOfProjects([project.id]);
    await connection.db.collection('projects').updateOne({ _id: id(project.id) }, { $set: { status: 'ACTIVE' } });
    await connection.db.collection('sites').updateOne(
      { _id: id(site) },
      { $set: { phases: [{ _id: new mongoose.Types.ObjectId(), name: 'Foundation', status: 'IN_PROGRESS', progress: 10 }] } },
    );
    await connection.db.collection('budgets').insertOne({
      projectId: id(project.id),
      categories: [{ category: 'CEMENT_CONCRETE', amountCents: 100_000_000 }],
      totalCents: 100_000_000,
      status: 'APPROVED',
      version: 3,
      submissionCount: 1,
      editedBy: [],
    });
    const material = await services.materialActions.create(actor, {
      name: `Paving block ${title}`,
      category: 'CEMENT_CONCRETE',
      unit: 'BAG',
      decimals: 0,
    });
    const source = {
      sourceType: 'OPENING_STOCK',
      sourceId: new mongoose.Types.ObjectId(),
      sourceLineId: new mongoose.Types.ObjectId(),
      materialId: material.id,
      quantity: 80_000,
    };
    const warehouseId = String(warehouse._id);
    await connection.transaction(async (session) => {
      await services.stockRecords.receive({ ...source, warehouseId, userId: actor.id }, session);
      await services.costing.record(
        {
          ...source,
          type: 'OPENING_STOCK',
          from: { type: 'OPENING', id: warehouseId },
          to: { type: 'WAREHOUSE', id: warehouseId },
          unitCostCents: 190_000,
        },
        session,
      );
    });
    for (const staff of [
      { key: `planner.${browser}`, name: 'Sahan Planner', roles: ['SE'], places: { siteIds: [site] } },
      { key: `lead.${browser}`, name: 'Lakmini Lead', roles: ['PJ'], places: { projectIds: [project.id] } },
      { key: `officer.${browser}`, name: 'Ishara Officer', roles: ['PO'], places: {} },
      { key: `chief.${browser}`, name: 'Ramesh Chief', roles: ['PM'], places: {} },
    ]) {
      await addStaff(services, actor, users, staff);
    }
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
