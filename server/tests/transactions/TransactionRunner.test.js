// F5: everything is saved or nothing, and a repeated transaction counts once.
// Needs Docker. Uses its own throw-away database, never the development one.
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MAX_ATTEMPTS, TransactionRunner } from '../../src/common/transactions/TransactionRunner.js';
import { startTestDatabase } from '../setup/testDatabase.js';

let database;
let connection;
let counters;
let entries;
let runner;

beforeAll(async () => {
  database = await startTestDatabase({ replicaSet: true });
  connection = await mongoose.createConnection(database.uri).asPromise();
  counters = await connection.db.createCollection('counters');
  entries = await connection.db.createCollection('entries');
  runner = new TransactionRunner(connection);
}, 300_000);
afterAll(async () => {
  await connection?.close();
  await database?.stop();
}, 60_000);
beforeEach(async () => {
  await counters.deleteMany({});
  await entries.deleteMany({});
  await counters.insertOne({ _id: 'stock', value: 0 });
});

const value = async () => (await counters.findOne({ _id: 'stock' })).value;
const add = (session) => counters.updateOne({ _id: 'stock' }, { $inc: { value: 1 } }, { session });
// A change from outside the transaction, after it has read: MongoDB then refuses its write.
async function disturb(session) {
  await counters.findOne({ _id: 'stock' }, { session });
  await counters.updateOne({ _id: 'stock' }, { $inc: { value: 100 } });
}

describe('TransactionRunner', () => {
  it('saves everything and gives back the result', async () => {
    let used;
    const result = await runner.run(async (session) => {
      used = session;
      await add(session);
      await entries.insertOne({ _id: 'a' }, { session });
      expect(await value()).toBe(0); // others see nothing before the commit
      return 'done';
    });
    expect(result).toBe('done');
    expect(await value()).toBe(1);
    expect(await entries.countDocuments()).toBe(1);
    expect(used.hasEnded).toBe(true);
  });

  it('saves nothing after a forced error, and does not repeat it', async () => {
    const forced = new Error('forced');
    let used;
    let runs = 0;
    await expect(
      runner.run(async (session) => {
        used = session;
        runs += 1;
        await add(session);
        await entries.insertOne({ _id: 'a' }, { session });
        throw forced;
      }),
    ).rejects.toBe(forced);
    expect(runs).toBe(1);
    expect(await value()).toBe(0);
    expect(await entries.countDocuments()).toBe(0);
    expect(used.hasEnded).toBe(true);
  });

  it('does not repeat a database error that would happen again', async () => {
    await entries.insertOne({ _id: 'a' });
    let runs = 0;
    await expect(
      runner.run(async (session) => {
        runs += 1;
        await add(session);
        await entries.insertOne({ _id: 'a' }, { session });
      }),
    ).rejects.toMatchObject({ code: 11000 });
    expect(runs).toBe(1);
    expect(await value()).toBe(0);
  });

  it('T-D04: counts a repeated transaction once', async () => {
    let runs = 0;
    await runner.run(async (session) => {
      runs += 1;
      await entries.insertOne({ run: 'kept once' }, { session });
      if (runs === 1) await disturb(session);
      await add(session);
    });
    expect(runs).toBe(2);
    expect(await entries.countDocuments()).toBe(1);
    expect(await value()).toBe(101); // 100 from outside, 1 from the transaction
  });

  it('loses no change when two run at the same time', async () => {
    let waiting = 2;
    let bothHaveRead;
    const barrier = new Promise((done) => (bothHaveRead = done));
    let runs = 0;
    const addOne = () =>
      runner.run(async (session) => {
        runs += 1;
        const before = await counters.findOne({ _id: 'stock' }, { session });
        waiting -= 1;
        if (waiting === 0) bothHaveRead();
        await barrier; // both have now read the same old value
        await counters.updateOne({ _id: 'stock' }, { $set: { value: before.value + 1 } }, { session });
      });
    await Promise.all([addOne(), addOne()]);
    expect(await value()).toBe(2);
    expect(runs).toBeGreaterThan(2);
  });

  it('stops at the limit with TRY_AGAIN and saves nothing', async () => {
    const limited = new TransactionRunner(connection, { maxAttempts: 3 });
    let runs = 0;
    await expect(
      limited.run(async (session) => {
        runs += 1;
        await entries.insertOne({ run: runs }, { session });
        await disturb(session);
        await add(session);
      }),
    ).rejects.toMatchObject({ name: 'ConflictError', status: 409, code: 'TRY_AGAIN' });
    expect(runs).toBe(3);
    expect(await entries.countDocuments()).toBe(0);
    expect(await value()).toBe(300); // only the changes from outside
  });

  it('refuses a run inside a run, and saves nothing of the outer one', async () => {
    const other = new TransactionRunner(connection);
    await expect(
      runner.run(async (session) => {
        await add(session);
        await other.run(async () => {});
      }),
    ).rejects.toThrow(/already open/);
    expect(await value()).toBe(0);
  });

  it('allows the next run, and separate runs side by side', async () => {
    let later;
    await runner.run(async () => {
      // Started inside, but it calls run() only after the outer run has ended.
      later = new Promise((done) => setTimeout(done, 50)).then(() => runner.run(add));
    });
    await later;
    await Promise.all([runner.run(async () => {}), runner.run(async () => {})]);
    expect(await value()).toBe(1);
  });
});

// Situations that a real database produces only by chance, so the session is imitated.
describe('TransactionRunner when the commit fails', () => {
  const labelled = (label) => Object.assign(new Error(label), { hasErrorLabel: (name) => name === label });

  function fake(commitResults) {
    const log = { commits: 0, ended: false };
    const session = {
      startTransaction() {},
      async abortTransaction() {},
      async commitTransaction() {
        const failure = commitResults[log.commits];
        log.commits += 1;
        if (failure) throw failure;
      },
      async endSession() {
        log.ended = true;
      },
    };
    return { log, runner: new TransactionRunner({ startSession: async () => session }) };
  }

  async function runCounted(target) {
    let runs = 0;
    const outcome = await target.run(async () => (runs += 1)).then(
      () => 'saved',
      (error) => error.message,
    );
    return { runs, outcome };
  }

  it('sends only the commit again when its answer is lost', async () => {
    const { log, runner: target } = fake([labelled('UnknownTransactionCommitResult')]);
    expect(await runCounted(target)).toEqual({ runs: 1, outcome: 'saved' });
    expect(log).toEqual({ commits: 2, ended: true });
  });

  it('gives up without claiming that nothing was saved', async () => {
    const lost = labelled('UnknownTransactionCommitResult');
    const { log, runner: target } = fake(Array(MAX_ATTEMPTS).fill(lost));
    expect(await runCounted(target)).toEqual({ runs: 1, outcome: 'UnknownTransactionCommitResult' });
    expect(log).toEqual({ commits: MAX_ATTEMPTS, ended: true });
  });

  it('repeats the work when the commit itself hit a temporary conflict', async () => {
    const { runner: target } = fake([labelled('TransientTransactionError')]);
    expect(await runCounted(target)).toEqual({ runs: 2, outcome: 'saved' });
  });
});
