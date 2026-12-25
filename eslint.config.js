// Lint settings for the whole repository. ESLint reads code without running it.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

export default defineConfig([
  // Never checked: read-only references, package copies and build results.
  globalIgnores([
    'docs/reference/**',
    'handover/**',
    '**/dist/**',
    '**/build/**',
    '**/coverage/**',
    '**/playwright-report/**',
    '**/test-results/**',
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
  },

  // Shared code runs on the server and in the browser, so only names that exist in both.
  {
    files: ['shared/**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals['shared-node-browser'] },
  },
]);
