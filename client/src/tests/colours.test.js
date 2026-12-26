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

// F005: small text must have a contrast of at least 4.5 to its background (design/06, 3).
const theme = readFileSync(path.resolve(import.meta.dirname, '../app/theme.css'), 'utf8');
const colour = (name) => theme.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))[1];
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [light, dark] = [luminance(colour(a)), luminance(colour(b))].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

it.each([
  ['positive', 'positive-soft'],
  ['positive', 'surface'],
  ['warning', 'warning-soft'],
  ['danger', 'danger-soft'],
  ['info', 'info-soft'],
  ['muted', 'page'],
  ['muted', 'surface'],
  ['ink', 'primary'],
  ['sidebar-text', 'sidebar'],
])('%s text on %s can be read (F005)', (text, background) => {
  expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
});

it('uses the lighter teal for no text (F005)', () => {
  const folder = path.resolve(import.meta.dirname, '..');
  for (const name of readdirSync(folder, { recursive: true }).filter((file) => file.endsWith('.jsx'))) {
    expect(readFileSync(path.join(folder, name), 'utf8'), name).not.toMatch(/\btext-teal\b/);
  }
});
