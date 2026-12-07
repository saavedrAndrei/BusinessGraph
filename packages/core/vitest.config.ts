import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

// Timing measurements (the T-003 createTestDb AC) must run without contention from the
// other PGlite test files (L-012). Two projects: `core` runs every other test file in
// parallel (group 0), then `timing` runs the measurement file alone (group 1).
// New test files land in `core` automatically; add a file here only if it measures time.
const TIMING_FILES = ['src/testing/ontology.testdb.test.ts', 'src/queries/queries.bench.test.ts'];

export default defineConfig({
  ssr: { resolve: { conditions: ['@cg/source', ...defaultServerConditions] } },
  test: {
    environment: 'node',
    // T-017: migrate PGlite once per run; createTestDb() loads the snapshot (L-012/L-014/L-016).
    globalSetup: ['./src/testing/global-setup.ts'],
    // Half the cores per suite: agents run core and api suites at the same time; at the
    // default worker count the first test per file took 7-10 s under that load (T-017).
    maxWorkers: '50%',
    projects: [
      {
        extends: true,
        test: {
          name: 'core',
          include: ['src/**/*.test.ts'],
          exclude: TIMING_FILES,
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: 'timing',
          include: TIMING_FILES,
          sequence: { groupOrder: 1 },
          fileParallelism: false,
        },
      },
    ],
  },
});
