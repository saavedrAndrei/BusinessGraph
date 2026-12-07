import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  ssr: { resolve: { conditions: ['@cg/source', ...defaultServerConditions] } },
  test: {
    environment: 'node',
    // T-017: migrate PGlite once per run; createTestDb() loads the snapshot instead of
    // migrating in every file (this replaced the old `testTimeout: 30_000`, L-014).
    globalSetup: ['../../packages/core/src/testing/global-setup.ts'],
    // Half the cores per suite: agents run core and api suites at the same time; at the
    // default worker count the first test per file took 7-10 s under that load (T-017).
    maxWorkers: '50%',
  },
});
