import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  ssr: { resolve: { conditions: ['@cg/source', ...defaultServerConditions] } },
  // Each test file boots and migrates its own PGlite (~5 s under parallel load), so the 5 s
  // default makes first tests flaky. Assertions are unchanged; this is headroom only.
  test: { environment: 'node', testTimeout: 30_000 },
});
