// Lint settings for the whole repository. ESLint reads code without running it.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

import dataBorders from './scripts/lint-rules/data-borders.js';
import moduleBorders from './scripts/lint-rules/module-borders.js';

export default defineConfig([
  // Never checked: read-only references, package copies and build results.
  globalIgnores([
    'docs/reference/**',
    'handover/**',
    // Only at the top or directly in a workspace: a folder with such a name
    // deeper inside a module must not hide code from the border rules.
    '{dist,build,coverage,playwright-report,test-results}/**',
    '{client,server,shared}/{dist,build,coverage}/**',
  ]),

  // Basic rules for every JavaScript file.
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  },

  // Server code, scripts and the settings files run in Node.js.
  {
    files: [
      '*.{js,mjs,cjs}',
      'server/**/*.{js,mjs,cjs}',
      'scripts/**/*.{js,mjs,cjs}',
      'client/*.config.{js,mjs,cjs}',
    ],
    languageOptions: { globals: globals.node },
  },

  // Website code runs in the browser.
  {
    files: ['client/src/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    // React's rules for hooks: the common mistakes with state and effects.
    extends: [reactHooks.configs.flat.recommended],
  },

  // Browser tests run in Node.js, with small pieces that run inside the page.
  {
    files: ['e2e/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },

  // Shared code runs on the server and in the browser, so only names that exist in both.
  {
    files: ['shared/**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals['shared-node-browser'] },
  },

  // Module borders. Comments such as eslint-disable have no effect anywhere,
  // so that nobody can switch a border off inside a file.
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    linterOptions: { noInlineConfig: true },
    plugins: { borders: { rules: { modules: moduleBorders, data: dataBorders } } },
    rules: { 'borders/modules': 'error', 'borders/data': 'error' },
  },
]);
