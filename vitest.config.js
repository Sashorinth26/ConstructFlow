// Test settings for the whole repository.
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The database tests run beside the others and make everything slower.
    testTimeout: 60_000,
    include: ['**/*.test.{js,jsx}'],
    // e2e/ holds browser tests, which another tool runs.
    exclude: [...configDefaults.exclude, 'docs/**', 'handover/**', 'e2e/**'],
  },
});
