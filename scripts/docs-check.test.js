// docs:check, on small made-up repositories, and on this one.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { checkDocs, checkManualPlan, realAddresses } from './docs-check.js';
import { routes as pages } from './website-addresses.js';

const made = [];
afterAll(() => made.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

const CODE = 'export class Store {\n  save(item) {\n    return item;\n  }\n}\n';
const ADDRESSES = [{ method: 'get', path: '/items/:id' }].map((a) => ({ ...a, method: 'GET' }));

function check(guide) {
  const root = mkdtempSync(path.join(tmpdir(), 'docs-check-'));
  made.push(root);
  mkdirSync(path.join(root, 'docs/guides'), { recursive: true });
  mkdirSync(path.join(root, 'server/src'), { recursive: true });
  writeFileSync(path.join(root, 'server/src/store.js'), CODE);
  writeFileSync(path.join(root, 'docs/guides/X.md'), guide);
  return checkDocs(root, ADDRESSES);
}

const done = (text) => `## 1. Store\n\n**State:** Implemented and Tested.\n\n${text}\n`;

describe('docs:check', () => {
  it('passes what exists', () => {
    const text = [
      '`Store.save` (`server/src/store.js:2`) keeps it. See `store.js`, `save`, line 2.',
      '`GET /api/v1/items/:id` and `server/src/`.',
    ].join('\n');
    expect(check(done(text))).toEqual([]);
  });

  it.each([
    ['a file', 'See `server/src/gone.js`.', 'no such file'],
    ['a method', 'Call `Store.remove` first.', 'no such method'],
    ['a line past the end', 'See `store.js:99`.', 'does not exist'],
    ['a line that moved', '`save` (`server/src/store.js:4`).', 'does not hold "save"'],
    ['a line written in words', '`store.js`, `save`, line 4.', 'does not hold "save"'],
    ['an address', 'Send `POST /api/v1/items/:id`.', 'no such address'],
  ])('reports %s that does not exist', (_name, text, message) => {
    const problems = check(done(text));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(message);
  });

  it('leaves planned sections and code blocks alone', () => {
    expect(check('## 2. Later\n\n**State:** Planned.\n\n`server/src/later.js`\n')).toEqual([]);
    expect(check(done('```js\n`server/src/later.js`\n```'))).toEqual([]);
  });

  it('checks a "What exists now" paragraph inside a planned section', () => {
    const problems = check('## 3. Errors\n\nLater: `gone.js`.\n\n**What exists now:** Implemented, `other.js`.\n');
    expect(problems).toEqual([expect.stringContaining('other.js')]);
  });

  it('knows every page of the website', () => {
    const router = ['app/router.jsx', 'modules/inventory/routes.jsx', 'modules/site/routes.jsx', 'modules/procurement/routes.jsx', 'modules/finance/routes.jsx']
      .map((file) => readFileSync(new URL(`../client/src/${file}`, import.meta.url), 'utf8'))
      .join('\n');
    const written = [...router.matchAll(/(?:path: |guarded\()'([^'*]+)'/g)].map((match) => match[1]).sort();
    expect(pages.map((page) => page.path).sort()).toEqual(written);
  });

  it('passes on the guides of this repository', async () => {
    const root = path.resolve(import.meta.dirname, '..');
    expect(checkDocs(root, await realAddresses())).toEqual([]);
  }, 30_000);
});

describe('the manual test plan', () => {
  const one = (id, status = 'Not Tested') => `### ${id}: Log in\n\n- Component: M1\n- Status: ${status}\n\n`;
  const summary = (...row) => ['M1', 'All'].map((name) => `| ${name} | ${row.join(' | ')} |\n`).join('');

  it('accepts unique IDs with a true summary', () => {
    expect(checkManualPlan(summary(1, 0, 0, 1, 2) + one('MT-A-01') + one('MT-A-02', 'Blocked'))).toEqual([]);
  });

  it.each([
    ['an ID used twice', summary(2, 0, 0, 0, 2) + one('MT-A-01') + one('MT-A-01'), /twice/],
    ['a wrong count', summary(2, 0, 0, 0, 2) + one('MT-A-01'), /summary row/],
    ['a missing row', one('MT-A-01'), /summary row/],
    ['an unknown status', summary(0, 0, 0, 0, 0) + one('MT-A-01', 'Done'), /status must be/],
  ])('refuses %s', (_name, text, message) => {
    expect(checkManualPlan(text).join(' ')).toMatch(message);
  });

  it('passes on the plan of this repository', () => {
    const plan = readFileSync(new URL('../docs/MANUAL_ACCEPTANCE_TEST_PLAN.md', import.meta.url), 'utf8');
    expect(checkManualPlan(plan)).toEqual([]);
  });
});

