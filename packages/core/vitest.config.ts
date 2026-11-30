import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  ssr: { resolve: { conditions: ['@cg/source', ...defaultServerConditions] } },
  test: { environment: 'node' },
});
