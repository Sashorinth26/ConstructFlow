// A throw-away database for a contract test of a REAL service (T-A06). Owner: M4.
import mongoose from 'mongoose';
import { afterAll, beforeAll } from 'vitest';

import { fileDatabase } from '../setup/fileDatabase.js';

export function contractDatabase() {
  const database = {};
  beforeAll(async () => {
    database.connection = await mongoose.createConnection(fileDatabase().uri).asPromise();
  }, 300_000);
  afterAll(() => database.connection?.close());

  // Replaces the records of one collection with the starting records of a test.
  database.save = async (collection, idField, records) => {
    const target = database.connection.db.collection(collection);
    await target.deleteMany({});
    await target.insertMany(
      records.map(({ [idField]: id, ...fields }) => ({ _id: new mongoose.Types.ObjectId(id), ...fields })),
    );
  };
  return database;
}
