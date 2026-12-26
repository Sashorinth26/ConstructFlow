// Test settings for the whole repository.
import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

// e2e/ holds browser tests, which another tool runs.
const exclude = [...configDefaults.exclude, 'docs/**', 'handover/**', 'e2e/**'];
// The database tests run beside the others and make everything slower.
const testTimeout = 60_000;

export default defineConfig({
  test: {
    projects: [
      {
        // Needs Docker: one database server is started for all of these.
        test: {
          name: 'server',
          include: ['server/**/*.test.{js,jsx}'],
          exclude,
          testTimeout,
          globalSetup: ['server/tests/setup/sharedDatabase.js'],
        },
      },
      {
        // The website, in a pretend browser (jsdom).
        plugins: [react()],
        test: {
          name: 'client',
          include: ['client/**/*.test.{js,jsx}'],
          exclude,
          testTimeout,
          environment: 'jsdom',
          setupFiles: ['client/src/tests/setup.js'],
        },
      },
      {
        test: {
          name: 'other',
          include: ['**/*.test.{js,jsx}'],
          exclude: [...exclude, 'server/**', 'client/**'],
          testTimeout,
        },
      },
    ],
  },
});
