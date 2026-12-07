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
