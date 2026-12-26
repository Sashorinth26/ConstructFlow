// F11: document numbers. Needs Docker.
import { DOCUMENT_PREFIXES } from '@constructflow/shared/src/documentNumbers.js';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { NumberService } from '../../src/common/numbering/NumberService.js';
import { TransactionRunner } from '../../src/common/transactions/TransactionRunner.js';
import { fileDatabase } from '../setup/fileDatabase.js';

let connection;
let time;
let numbers;
let counters;

beforeAll(async () => {
  connection = await mongoose.createConnection(fileDatabase().uri).asPromise();
  numbers = new NumberService(connection, { now: () => time });
  await numbers.prepare();
  counters = connection.db.collection('counters');
});
afterAll(async () => {
  await connection?.close();
});
beforeEach(async () => {
  time = new Date('2026-12-25T12:00:00Z');
  await counters.deleteMany({});
});

const take = (count, type = 'purchaseOrders', service = numbers) =>
  Promise.all(Array.from({ length: count }, () => service.next(type)));

describe('document numbers', () => {
  it('counts each kind of record on its own', async () => {
    expect(await numbers.next('purchaseOrders')).toBe('PO-2026-0001');
    expect(await numbers.next('purchaseOrders')).toBe('PO-2026-0002');
    expect(await numbers.next('goodsReceipts')).toBe('GRN-2026-0001');
    expect(await numbers.next('materialIssues')).toBe('ISS-2026-0001');
  });

  it('has the agreed prefixes, each used once (D77)', () => {
    expect(Object.values(DOCUMENT_PREFIXES).join()).toBe(
      'REQ,RFQ,QT,PO,GRN,ISS,TR,ADJ,RR,TD,MP,SR,SRC,USE,WST,RET,BR,INV,DSP,PAY,EXP',
    );
  });

  it('never gives the same number to many at the same moment, also the very first', async () => {
    const second = new NumberService(connection, { now: () => time });
    const given = (await Promise.all([take(100), take(100, 'purchaseOrders', second)])).flat();
    const expected = Array.from({ length: 200 }, (_, i) => `PO-2026-${String(i + 1).padStart(4, '0')}`);
    expect(given.sort()).toEqual(expected);
  });

  it('starts again at 0001 at midnight in Sri Lanka, 18:30 UTC', async () => {
    time = new Date('2026-12-31T18:29:59Z'); // 31 December, 23:59:59 in Colombo
    expect(await numbers.next('purchaseOrders')).toBe('PO-2026-0001');
    time = new Date('2026-12-31T18:30:00Z'); // 1 January 2027 in Colombo
    expect(await numbers.next('purchaseOrders')).toBe('PO-2027-0001');
    time = new Date('2026-06-01T00:00:00Z'); // the old year keeps its own counter
    expect(await numbers.next('purchaseOrders')).toBe('PO-2026-0002');
  });

  it('goes past 9999', async () => {
    await counters.insertOne({ name: 'PO-2026', next: 9999 });
    expect(await take(2)).toEqual(expect.arrayContaining(['PO-2026-9999', 'PO-2026-10000']));
  });

  it('leaves a gap when the action is cancelled', async () => {
    const number = await numbers.next('purchaseOrders');
    const failed = new TransactionRunner(connection).run(async () => {
      throw new Error(`could not save ${number}`);
    });
    await expect(failed).rejects.toThrow('PO-2026-0001');
    expect(await numbers.next('purchaseOrders')).toBe('PO-2026-0002');
  });

  it('refuses an unknown kind and a call inside a transaction, and counts nothing', async () => {
    for (const type of ['suppliers', 'PO', 'toString', undefined]) {
      await expect(numbers.next(type)).rejects.toThrow(/No document number/);
    }
    const runner = new TransactionRunner(connection);
    await expect(runner.run(() => numbers.next('purchaseOrders'))).rejects.toThrow(/before the transaction/);
    expect(await counters.countDocuments()).toBe(0);
  });
});
