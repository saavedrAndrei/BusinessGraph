import { defineConfig } from 'vitest/config';

// Self-tests of the golden runner only (fixtures, no database, no browser).
export default defineConfig({
  test: { root: import.meta.dirname, include: ['*.test.ts'], environment: 'node' },
});
