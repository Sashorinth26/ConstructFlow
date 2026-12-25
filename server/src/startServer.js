// Connects to the database, checks it, then listens. Owner: M4.
import { once } from 'node:events';
import { createServer } from 'node:http';

import mongoose from 'mongoose';

import { createApp } from './app.js';
import { createContainer } from './container.js';

const CONNECT_TIMEOUT_MS = 5000;

// A start problem with a message that is safe to show.
export class StartError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StartError';
  }
}

// A real transaction is tried, because only the database itself knows if it can do one.
// It only reads, so nothing is created.
async function assertTransactions(connection) {
  const session = await connection.startSession();
  try {
    session.startTransaction();
    await connection.db.collection('startupCheck').findOne({}, { session });
    await session.commitTransaction();
  } catch (error) {
    // 20 is MongoDB's "IllegalOperation": transactions need a replica set.
    if (error.code === 20) {
      throw new StartError('The database does not support transactions. It must be a replica set.');
    }
    throw new StartError(`The transaction check failed (${error.name}).`);
  } finally {
    await session.endSession();
  }
}

async function connect(uri) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS });
  } catch (error) {
    // Only the kind of error: the message can contain the database address.
    throw new StartError(`Cannot connect to the database (${error.name}). Is it running?`);
  }
}

async function listen(app, { port, host }) {
  const server = createServer(app);
  server.listen(port, host);
  try {
    await once(server, 'listening');
  } catch (error) {
    throw new StartError(
      error.code === 'EADDRINUSE'
        ? 'The port in the PORT setting is already used by another program.'
        : `Cannot listen (${error.code}).`,
    );
  }
  return server;
}

// Gives back the running server and the function that closes it.
export async function startServer(settings) {
  await connect(settings.mongodbUri);
  try {
    await assertTransactions(mongoose.connection);
    const services = createContainer(mongoose.connection);
    await services.prepare();
    const app = createApp({ ...services, appOrigin: settings.appOrigin });
    const server = await listen(app, settings);
    async function stop() {
      // Finishes the requests that are running, then closes the database connection.
      await new Promise((done) => server.close(done));
      await mongoose.disconnect();
    }
    return { server, stop };
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }
}
