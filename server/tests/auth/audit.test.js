// F10: the audit log. T-A05. Needs Docker; uses its own throw-away database.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { auditModel, AuditService } from '../../src/common/audit/AuditService.js';
import { TransactionRunner } from '../../src/common/transactions/TransactionRunner.js';
import { startTestDatabase } from '../setup/testDatabase.js';

let database;
let connection;
let audit;
let runner;
let stock;
let entries;

beforeAll(async () => {
  database = await startTestDatabase({ replicaSet: true });
  connection = await mongoose.createConnection(database.uri).asPromise();
  audit = new AuditService(connection);
  await audit.prepare();
  runner = new TransactionRunner(connection);
  stock = await connection.db.createCollection('stock');
  entries = connection.db.collection('auditLogs'); // read past the service, to see what is saved
}, 300_000);
afterAll(async () => {
  await connection?.close();
  await database?.stop();
}, 60_000);
beforeEach(async () => {
  await entries.deleteMany({});
  await stock.deleteMany({});
});

const success = { action: 'test.post', recordType: 'test' };
const saveSuccess = () => runner.run((session) => audit.write(success, session));

describe('writing', () => {
  it('saves a success inside the transaction', async () => {
    await runner.run(async (session) => {
      await audit.write(success, session);
      expect(await entries.countDocuments()).toBe(0); // not visible before the commit
    });
    expect(await entries.findOne()).toMatchObject({ action: 'test.post', result: 'SUCCESS' });
  });

  it('T-A05: a failed action leaves no change and no success, and one refused entry stays', async () => {
    await expect(
      runner.run(async (session) => {
        await stock.insertOne({ _id: 'bags' }, { session });
        await audit.write(success, session);
        await audit.writeRefused({ action: 'test.post', reason: 'costing failed' }, 'FAILED');
        throw new Error('costing failed');
      }),
    ).rejects.toThrow('costing failed');
    expect(await stock.countDocuments()).toBe(0);
    const saved = await entries.find().toArray();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ result: 'FAILED', reason: 'costing failed' });
  });

  it('refuses to write a success without a transaction', async () => {
    const session = await connection.startSession();
    for (const wrong of [undefined, null, session]) {
      await expect(audit.write(success, wrong)).rejects.toThrow(/needs the session/);
    }
    await session.endSession();
    expect(await entries.countDocuments()).toBe(0);
  });

  it('never saves passwords, tokens or cookies, at any depth', async () => {
    const userId = new mongoose.Types.ObjectId();
    await audit.writeRefused({
      action: 'test',
      changes: {
        after: {
          name: 'Kept',
          password: 'hunter2-a',
          newPassword: 'hunter2-b',
          passwordHash: 'hunter2-c',
          list: [{ sessionToken: 'hunter2-d', csrfHash: 'hunter2-e', Cookie: 'hunter2-f' }],
          authorization: 'hunter2-g',
          clientSecret: 'hunter2-h',
          mustChangePassword: true,
          userId,
        },
      },
      submittedContent: { temporaryPassword: 'hunter2-i', note: 'kept too' },
    });
    const saved = await entries.findOne();
    expect(JSON.stringify(saved)).not.toContain('hunter2');
    expect(saved.changes.after).toMatchObject({ name: 'Kept', mustChangePassword: true });
    expect(saved.changes.after.userId.toString()).toBe(userId.toString());
    expect(saved.submittedContent).toEqual({ note: 'kept too' });
  });
});

describe('an entry cannot be changed or deleted', () => {
  const change = { $set: { reason: 'rewritten' } };

  it.each([
    ['updateOne', (m) => m.updateOne({}, change)],
    ['updateMany', (m) => m.updateMany({}, change)],
    ['replaceOne', (m) => m.replaceOne({}, { action: 'x', time: new Date(), result: 'SUCCESS' })],
    ['deleteOne', (m) => m.deleteOne({})],
    ['deleteMany', (m) => m.deleteMany({})],
    ['findOneAndUpdate', (m) => m.findOneAndUpdate({}, change)],
    ['findOneAndReplace', (m) => m.findOneAndReplace({}, { action: 'x' })],
    ['findOneAndDelete', (m) => m.findOneAndDelete({})],
    ['bulkWrite', (m) => m.bulkWrite([{ deleteMany: { filter: {} } }])],
    ['save', async (m) => Object.assign(await m.findOne(), { reason: 'rewritten' }).save()],
    ['document deleteOne', async (m) => (await m.findOne()).deleteOne()],
    ['document updateOne', async (m) => (await m.findOne()).updateOne(change)],
  ])('refuses %s', async (_name, attempt) => {
    await saveSuccess();
    const before = await entries.find().toArray();
    await expect(async () => await attempt(auditModel(connection))).rejects.toThrow(/cannot be changed/);
    expect(await entries.find().toArray()).toEqual(before);
  });

  it('the service offers only adding and reading', () => {
    expect(Object.getOwnPropertyNames(AuditService.prototype).sort()).toEqual([
      'constructor',
      'list',
      'prepare',
      'write',
      'writeRefused',
    ]);
  });
});
