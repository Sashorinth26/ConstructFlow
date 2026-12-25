// T-S05: the database border (D66).
import { describe, expect, it } from 'vitest';

import { findings } from './lint.js';

const lint = (file, code) => findings('borders/data', file, code);

const RECORDS = 'server/src/modules/inventory/records/StockRecords.js';
const MODEL = 'server/src/modules/inventory/models/stockBalance.model.js';
const mongoose = "import mongoose from 'mongoose';\n";

describe('populate', () => {
  it.each([
    ['a method', "export const f = (q) => q.populate('site');"],
    ['brackets', "export const f = (q) => q['populate']('site');"],
    ['an optional call', "export const f = (q) => q?.populate('site');"],
    ['a query option', "export const f = (M) => M.find({}, null, { populate: 'site' });"],
    ['taken out of a query', 'export const f = (q) => { const { populate } = q; return populate; };'],
  ])('reports %s', async (_name, code) => {
    expect(await lint(RECORDS, code)).toContain('populate');
  });
});

describe('aggregation stages that reach another collection', () => {
  it.each(['$lookup', '$unionWith', '$graphLookup', '$merge', '$out'])(
    'reports %s',
    async (stage) => {
      const asKey = `export const f = (M) => M.aggregate([{ ${stage}: {} }]);`;
      const asText = `export const f = (M) => M.aggregate([{ '${stage}': {} }]);`;
      const added = `export const f = (s) => { s['${stage}'] = {}; return s; };`;
      expect(await lint(RECORDS, asKey)).toEqual(['stage']);
      expect(await lint(RECORDS, asText)).toEqual(['stage']);
      expect(await lint(RECORDS, added)).toEqual(['stage']);
    },
  );

  it.each(['lookup', 'unionWith', 'graphLookup'])('reports the method %s()', async (method) => {
    const code = `export const f = (M) => M.aggregate().${method}({});`;
    expect(await lint(RECORDS, code)).toEqual(['stage']);
  });
});

describe('a model looked up by name', () => {
  it.each([
    ['mongoose.model(name)', `${mongoose}export const f = () => mongoose.model('Site');`],
    ['connection.model(name)', "export const f = (c) => c.model('Site');"],
    ['mongoose.models', `${mongoose}export const f = () => mongoose.models.Site;`],
    ['import { model }', "import { model } from 'mongoose';\nexport const f = () => model('Site');"],
    [
      'a renamed model',
      "import { model as get } from 'mongoose';\nexport const f = () => get('Site');",
    ],
    ['import { models }', "import { models } from 'mongoose';\nexport default models;"],
    [
      'model taken out of mongoose',
      `${mongoose}const { model } = mongoose;\nexport const f = () => model('Site');`,
    ],
  ])('reports %s', async (_name, code) => {
    expect(await lint(RECORDS, code)).toEqual(['modelByName']);
  });

  it.each(['', ', null', ', undefined'])(
    'reports a lookup inside models/ too: model(name%s)',
    async (schema) => {
      const code = `${mongoose}export default mongoose.model('Site'${schema});`;
      expect(await lint(MODEL, code)).toEqual(['modelByName']);
    },
  );

  it('reports a definition outside models/', async () => {
    const code = `${mongoose}export default mongoose.model('X', new mongoose.Schema({}));`;
    expect(await lint(RECORDS, code)).toEqual(['modelByName']);
  });
});

describe('the database driver', () => {
  it.each([
    ['connection.db', `${mongoose}export const f = () => mongoose.connection.db;`],
    ['collection()', "export const f = (c) => c.collection('sites');"],
    ['Model.collection', 'export const f = (M) => M.collection.insertOne({});'],
    ['useDb()', "export const f = (c) => c.useDb('other');"],
    ['getClient()', 'export const f = (c) => c.getClient();'],
    ['destructuring', `${mongoose}const { db } = mongoose.connection;\nexport default db;`],
    ['import', "import { MongoClient } from 'mongodb';\nexport default MongoClient;"],
    ['import()', "export const f = () => import('mongodb');"],
    ['require', "export const f = () => require('mongodb');"],
  ])('reports %s', async (_name, code) => {
    expect(await lint(RECORDS, code)).toContain('driver');
  });
});

describe('what stays allowed', () => {
  it('defining your own model in models/', async () => {
    const code = `${mongoose}const schema = new mongoose.Schema({}, { collection: 'stockBalances' });
export default mongoose.model('StockBalance', schema);`;
    expect(await lint(MODEL, code)).toEqual([]);
  });

  it('defining with an imported model function', async () => {
    const code = `import { model, Schema } from 'mongoose';
export default model('StockBalance', new Schema({}));`;
    expect(await lint(MODEL, code)).toEqual([]);
  });

  it('normal aggregation on your own collection', async () => {
    const code = `export const f = (M, session) =>
  M.aggregate([
    { $match: { active: true } },
    { $unwind: '$lines' },
    { $group: { _id: '$warehouseId', total: { $sum: '$lines.quantity' } } },
    { $sort: { total: -1 } },
  ]).session(session);`;
    expect(await lint(RECORDS, code)).toEqual([]);
  });

  it.each([
    'server/src/common/audit/AuditService.js',
    'server/src/server.js',
    'server/tests/setup/database.js',
  ])('everything in %s, outside the modules', async (file) => {
    const code = "export const f = (q, c) => [q.populate('user'), c.db, c.model('User')];";
    expect(await lint(file, code)).toEqual([]);
  });
});

describe("a module's own tests/ folder is part of the module", () => {
  it('follows the rule', async () => {
    const file = 'server/src/modules/inventory/tests/unit/stock.test.js';
    expect(await lint(file, "export const f = (q) => q.populate('x');")).toEqual(['populate']);
  });
});

describe('comments cannot switch the rule off', () => {
  const bad = "export const f = (q) => q.populate('x');";
  it.each([
    ['eslint-disable', `/* eslint-disable */\n${bad}`],
    ['eslint-disable-next-line', `// eslint-disable-next-line borders/data\n${bad}`],
    ['eslint-disable-line', `${bad} // eslint-disable-line`],
    ['eslint rule comment', `/* eslint borders/data: "off" */\n${bad}`],
  ])('%s', async (_name, code) => {
    expect(await lint(RECORDS, code)).toEqual(['populate']);
  });
});

describe('a collection name given to model()', () => {
  const schema = 'new mongoose.Schema({})';

  it.each([
    ['its own name', `${mongoose}export default mongoose.model('X', ${schema}, 'xs');`],
    ["another module's", `${mongoose}export default mongoose.model('X', ${schema}, 'sites');`],
    ['a variable', `${mongoose}export default (n) => mongoose.model('X', ${schema}, n);`],
    [
      'an imported model function',
      "import { model } from 'mongoose';\nexport default model('X', {}, 'sites');",
    ],
  ])('is reported: %s', async (_name, code) => {
    expect(await lint(MODEL, code)).toEqual(['collectionName']);
  });

  it('is not hidden by spreading the arguments', async () => {
    const code = `${mongoose}export default (rest) => mongoose.model('X', ...rest);`;
    expect(await lint(MODEL, code)).toEqual(['modelByName']);
  });
});
