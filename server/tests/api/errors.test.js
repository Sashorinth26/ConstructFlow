// F4: every error has the same shape, and nothing private leaves the server or enters the log.
import { readFileSync } from 'node:fs';

import { ERROR_STATUS } from '@constructflow/shared/src/errorCodes.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { Quantity } from '@constructflow/shared/src/quantity.js';

import { createApp } from '../../src/app.js';
import { noPlace, PUBLIC } from '../../src/common/auth/access.js';
import * as errors from '../../src/common/errors/errors.js';
import { validate } from '../../src/common/http/validate.js';

const ORIGIN = 'http://localhost:3000';
const SECRET = 'mongodb://admin:hunter2@db.example.test/live';
const logged = [];
let server;
let base;

// Every test route is public: these tests are about errors, not about logins.
function testRoutes() {
  const routes = [];
  const add = (method) => (path, ...handlers) =>
    routes.push({ method, path, access: PUBLIC, places: noPlace('test'), middleware: handlers.slice(0, -1), handler: handlers.at(-1) });
  const router = { get: add('get'), post: add('post') };
  const thrown = {
    malformed: () => new errors.MalformedRequestError(),
    login: () => new errors.NotLoggedInError(),
    forbidden: () => new errors.ForbiddenError(),
    same: () => new errors.ForbiddenError('Another person must approve.', 'SAME_PERSON'),
    missing: () => new errors.NotFoundError(),
    conflict: () => new errors.ConflictError('EXCEEDS_ORDER', 'Only 20 bags are left.'),
    large: () => new errors.PayloadTooLargeError(),
    invalid: () => new errors.ValidationError(),
    many: () => new errors.TooManyAttemptsError(),
  };
  router.get('/throw/:kind', (req) => {
    throw thrown[req.params.kind]();
  });
  const crash = async () => {
    throw new Error(`cannot reach ${SECRET}\n    at fake ${SECRET}`);
  };
  router.get('/crash', crash);
  router.post('/crash', crash);
  router.get('/crash-text', () => {
    throw SECRET;
  });
  router.get('/half', (req, res) => {
    res.write('{"data":');
    throw new Error(SECRET);
  });
  router.get('/half-bag', () => {
    Quantity.parse('1.5', { unit: 'BAG', field: 'lines.0.accepted' });
  });
  const body = z.strictObject({
    name: z.string().min(1),
    lines: z.array(z.strictObject({ quantity: z.string() })).max(20),
  });
  router.post('/things/:id', validate({ params: z.strictObject({ id: z.uuid() }), body }), (req, res) => {
    res.json({ data: req.valid });
  });
  router.get('/things', validate({ query: z.strictObject({ search: z.string().optional() }) }), (req, res) => {
    res.json({ data: req.valid });
  });
  return routes;
}

