// CLAUDE.md: components use the colour names of theme.css, never colour codes.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, it } from 'vitest';

it('no component contains a colour code', () => {
  const folder = path.resolve(import.meta.dirname, '..');
  const files = readdirSync(folder, { recursive: true }).filter((name) => /\.(js|jsx)$/.test(name));
  expect(files.length).toBeGreaterThan(20);
  for (const file of files) {
    const code = readFileSync(path.join(folder, file), 'utf8');
    expect(code, file).not.toMatch(/#[0-9a-fA-F]{3}([0-9a-fA-F]{3}([0-9a-fA-F]{2})?)?\b|\b(rgb|hsl)a?\(/);
  }
});
