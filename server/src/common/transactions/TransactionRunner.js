// The one way to run a transaction (D29). Owner: M4.
// A transaction is a group of database changes that are all saved, or none.
//
//   const result = await transactions.run(async (session) => {
//     // give `session` to EVERY database call, one after the other
//   });
//
// `work` may run more than once, so it must not send emails, write files or change
// anything outside the database.
import { AsyncLocalStorage } from 'node:async_hooks';

import { ConflictError } from '../errors/errors.js';

export const MAX_ATTEMPTS = 5;

// Remembers, for the code running inside a run, that a transaction is open.
const openRun = new AsyncLocalStorage();

// True for code running inside a run, also when it was not given the session.
export const inTransaction = () => openRun.getStore()?.open === true;

// MongoDB marks an error with a label when doing it again can succeed.
const hasLabel = (error, label) => error?.hasErrorLabel?.(label) === true;

// A short wait, longer each time and a little random, so that two do not collide again.
const pause = (attempt) =>
  new Promise((done) => setTimeout(done, attempt * attempt * 10 + Math.random() * 10));

export class TransactionRunner {
  #connection;
  #maxAttempts;

  constructor(connection, { maxAttempts = MAX_ATTEMPTS } = {}) {
    this.#connection = connection;
    this.#maxAttempts = maxAttempts;
  }

  async run(work) {
    if (openRun.getStore()?.open) {
      throw new Error(
        'A transaction is already open. Pass its session on; only the action service calls run().',
      );
    }
    const session = await this.#connection.startSession();
    const marker = { open: true };
    try {
      return await openRun.run(marker, () => this.#repeat(session, work));
    } finally {
      marker.open = false;
      await session.endSession();
    }
  }

  async #repeat(session, work) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.#once(session, work);
      } catch (error) {
        if (!hasLabel(error, 'TransientTransactionError')) throw error;
        if (attempt >= this.#maxAttempts) {
          throw new ConflictError('TRY_AGAIN', 'Someone else changed this at the same time. Try again.');
        }
        await pause(attempt);
      }
    }
  }

  async #once(session, work) {
    session.startTransaction({ readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    let result;
    try {
      result = await work(session);
    } catch (error) {
      await session.abortTransaction();
      throw error;
    }
    await this.#commit(session);
    return result;
  }

  // If the answer to a commit is lost, only the commit is sent again, never the work:
  // MongoDB saves a transaction once, however often it is told to commit.
  async #commit(session) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await session.commitTransaction();
        return;
      } catch (error) {
        if (!hasLabel(error, 'UnknownTransactionCommitResult') || attempt >= this.#maxAttempts) {
          throw error;
        }
      }
    }
  }
}