beforeAll(async () => {
  const app = createApp({ routes: testRoutes(), appOrigin: ORIGIN, logger: { error: (entry) => logged.push(entry) } });
  // As on a laptop. In "test" mode Express would hide what it prints by itself.
  app.set('env', 'development');
  await new Promise((done) => {
    server = app.listen(0, '127.0.0.1', done);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => new Promise((done) => server.close(done)));
beforeEach(() => {
  logged.length = 0;
});

async function call(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  return { status: response.status, headers: response.headers, text, body: JSON.parse(text) };
}
const post = (path, body) =>
  call(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body });

function expectError(answer, status, code) {
  expect(answer.status).toBe(status);
  expect(Object.keys(answer.body)).toEqual(['error']);
  expect(Object.keys(answer.body.error)).toEqual(['code', 'message', 'fieldErrors', 'requestId']);
  expect(answer.body.error.code).toBe(code);
  expect(answer.body.error.message).not.toBe('');
  expect(Array.isArray(answer.body.error.fieldErrors)).toBe(true);
  expect(answer.body.error.requestId).toBe(answer.headers.get('x-request-id'));
}

const ID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';

describe('typed errors', () => {
  it.each([
    ['malformed', 400, 'MALFORMED_REQUEST'],
    ['login', 401, 'NOT_LOGGED_IN'],
    ['forbidden', 403, 'NOT_ALLOWED'],
    ['same', 403, 'SAME_PERSON'],
    ['missing', 404, 'NOT_FOUND'],
    ['conflict', 409, 'EXCEEDS_ORDER'],
    ['large', 413, 'PAYLOAD_TOO_LARGE'],
    ['invalid', 422, 'INVALID_INPUT'],
    ['many', 429, 'TOO_MANY_ATTEMPTS'],
  ])('%s answers %i %s and logs nothing', async (kind, status, code) => {
    expectError(await call(`/api/v1/throw/${kind}`), status, code);
    expect(logged).toEqual([]);
  });

  it('has the codes and statuses of the one list in design/05 (F009)', () => {
    const contract = readFileSync(new URL('../../../docs/design/05_API_CONTRACT.md', import.meta.url), 'utf8');
    const section = contract.slice(contract.indexOf('## 2. Answers'), contract.indexOf('## 3. Example'));
    const documented = {};
    for (const [, status, cell] of section.matchAll(/^\| (\d{3}) \| (.*) \|\s*$/gm)) {
      for (const [, code] of cell.matchAll(/`([A-Z_]{5,})`/g)) documented[code] = Number(status);
    }
    documented.UNEXPECTED = 500;
    expect(ERROR_STATUS).toEqual(documented);
    // Bad input is 422; a clash with stock, status or balance is 409.
    expect([ERROR_STATUS.INVALID_INPUT, ERROR_STATUS.EXCEEDS_ORDER, ERROR_STATUS.INSUFFICIENT_STOCK]).toEqual([
      422, 409, 409,
    ]);
  });

  it('refuses a code that does not belong to the status', () => {
    expect(() => new errors.ConflictError('NOT_FOUND', 'x')).toThrow(/not an error code with status 409/);
    expect(() => new errors.ConflictError('NO_SUCH_CODE', 'x')).toThrow(/NO_SUCH_CODE/);
  });
});

describe('a refused quantity', () => {
  it('answers 422 and names the field', async () => {
    const answer = await call('/api/v1/half-bag');
    expectError(answer, 422, 'INVALID_INPUT');
    expect(answer.body.error.fieldErrors).toEqual([
      { field: 'lines.0.accepted', message: 'BAG must be a whole number.' },
    ]);
    expect(logged).toEqual([]);
  });
});

describe('errors before any route', () => {
  it('unknown address', async () => {
    expectError(await call('/api/v1/nothing-here'), 404, 'NOT_FOUND');
    expectError(await call('/'), 404, 'NOT_FOUND');
  });

  it('broken JSON, without echoing it', async () => {
    const answer = await post(`/api/v1/things/${ID}`, `{"password": "${SECRET}`);
    expectError(answer, 400, 'MALFORMED_REQUEST');
    expect(answer.text).not.toContain('hunter2');
    expect(logged).toEqual([]);
  });

  it('body too large', async () => {
    const answer = await post(`/api/v1/things/${ID}`, JSON.stringify({ name: 'x'.repeat(200_000) }));
    expectError(answer, 413, 'PAYLOAD_TOO_LARGE');
  });

  it('unknown character set', async () => {
    const answer = await call(`/api/v1/things/${ID}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=nonsense', origin: ORIGIN },
      body: '{}',
    });
    expectError(answer, 400, 'MALFORMED_REQUEST');
  });

  it('broken %-code in the address', async () => {
    expectError(await call('/api/v1/throw/%E0%A4%A'), 400, 'MALFORMED_REQUEST');
  });
});

describe('unexpected errors', () => {
  it('answers with the request ID and no private text', async () => {
    const answer = await call('/api/v1/crash');
    expectError(answer, 500, 'UNEXPECTED');
    for (const word of ['hunter2', 'mongodb', 'cannot reach', '.js', '    at ']) {
      expect(answer.text).not.toContain(word);
    }
  });

  it('logs the place in the code, not the message, the body or the address', async () => {
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error')];
    await post('/api/v1/crash?token=query-secret', JSON.stringify({ password: 'body-secret' }));
    await call('/api/v1/crash-text');
    expect(logged).toHaveLength(2);
    expect(logged[0].name).toBe('Error');
    expect(logged[0].at.join()).toContain('errors.test.js');
    expect(logged[1].name).toBe('string');
    const written = JSON.stringify(logged);
    for (const word of ['hunter2', 'body-secret', 'query-secret', 'cannot reach']) {
      expect(written).not.toContain(word);
    }
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });
});

describe('an error after the answer has started', () => {
  it('cuts the connection and logs no private text', async () => {
    const spy = vi.spyOn(console, 'error');
    await expect(fetch(`${base}/api/v1/half`).then((r) => r.text())).rejects.toThrow();
    expect(logged).toHaveLength(1);
    expect(JSON.stringify(logged)).not.toContain('hunter2');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('request ID', () => {
  it('is new for every request and ignores one sent by the client', async () => {
    const first = await call('/api/v1/nothing', { headers: { 'x-request-id': 'chosen-by-client' } });
    const second = await call('/api/v1/nothing');
    expect(first.body.error.requestId).not.toBe('chosen-by-client');
    expect(first.body.error.requestId).not.toBe(second.body.error.requestId);
    expect(first.headers.get('x-powered-by')).toBeNull();
  });
});

describe('Zod validation', () => {
  it('passes correct input on', async () => {
    const answer = await post(`/api/v1/things/${ID}`, '{"name":"Cement","lines":[{"quantity":"5"}]}');
    expect(answer.status).toBe(200);
    expect(answer.body.data).toEqual({ params: { id: ID }, body: { name: 'Cement', lines: [{ quantity: '5' }] } });
  });

  it('names every wrong field', async () => {
    const answer = await post('/api/v1/things/abc', '{"name":"","lines":[{"quantity":5}]}');
    expectError(answer, 422, 'INVALID_INPUT');
    expect(answer.body.error.fieldErrors.map((e) => e.field)).toEqual(['id', 'name', 'lines.0.quantity']);
  });

  it.each([
    ['an unknown field', '{"name":"a","lines":[],"status":"APPROVED"}'],
    ['a database operator', '{"name":{"$ne":null},"lines":[]}'],
    ['no body', ''],
  ])('refuses %s', async (_label, body) => {
    expectError(await post(`/api/v1/things/${ID}`, body), 422, 'INVALID_INPUT');
  });

  it('checks the query', async () => {
    expectError(await call('/api/v1/things?page=1'), 422, 'INVALID_INPUT');
    expect((await call('/api/v1/things?search=a')).body.data).toEqual({ query: { search: 'a' } });
  });
});
