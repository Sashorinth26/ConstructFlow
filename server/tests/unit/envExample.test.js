// A copy of .env.example must work without changes (F13).
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { expect, it } from 'vitest';

import { readEnv } from '../../src/config/env.js';

it('a copy of .env.example is accepted, and the website has its own port', () => {
  const text = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
  const settings = readEnv(parseEnv(text));
  expect(settings.appOrigin).toBe('http://localhost:5173');
  expect(settings.port).toBe(3000);
});
